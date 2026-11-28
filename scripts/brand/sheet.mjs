// Renders a contact sheet of every brand variant to docs/brand-sheet.png for review.
import { chromium } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
const dir = "public/brand";
const svgs = [...readdirSync(dir).filter((f) => /\.(svg|webp)$/.test(f))];
const cell = (f) => {
  const light = /ink/.test(f);
  return `<figure style="margin:0;background:${light ? "#F0EFE7" : "#141614"};border:1px solid #252824;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:18px;height:200px"><img src="data:${f.endsWith(".svg") ? "image/svg+xml" : "image/webp"};base64,${readFileSync(`${dir}/${f}`).toString("base64")}" style="max-height:${/wordmark/.test(f) ? 60 : 110}px;max-width:300px"><figcaption style="font:11px monospace;color:#666C65">${f}</figcaption></figure>`;
};
const tiny = [16, 32, 64].map((s) => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><img src="data:image/png;base64,${readFileSync(`${dir}/png/lychee-mark-${s * 2}.png`).toString("base64")}" width="${s}" height="${s}"><span style="font:10px monospace;color:#666C65">${s}px</span></div>`).join("");
const b = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const p = await b.newPage({ viewport: { width: 1080, height: 900 } });
await p.setContent(`<body style="margin:0;padding:24px;background:#080909"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">${svgs.map(cell).join("")}<figure style="margin:0;background:#141614;border:1px solid #252824;display:flex;align-items:end;justify-content:center;gap:18px;padding:18px;height:200px">${tiny}</figure></div></body>`);
await p.screenshot({ path: process.argv[2] ?? "docs/brand-sheet.png", fullPage: true });
await b.close();
