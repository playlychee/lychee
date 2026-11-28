import { describe, expect, it } from "vitest";
import { GET as activity } from "@/app/api/activity/route";
import { formatPct, formatUsd, shortAddress } from "@/lib/utils";

describe("activity API", () => {
  it("rejects an invalid player address", async () => {
    const r = await activity(new Request("http://test/api/activity?player=nope", { headers: { "x-forwarded-for": "198.51.100.1" } }));
    expect(r.status).toBe(400);
  });
  it("rate limits a single client", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 40; i++) {
      const r = await activity(new Request("http://test/api/activity?player=nope", { headers: { "x-forwarded-for": "192.0.2.77" } }));
      statuses.push(r.status);
    }
    expect(statuses).toContain(429);
  });
});

describe("formatting", () => {
  it("formats tiny prices with subscript zeros", () => {
    expect(formatUsd(0.000012345)).toBe("$0.0₄123");
    expect(formatUsd(0.00056)).toBe("$0.000560");
    expect(formatUsd(65.7)).toBe("$65.7");
    expect(formatUsd(null)).toBe("—");
  });
  it("formats percentages and addresses", () => {
    expect(formatPct(12.345)).toBe("+12.35%");
    expect(formatPct(-3)).toBe("-3.00%");
    expect(shortAddress("0x063f7cc5339f92a5fd7baf3d22233044fda1f327")).toBe("0x063f…f327");
  });
});
