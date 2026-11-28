/**
 * Renders raster brand + social assets with a headless browser.
 * Requires the dev server (for the live machine illustration):
 *
 *   pnpm dev            # in another terminal (default http://localhost:3000)
 *   node scripts/brand/render.mjs http://localhost:3000
 *
 * Outputs
 *   public/machine/lychee-machine.svg|png     transparent machine illustration
 *   public/machine/capsule-{rarity}.svg|png   capsule per rarity
 *   public/brand/png/*                         icon / favicon sizes
 *   app/apple-icon.png, app/favicon.ico        App Router icon conventions
 *   app/opengraph-image.png, app/twitter-image.png
 *   public/brand/social/*                      X avatar, X header, announcements
 */
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const base = process.argv[2] ?? "http://localhost:3000";
for (const d of ["public/machine", "public/brand/png", "public/brand/social"]) mkdirSync(d, { recursive: true });

const b64 = (p) => readFileSync(p).toString("base64");
const font = (name, file, style = "normal") => `@font-face{font-family:"${name}";src:url(data:font/woff2;base64,${b64(`public/brand/fonts/${file}`)}) format("woff2");font-style:${style};}`;
const FONTS = font("LySerif", "instrument-serif-latin.woff2") + font("LySerif", "instrument-serif-italic-latin.woff2", "italic") + font("LySans", "inter-latin.woff2") + font("LyMono", "geist-mono-latin.woff2");
const art = (name) => `data:image/webp;base64,${b64(`public/artwork/${name}-1600.webp`)}`;
const svgData = (p) => `data:image/svg+xml;base64,${b64(p)}`;

const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const ctx = await browser.newContext({ deviceScaleFactor: 2, reducedMotion: "reduce" });
const page = await ctx.newPage();

// 1. Machine + capsules, captured from the live components.
await page.setViewportSize({ width: 1200, height: 900 });
await page.goto(`${base}/`, { waitUntil: "networkidle" });
// Isolate the machine on a transparent page so the PNG has a true alpha background.
await page.evaluate(() => {
  const svg = document.querySelector('svg[aria-label^="The Lychee capsule machine"]').cloneNode(true);
  svg.style.width = "840px";
  svg.style.display = "block";
  document.body.replaceChildren(svg);
  for (const el of [document.documentElement, document.body]) {
    el.style.background = "transparent";
    el.style.padding = "0";
    el.style.margin = "0";
  }
  document.body.className = "";
});
const machine = page.locator("body > svg");
writeFileSync("public/machine/lychee-machine.svg", await machine.evaluate((el) => el.outerHTML.replace(/style="[^"]*"/, "")));
await machine.screenshot({ path: "public/machine/lychee-machine.png", omitBackground: true });

await page.goto(`${base}/fairness`, { waitUntil: "networkidle" });
for (const r of ["legendary", "rare", "common"]) {
  const svg = await page.evaluate((rarity) => {
    const label = { legendary: "Legendary", rare: "Rare", common: "Common" }[rarity];
    const rows = [...document.querySelectorAll("svg")].filter((s) => s.getAttribute("viewBox") === "-24 -24 48 48");
    const hit = rows.find((s) => s.parentElement?.textContent?.includes(label));
    return hit?.outerHTML ?? null;
  }, r);
  if (svg) {
    const sized = svg.replace(/width="\d+"/, 'width="512"').replace(/height="\d+"/, 'height="512"').replace(/class="[^"]*"/, "");
    writeFileSync(`public/machine/capsule-${r}.svg`, sized.includes("xmlns") ? sized : sized.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'));
  }
}

// Botanical engravings, captured from the live components.
mkdirSync("public/artwork/botanical", { recursive: true });
await page.goto(`${base}/`, { waitUntil: "networkidle" });
const botanicals = await page.evaluate(() => {
  const pick = (vb) => document.querySelector(`svg[viewBox="${vb}"]`)?.outerHTML ?? null;
  return { branch: pick("0 0 420 320"), "open-fruit": pick("0 0 200 200") };
});
await page.goto(`${base}/about`, { waitUntil: "networkidle" });
botanicals.seed = await page.evaluate(() => document.querySelector('svg[viewBox="0 0 120 160"]')?.outerHTML ?? null);
for (const [k, v] of Object.entries(botanicals)) {
  if (!v) continue;
  const clean = v.replace(/class="[^"]*"/, "").replace(/style="[^"]*"/, "");
  writeFileSync(`public/artwork/botanical/lychee-${k}.svg`, clean.includes("xmlns") ? clean : clean.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'));
}

// 2. Generic HTML → PNG renderer.
async function render(path, w, h, body, { transparent = false, scale = 1 } = {}) {
  const p = await ctx.newPage();
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(
    `<!doctype html><html><head><style>${FONTS}*{margin:0;box-sizing:border-box}html,body{width:${w}px;height:${h}px;overflow:hidden;background:${transparent ? "transparent" : "#080909"};color:#F0EFE7;font-family:LySans,sans-serif}.serif{font-family:LySerif,serif;font-weight:400;letter-spacing:-0.02em}.mono{font-family:LyMono,monospace;letter-spacing:.14em;text-transform:uppercase}em{font-style:italic}</style></head><body>${body}</body></html>`,
    { waitUntil: "load" },
  );
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path, omitBackground: transparent, scale: scale === 1 ? "css" : "device" });
  await p.close();
}

const machinePng = `data:image/png;base64,${b64("public/machine/lychee-machine.png")}`;
const icon = svgData("public/brand/lychee-icon.svg");
const seal = svgData("public/brand/lychee-seal.svg");
const wordmark = svgData("public/brand/lychee-wordmark.svg");

// Icons
for (const s of [16, 32, 48, 64, 180, 192, 512]) {
  await render(`public/brand/png/lychee-icon-${s}.png`, s, s, `<img src="${icon}" width="${s}" height="${s}">`, { transparent: true });
  await render(`public/brand/png/lychee-icon-dark-${s}.png`, s, s, `<div style="width:${s}px;height:${s}px;background:#080909;display:flex;align-items:center;justify-content:center"><img src="${icon}" width="${Math.round(s * 0.78)}" height="${Math.round(s * 0.78)}"></div>`);
}
writeFileSync("app/apple-icon.png", readFileSync("public/brand/png/lychee-icon-dark-180.png"));

const scene = (name, pos = "60% 50%", dim = 0.55) =>
  `<div style="position:absolute;inset:0;background:url(${art(name)}) ${pos}/cover"></div><div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(8,9,9,${dim + 0.3}) 0%,rgba(8,9,9,${dim * 0.6}) 50%,rgba(8,9,9,${dim * 0.2}) 100%)"></div><div style="position:absolute;inset:0;background:linear-gradient(180deg,transparent 55%,#080909 100%)"></div>`;

// Open Graph / Twitter card
const og = `${scene("hero-garden")}
<div style="position:absolute;left:72px;top:70px"><img src="${wordmark}" height="40"></div>
<div style="position:absolute;left:72px;bottom:96px;width:620px">
  <div class="mono" style="font-size:14px;color:#A2A59E">The onchain gacha of Elysium</div>
  <div class="serif" style="font-size:104px;line-height:.98;margin-top:20px">The fruit of <em style="color:#efe3cf">chance.</em></div>
</div>
<img src="${machinePng}" style="position:absolute;right:70px;bottom:28px;height:540px;filter:drop-shadow(0 30px 40px rgba(0,0,0,.6))">`;
await render("app/opengraph-image.png", 1200, 630, og);
writeFileSync("app/twitter-image.png", readFileSync("app/opengraph-image.png"));
writeFileSync("public/brand/social/og-default.png", readFileSync("app/opengraph-image.png"));

// X profile picture
await render("public/brand/social/x-avatar.png", 400, 400, `${scene("night-garden", "50% 60%", 0.4)}<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center"><img src="${seal}" width="300" height="300"></div>`);

// X header (1500×500)
await render(
  "public/brand/social/x-header.png",
  1500,
  500,
  `${scene("hero-garden", "50% 58%", 0.35)}
  <div style="position:absolute;right:120px;bottom:90px;text-align:right">
    <div class="serif" style="font-size:76px;line-height:1">The fruit of <em style="color:#efe3cf">chance.</em></div>
    <div class="mono" style="font-size:13px;color:#A2A59E;margin-top:18px">One pull. A piece of Elysium.</div>
  </div>`,
);

// Platform announcement
await render(
  "public/brand/social/announcement-demo.png",
  1200,
  675,
  `${scene("night-garden", "50% 60%", 0.5)}
  <div style="position:absolute;left:72px;top:64px"><img src="${wordmark}" height="36"></div>
  <div style="position:absolute;left:72px;bottom:90px;width:600px">
    <div class="mono" style="font-size:13px;color:#B6A078">Now open · Demo mode</div>
    <div class="serif" style="font-size:84px;line-height:1;margin-top:18px">The Genesis Machine <em>is open.</em></div>
    <div style="font-size:20px;line-height:30px;color:#A2A59E;margin-top:22px">Free demo pulls with published odds and verifiable results. No deposit, nothing transferred.</div>
  </div>
  <img src="${machinePng}" style="position:absolute;right:80px;bottom:40px;height:560px">`,
);

// Reward pool announcement (no prices — they go stale)
const tiers = [
  ["Legendary", "#B6A078", "MONTRA · LiquidV", "5%"],
  ["Rare", "#B84651", "EACCAT · BLOB · TOKOS · NUM", "25%"],
  ["Common", "#A2A59E", "CHAMELEON · TAIL · UNSEEN · YTR · PANTHEON · JELLY · AGI · TESTICLES · KLASH", "70%"],
];
await render(
  "public/brand/social/announcement-reward-pool.png",
  1200,
  675,
  `${scene("footer-garden", "50% 55%", 0.6)}
  <div style="position:absolute;left:72px;top:64px"><img src="${wordmark}" height="36"></div>
  <div style="position:absolute;left:72px;top:150px">
    <div class="mono" style="font-size:13px;color:#A2A59E">Genesis Machine · reward pool</div>
    <div class="serif" style="font-size:70px;line-height:1;margin-top:16px">The top fifteen <em>of Montra.</em></div>
  </div>
  <div style="position:absolute;left:72px;right:72px;bottom:72px;display:grid;gap:1px;background:#252824;border:1px solid #252824">
    ${tiers.map(([n, c, t, p]) => `<div style="display:flex;align-items:center;gap:24px;background:rgba(13,15,14,.92);padding:20px 24px"><div class="serif" style="width:170px;font-size:32px;color:${c}">${n}</div><div style="flex:1;font-size:18px;color:#F0EFE7">${t}</div><div class="mono" style="font-size:16px;letter-spacing:.04em;color:#F0EFE7">${p}</div></div>`).join("")}
  </div>
  <div style="position:absolute;right:72px;top:72px;font-size:13px;color:#666C65">Montra top 15 · verified by contract address</div>`,
);

// Product demonstration
await render(
  "public/brand/social/product-demo.png",
  1200,
  675,
  `<div style="position:absolute;inset:0;background:radial-gradient(60% 70% at 32% 50%,rgba(184,70,81,.12),transparent 70%),#080909"></div>
  <img src="${machinePng}" style="position:absolute;left:90px;top:40px;height:600px">
  <div style="position:absolute;left:600px;top:120px;width:520px">
    <div class="mono" style="font-size:13px;color:#A2A59E">How a pull works</div>
    ${[
      ["01", "Commit", "The seed's hash is published before you pull."],
      ["02", "Pull", "Turn the crank. Your own seed is mixed in."],
      ["03", "Reveal", "The capsule opens only once the result is final."],
      ["04", "Verify", "Recompute every step in your browser."],
    ]
      .map(([n, t, d]) => `<div style="display:flex;gap:20px;border-top:1px solid #252824;padding:20px 0"><div class="mono" style="font-size:12px;color:#666C65;padding-top:8px">${n}</div><div><div class="serif" style="font-size:34px">${t}</div><div style="font-size:16px;color:#A2A59E;margin-top:4px">${d}</div></div></div>`)
      .join("")}
  </div>`,
);

await browser.close();

// favicon.ico from the 16/32/48 PNGs (Pillow)
execFileSync("python3", [
  "-c",
  "from PIL import Image;ims=[Image.open(f'public/brand/png/lychee-icon-{s}.png').convert('RGBA') for s in (16,32,48)];ims[2].save('app/favicon.ico',sizes=[(16,16),(32,32),(48,48)],append_images=ims[:2])",
]);
console.log("rendered machine, capsules, icons, OG and social assets");
