// Captures full-page screenshots of every major route at desktop and mobile widths.
//   node scripts/screenshots.mjs [baseUrl] [outDir]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3100";
const out = process.argv[3] ?? "docs/screenshots";
const only = process.env.ONLY?.split(",");
const routes = ["/", "/play", "/pool", "/activity", "/fairness", "/portfolio", "/about", "/docs", "/faq", "/legal/terms", "/legal/responsible-play"];
const sizes = (process.env.SIZES ?? "1440,375").split(",").map(Number);
mkdirSync(out, { recursive: true });

// Prefer Playwright's bundled Chromium; fall back to an installed Chrome.
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
for (const width of sizes) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 812 : 900 }, deviceScaleFactor: width < 600 ? 2 : 1, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  for (const r of routes) {
    if (only && !only.includes(r)) continue;
    await page.goto(base + r, { waitUntil: "networkidle" }).catch(() => {});
    // scroll through so lazy images and in-view effects load
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(1200);
    const name = (r === "/" ? "home" : r.slice(1).replace(/\//g, "-")) + `-${width}.png`;
    await page.screenshot({ path: `${out}/${name}`, fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(`${name}${overflow > 0 ? `  ⚠ horizontal overflow ${overflow}px` : ""}`);
  }
  await ctx.close();
}
await browser.close();
