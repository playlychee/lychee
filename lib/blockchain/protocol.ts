import "server-only";
import { createPublicClient, http, parseAbiItem, type Address } from "viem";
import { MACHINE_ADDRESS } from "@/config/machine";
import { activeChain } from "./chains";
import { lycheeMachineAbi } from "./machine-abi";

/**
 * Onchain reads for live protocol statistics and activity. Only CONFIRMED
 * onchain events are ever counted. With no deployed machine, everything reports
 * an honest `pre-launch` state — never demo data.
 */

export type ProtocolStats =
  | { status: "pre-launch"; reason: string }
  | { status: "ok"; machine: Address; totalPulls: number; rewardsDistributed: number; uniqueWallets: number; activeRewardTokens: number; pendingPulls: number; block: number }
  | { status: "unavailable"; reason: string };

export interface ActivityEvent {
  pullId: string;
  player: Address;
  token: Address;
  amount: string;
  rarity: number;
  txHash: `0x${string}`;
  blockNumber: number;
  timestamp: number | null;
}

export type ActivityResult =
  | { status: "pre-launch"; reason: string; events: [] }
  | { status: "ok"; events: ActivityEvent[]; fromBlock: number; toBlock: number }
  | { status: "unavailable"; reason: string; events: [] };

const PRE = "No Lychee machine contract is deployed on this network yet.";

function client() {
  return createPublicClient({ chain: activeChain, transport: http(process.env.ELYSIUM_RPC_URL_SERVER || undefined, { timeout: 8_000 }) });
}

export async function readStats(): Promise<ProtocolStats> {
  if (!MACHINE_ADDRESS) return { status: "pre-launch", reason: PRE };
  try {
    const c = client();
    const [s, block] = await Promise.all([
      c.readContract({ address: MACHINE_ADDRESS, abi: lycheeMachineAbi, functionName: "stats" }),
      c.getBlockNumber(),
    ]);
    const [, totalSettled, uniquePlayers, activeRewards, pendingPulls] = s;
    return {
      status: "ok",
      machine: MACHINE_ADDRESS,
      totalPulls: Number(totalSettled),
      rewardsDistributed: Number(totalSettled),
      uniqueWallets: Number(uniquePlayers),
      activeRewardTokens: Number(activeRewards),
      pendingPulls: Number(pendingPulls),
      block: Number(block),
    };
  } catch (e) {
    return { status: "unavailable", reason: e instanceof Error ? e.message.split("\n")[0] : "rpc error" };
  }
}

const settledEvent = parseAbiItem(
  "event PullSettled(uint256 indexed pullId, address indexed player, uint256 indexed rewardId, address token, uint256 amount, uint8 rarity, bytes32 randomness)",
);

export async function readActivity({ player, lookback = 200_000n }: { player?: Address; lookback?: bigint } = {}): Promise<ActivityResult> {
  if (!MACHINE_ADDRESS) return { status: "pre-launch", reason: PRE, events: [] };
  try {
    const c = client();
    const to = await c.getBlockNumber();
    const deployBlock = BigInt(process.env.NEXT_PUBLIC_MACHINE_DEPLOY_BLOCK ?? "0");
    const from = to > lookback ? (to - lookback > deployBlock ? to - lookback : deployBlock) : deployBlock;
    const logs = await c.getLogs({ address: MACHINE_ADDRESS, event: settledEvent, args: player ? { player } : undefined, fromBlock: from, toBlock: to });
    const recent = logs.slice(-50).reverse();
    const blocks = new Map<bigint, number>();
    await Promise.all(
      [...new Set(recent.map((l) => l.blockNumber!))].slice(0, 20).map(async (b) => {
        const blk = await c.getBlock({ blockNumber: b });
        blocks.set(b, Number(blk.timestamp) * 1000);
      }),
    );
    return {
      status: "ok",
      fromBlock: Number(from),
      toBlock: Number(to),
      events: recent.map((l) => ({
        pullId: l.args.pullId!.toString(),
        player: l.args.player!,
        token: l.args.token!,
        amount: l.args.amount!.toString(),
        rarity: Number(l.args.rarity),
        txHash: l.transactionHash!,
        blockNumber: Number(l.blockNumber),
        timestamp: blocks.get(l.blockNumber!) ?? null,
      })),
    };
  } catch (e) {
    return { status: "unavailable", reason: e instanceof Error ? e.message.split("\n")[0] : "rpc error", events: [] };
  }
}
