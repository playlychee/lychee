import { chromium } from "@playwright/test";
const b = await chromium.launch({ channel: "chrome" });
const W = Number(process.env.W ?? 375);
const p = await (await b.newContext({ viewport: { width: W, height: 812 }, deviceScaleFactor: 2, reducedMotion: "reduce" })).newPage();
for (const r of (process.env.ROUTES ?? "/,/fairness,/docs").split(",")) {
  await p.goto((process.env.BASE ?? "http://localhost:3100") + r, { waitUntil: "networkidle" });
  await p.waitForTimeout(800);
  const res = await p.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
    window.scrollTo(0, 0);
    const out = [`scrollWidth=${document.documentElement.scrollWidth}`];
    for (const el of document.querySelectorAll("body *")) {
      const rc = el.getBoundingClientRect();
      if (rc.right > window.innerWidth + 1 && rc.width > 0 && !el.closest("[role=region]")) {
        let anc = el.parentElement, clipped = false;
        while (anc && anc !== document.body) { const s = getComputedStyle(anc); if (/(auto|hidden|scroll|clip)/.test(s.overflowX)) { clipped = true; break; } anc = anc.parentElement; }
        out.push((clipped ? '[clipped] ' : '') + `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 70)} right=${Math.round(rc.right)}`);
      }
    }
    return out.filter((x) => !x.startsWith("[clipped]")).slice(0, 10);
  });
  console.log(r, res);
}
await b.close();
