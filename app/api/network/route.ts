import { connection } from "next/server";
import { ACTIVE_NETWORK } from "@/config/network";

/** Server-side RPC health probe: verifies the chain ID the RPC actually reports. */
export async function GET() {
  await connection();
  const started = Date.now();
  const rpc = async (method: string) => {
    const res = await fetch(ACTIVE_NETWORK.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: [] }),
      signal: AbortSignal.timeout(6_000),
      cache: "no-store",
    });
    const j = await res.json();
    if (j.error) throw new Error(j.error.message);
    return j.result as string;
  };
  try {
    const [chainId, block] = await Promise.all([rpc("eth_chainId"), rpc("eth_blockNumber")]);
    const id = parseInt(chainId, 16);
    return Response.json({
      status: id === ACTIVE_NETWORK.chainId ? "ok" : "mismatch",
      expectedChainId: ACTIVE_NETWORK.chainId,
      chainId: id,
      blockNumber: parseInt(block, 16),
      latencyMs: Date.now() - started,
      network: ACTIVE_NETWORK.name,
    }, { headers: { "cache-control": "public, s-maxage=10" } });
  } catch (e) {
    return Response.json({
      status: "down",
      expectedChainId: ACTIVE_NETWORK.chainId,
      error: e instanceof Error ? e.message : "rpc error",
      network: ACTIVE_NETWORK.name,
    });
  }
}
