import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Next.js inlines NEXT_PUBLIC_* only for literal `process.env.NEXT_PUBLIC_X` references.
 * A dynamic lookup (`process.env[key]`) silently becomes undefined in the browser, which
 * once made the client ignore the configured network and machine. Guard against it.
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

describe("NEXT_PUBLIC env inlining", () => {
  it("never reads process.env dynamically in app code", () => {
    const offenders = ["app", "components", "config", "hooks", "lib"]
      .flatMap(files)
      .filter((f) => /process\.env\[/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
