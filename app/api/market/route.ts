import { connection } from "next/server";
import { fetchOverview } from "@/lib/market-data/montra";
import type { MarketResult } from "@/lib/market-data/types";

export async function GET() {
  await connection();
  let body: MarketResult;
  try {
    body = { status: "ok", data: await fetchOverview() };
  } catch (e) {
    body = { status: "unavailable", reason: e instanceof Error ? e.message : "unknown error", at: Date.now() };
  }
  return Response.json(body, {
    headers: { "cache-control": "public, max-age=0, s-maxage=15, stale-while-revalidate=30" },
  });
}
