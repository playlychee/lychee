"use client";

import { useState } from "react";
import { formatUnits } from "viem";
import { useBalance, useConnection, useReadContracts } from "wagmi";
import { ACTIVE_NETWORK } from "@/config/network";
import { MACHINE_ADDRESS } from "@/config/machine";
import { useMounted } from "@/hooks/use-mounted";
import { useOnchainMachine } from "@/hooks/use-onchain-machine";
import { usePaidMachine, usePendingPulls } from "@/hooks/use-paid-machine";
import { activeChain } from "@/lib/blockchain/chains";
import { lycheeMachineAbi } from "@/lib/blockchain/machine-abi";
import { formatNumber, shortAddress } from "@/lib/utils";
import { ActivityTable } from "@/components/markets/activity-feed";
import { ConnectDialog } from "./connect-button";
import { PendingList } from "@/components/machine/paid-controls";

export function WalletPortfolio() {
  const mounted = useMounted();
  const { address, isConnected, chainId } = useConnection();
  const [open, setOpen] = useState(false);
  const wrong = isConnected && chainId !== activeChain.id;
  const bal = useBalance({ address, chainId: activeChain.id, query: { enabled: !!address && !wrong } });
  const { machine } = useOnchainMachine();
  const paid = usePaidMachine();
  const pending = usePendingPulls(address, machine);
  const tokens = machine ? [...new Map(machine.rewards.map((r) => [r.token.toLowerCase(), r])).values()] : [];
  const claims = useReadContracts({
    contracts:
      MACHINE_ADDRESS && address
        ? tokens.map((t) => ({ address: MACHINE_ADDRESS as `0x${string}`, abi: lycheeMachineAbi, functionName: "claimable", args: [address, t.token], chainId: activeChain.id }) as const)
        : [],
    query: { enabled: !!MACHINE_ADDRESS && !!address && !wrong && tokens.length > 0, refetchInterval: 10_000 },
  });

  if (!mounted) return <div className="ghost h-32 w-full" />;

  if (!isConnected || !address) {
    return (
      <div className="card flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-serif text-[22px]">Connect to see your onchain history.</p>
          <p className="t-label mt-1">Read-only: connecting shares your public address and nothing else.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setOpen(true)}>
          Connect wallet
        </button>
        <ConnectDialog open={open} onOpenChange={setOpen} />
      </div>
    );
  }

  const claimable = (claims.data ?? [])
    .map((r, i) => ({ t: tokens[i], v: r.status === "success" ? (r.result as bigint) : 0n }))
    .filter((x) => x.v > 0n);

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid gap-px overflow-hidden border border-line bg-line sm:grid-cols-4" style={{ borderRadius: 2 }}>
        <div className="bg-bg-1 p-4">
          <dt className="panel-title">Wallet</dt>
          <dd className="num mt-2 text-[14px]">{shortAddress(address, 8, 6)}</dd>
        </div>
        <div className="bg-bg-1 p-4">
          <dt className="panel-title">Network</dt>
          <dd className="mt-2 text-[14px]">{wrong ? <span className="text-crimson">Wrong network (chain {chainId})</span> : `${ACTIVE_NETWORK.name} · ${ACTIVE_NETWORK.chainId}`}</dd>
        </div>
        <div className="bg-bg-1 p-4">
          <dt className="panel-title">Balance</dt>
          <dd className="num mt-2 text-[14px]">{bal.data ? `${formatNumber(Number(formatUnits(bal.data.value, 18)), 5)} HYPE` : wrong ? "—" : bal.isError ? "RPC unavailable" : "…"}</dd>
        </div>
        <div className="bg-bg-1 p-4">
          <dt className="panel-title">Spent on pulls</dt>
          <dd className="num mt-2 text-[14px]">{MACHINE_ADDRESS ? "See confirmed pulls" : "0 HYPE"}</dd>
        </div>
      </dl>

      {MACHINE_ADDRESS ? (
        <div className="card p-5">
          <div className="panel-title">Claimable rewards</div>
          {claimable.length === 0 ? (
            <p className="t-label mt-3">Nothing to claim.</p>
          ) : (
            <ul className="mt-3 flex flex-col">
              {claimable.map(({ t, v }) => {
                const c = paid.claim?.token.toLowerCase() === t.token.toLowerCase() ? paid.claim : null;
                return (
                  <li key={t.token} className="flex items-center justify-between gap-3 border-b border-line py-2 text-[13.5px] last:border-0">
                    <span>{t.symbol}</span>
                    <span className="num ml-auto">{formatNumber(Number(formatUnits(v, t.decimals)), 2)}</span>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={c?.state === "signing" || c?.state === "pending"}
                      onClick={async () => {
                        await paid.claimReward(t.token);
                        claims.refetch();
                      }}
                    >
                      {c?.state === "signing" ? "Check wallet…" : c?.state === "pending" ? "Claiming…" : "Claim"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4">
            <PendingList rows={pending.data ?? []} onRefund={paid.refund} disabled={paid.busy} />
          </div>
        </div>
      ) : (
        <p className="t-caption">No Lychee machine is deployed on {ACTIVE_NETWORK.name} yet, so there are no confirmed pulls, pending settlements or claimable rewards for any wallet.</p>
      )}

      <ActivityTable player={address} limit={50} emptyTitle={<>No confirmed pulls for <em>this wallet.</em></>} />
    </div>
  );
}
