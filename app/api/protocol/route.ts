import { connection } from "next/server";
import { readStats } from "@/lib/blockchain/protocol";

export async function GET() {
  await connection();
  return Response.json(await readStats(), { headers: { "cache-control": "public, s-maxage=15, stale-while-revalidate=30" } });
}
