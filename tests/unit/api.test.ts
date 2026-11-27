import { describe, expect, it } from "vitest";
import { GET as commit } from "@/app/api/demo/commit/route";
import { POST as reveal } from "@/app/api/demo/reveal/route";
import { commitmentFor } from "@/lib/fairness/rng";
import { formatPct, formatUsd, shortAddress } from "@/lib/utils";

const SESSION = "0123456789abcdef0123456789abcdef";
const req = (url: string, init?: RequestInit) => new Request(`http://test${url}`, { ...init, headers: { "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}`, ...(init?.headers ?? {}) } });

describe("demo beacon API", () => {
  it("publishes a commitment that the later reveal satisfies", async () => {
    const c = await (await commit(req(`/api/demo/commit?session=${SESSION}&nonce=4`))).json();
    expect(c.commitment).toMatch(/^[0-9a-f]{64}$/);
    const r = await (await reveal(req("/api/demo/reveal", { method: "POST", body: JSON.stringify({ session: SESSION, nonce: 4, clientSeed: "hello" }) }))).json();
    expect(await commitmentFor(r.serverSeed)).toBe(c.commitment);
    expect(r.demo).toBe(true);
  });
  it("derives a different seed per nonce", async () => {
    const a = await (await commit(req(`/api/demo/commit?session=${SESSION}&nonce=1`))).json();
    const b = await (await commit(req(`/api/demo/commit?session=${SESSION}&nonce=2`))).json();
    expect(a.commitment).not.toBe(b.commitment);
  });
  it("validates input", async () => {
    expect((await commit(req("/api/demo/commit?session=nothex&nonce=1"))).status).toBe(400);
    expect((await commit(req(`/api/demo/commit?session=${SESSION}&nonce=-1`))).status).toBe(400);
    expect((await reveal(req("/api/demo/reveal", { method: "POST", body: "{" }))).status).toBe(400);
    expect((await reveal(req("/api/demo/reveal", { method: "POST", body: JSON.stringify({ session: SESSION, nonce: 1, clientSeed: "" }) }))).status).toBe(400);
    expect((await reveal(req("/api/demo/reveal", { method: "POST", body: JSON.stringify({ session: SESSION, nonce: 1, clientSeed: "x".repeat(65) }) }))).status).toBe(400);
  });
  it("rate limits a single client", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 30; i++) {
      const r = await reveal(new Request("http://test/api/demo/reveal", { method: "POST", headers: { "x-forwarded-for": "192.0.2.77" }, body: JSON.stringify({ session: SESSION, nonce: i, clientSeed: "s" }) }));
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
