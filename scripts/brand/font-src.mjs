// Prints the @font-face sources next/font generated for Instrument Serif (used to embed the wordmark font).
import { chromium } from "@playwright/test";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage();
await p.goto(process.argv[2] ?? "http://localhost:3100/about", { waitUntil: "networkidle" });
const r = await p.evaluate(() => {
  const out = [];
  for (const sh of document.styleSheets) {
    let rules; try { rules = sh.cssRules; } catch { continue; }
    for (const ru of rules) if (ru instanceof CSSFontFaceRule && /Instrument|Inter|Geist/i.test(ru.style.fontFamily) && /U\+0-FF/.test(ru.style.getPropertyValue("unicode-range"))) out.push(`${ru.style.fontFamily} ${ru.style.fontStyle} ${ru.style.getPropertyValue("unicode-range").slice(0, 30)} ${ru.style.getPropertyValue("src")}`);
  }
  return out;
});
console.log(r.join("\n"));
await b.close();
