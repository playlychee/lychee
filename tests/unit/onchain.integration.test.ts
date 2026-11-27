/**
 * Opt-in integration test against a local Anvil deployment:
 *   anvil &  forge script contracts/script/Deploy.s.sol --tc Deploy --rpc-url local --broadcast --unlocked --sender <anvil0>
 *   (enable paid pulls, pull, reveal — see DEPLOYMENT.md "Local end-to-end")
 *   LYCHEE_LOCAL_MACHINE=0x… pnpm test
 */
import { describe, expect, it } from "vitest";

const machine = process.env.LYCHEE_LOCAL_MACHINE;

describe.skipIf(!machine)("onchain readers (local anvil)", () => {
  it("reads live stats and settled activity", async () => {
    process.env.NEXT_PUBLIC_NETWORK = "local";
    process.env.NEXT_PUBLIC_MACHINE_ADDRESS = machine!;
    const { readStats, readActivity } = await import("@/lib/blockchain/protocol");
    const s = await readStats();
    expect(s.status).toBe("ok");
    if (s.status === "ok") expect(s.totalPulls).toBeGreaterThan(0);
    const a = await readActivity();
    expect(a.status).toBe("ok");
    expect(a.events.length).toBeGreaterThan(0);
    expect(a.events[0].txHash).toMatch(/^0x[0-9a-f]{64}$/);
  });
});
