"use client";

import { erc20Abi, type Address } from "viem";
import { useReadContracts } from "wagmi";
import { MACHINE_ADDRESS, RARITIES, type Rarity } from "@/config/machine";
import { registryToken } from "@/config/tokens";
import { activeChain } from "@/lib/blockchain/chains";
import { lycheeMachineAbi } from "@/lib/blockchain/machine-abi";
import { useMounted } from "./use-mounted";

export interface OnchainReward {
  id: number;
  token: Address;
  rarity: Rarity;
  active: boolean;
  capsules: number;
  amountPerPull: bigint;
  symbol: string;
  name: string;
  decimals: number;
}

export interface OnchainMachine {
  address: Address;
  paused: boolean;
  paidPullsEnabled: boolean;
  isOpen: boolean;
  price: bigint;
  legendaryBps: number;
  rareBps: number;
  commonBps: number;
  configVersion: number;
  settlementTimeout: number;
  pendingPulls: number;
  tierCapsules: Record<Rarity, number>;
  rewards: OnchainReward[];
}

const base = MACHINE_ADDRESS ? ({ address: MACHINE_ADDRESS, abi: lycheeMachineAbi, chainId: activeChain.id } as const) : null;

/**
 * Live machine configuration and inventory, read directly from the contract.
 * Returns `machine: null` when no machine is configured (pre-launch).
 */
export function useOnchainMachine() {
  const mounted = useMounted();
  const core = useReadContracts({
    allowFailure: false,
    contracts: base
      ? [
          { ...base, functionName: "paused" },
          { ...base, functionName: "paidPullsEnabled" },
          { ...base, functionName: "isOpen" },
          { ...base, functionName: "price" },
          { ...base, functionName: "legendaryBps" },
          { ...base, functionName: "rareBps" },
          { ...base, functionName: "configVersion" },
          { ...base, functionName: "settlementTimeout" },
          { ...base, functionName: "pendingPulls" },
          { ...base, functionName: "tierCapsules", args: [0n] },
          { ...base, functionName: "tierCapsules", args: [1n] },
          { ...base, functionName: "tierCapsules", args: [2n] },
          { ...base, functionName: "getRewards" },
        ]
      : [],
    query: { enabled: !!base && mounted, refetchInterval: 8_000 },
  });

  const raw = core.data as unknown[] | undefined;
  const rewardsRaw = (raw?.[12] ?? []) as readonly { token: Address; rarity: number; active: boolean; capsules: number; amountPerPull: bigint }[];

  // Metadata for reward tokens that are not in the local registry (e.g. testnet/local tokens).
  const unknown = rewardsRaw.filter((r) => !registryToken(r.token));
  const meta = useReadContracts({
    allowFailure: true,
    contracts: unknown.flatMap((r) => [
      { address: r.token, abi: erc20Abi, functionName: "symbol", chainId: activeChain.id } as const,
      { address: r.token, abi: erc20Abi, functionName: "name", chainId: activeChain.id } as const,
      { address: r.token, abi: erc20Abi, functionName: "decimals", chainId: activeChain.id } as const,
    ]),
    query: { enabled: unknown.length > 0 },
  });

  let machine: OnchainMachine | null = null;
  if (base && raw) {
    const leg = Number(raw[4]);
    const rare = Number(raw[5]);
    const rewards: OnchainReward[] = rewardsRaw.map((r, id) => {
      const reg = registryToken(r.token);
      const i = unknown.indexOf(r);
      const m = (k: number) => (i >= 0 ? meta.data?.[i * 3 + k] : undefined);
      return {
        id,
        token: r.token,
        rarity: RARITIES[r.rarity] ?? "common",
        active: r.active,
        capsules: Number(r.capsules),
        amountPerPull: r.amountPerPull,
        symbol: reg?.symbol ?? (m(0)?.status === "success" ? String(m(0)!.result) : "?"),
        name: reg?.name ?? (m(1)?.status === "success" ? String(m(1)!.result) : "Unknown token"),
        decimals: reg?.decimals ?? (m(2)?.status === "success" ? Number(m(2)!.result) : 18),
      };
    });
    machine = {
      address: base.address,
      paused: Boolean(raw[0]),
      paidPullsEnabled: Boolean(raw[1]),
      isOpen: Boolean(raw[2]),
      price: raw[3] as bigint,
      legendaryBps: leg,
      rareBps: rare,
      commonBps: 10_000 - leg - rare,
      configVersion: Number(raw[6]),
      settlementTimeout: Number(raw[7]),
      pendingPulls: Number(raw[8]),
      tierCapsules: { common: Number(raw[9]), rare: Number(raw[10]), legendary: Number(raw[11]) },
      rewards,
    };
  }

  return {
    configured: !!base,
    machine,
    isLoading: !!base && (core.isLoading || !mounted),
    isError: core.isError,
    error: core.error,
    refetch: core.refetch,
  };
}

export function rewardByToken(machine: OnchainMachine | null, token: string) {
  return machine?.rewards.find((r) => r.token.toLowerCase() === token.toLowerCase()) ?? null;
}
