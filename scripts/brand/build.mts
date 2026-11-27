/**
 * Builds Lychee's static brand assets from the single emblem definition.
 *
 *   node scripts/brand/build.mts
 *
 * SVG: icon (color / ivory / crimson / ink), seal, dark-background icon,
 *      horizontal wordmarks (outlined glyphs, no font dependency), favicon.
 * PNG: rendered by scripts/brand/render.mjs (needs a browser).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { BRAND, emblemSvg, type EmblemVariant } from "../../lib/brand/emblem.ts";

const OUT = "public/brand";
mkdirSync(OUT, { recursive: true });

const wm = JSON.parse(readFileSync("lib/brand/wordmark-path.json", "utf8")) as { d: string; width: number; ascent: number; descent: number; upem: number; xHeight: number };

function inner(svg: string) {
  return svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
}

const textColor: Record<EmblemVariant, string> = { color: BRAND.ivory, ivory: BRAND.ivory, crimson: BRAND.crimson, ink: BRAND.ink };

function wordmark(variant: EmblemVariant, background: string | null = null) {
  // Emblem 32 units tall; text cap/x-height sized so the lowercase sits optically with the fruit.
  const ASCENDER_TOP = 250; // top of "l" in font units (y-down)
  const scale = 23 / (wm.ascent - ASCENDER_TOP); // "l" ≈ fruit height
  const textW = wm.width * scale;
  const gap = 9;
  const emblem = inner(emblemSvg(variant));
  const W = 32 + gap + textW;
  const H = 40;
  const textY = 31.5 - wm.ascent * scale; // baseline sits on the fruit's base
  const bg = background ? `<rect x="-12" y="-10" width="${(W + 24).toFixed(1)}" height="${H + 20}" fill="${background}"/>` : "";
  const vb = background ? `-12 -10 ${(W + 24).toFixed(1)} ${H + 20}` : `0 0 ${W.toFixed(1)} ${H}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="Lychee">${bg}<g transform="translate(0 2)">${emblem}</g><path transform="translate(${32 + gap} ${textY.toFixed(2)}) scale(${scale.toFixed(5)})" d="${wm.d}" fill="${textColor[variant]}"/></svg>`;
}

const files: Record<string, string> = {
  "lychee-icon.svg": emblemSvg("color", { size: 512 }),
  "lychee-icon-ivory.svg": emblemSvg("ivory", { size: 512 }),
  "lychee-icon-crimson.svg": emblemSvg("crimson", { size: 512 }),
  "lychee-icon-ink.svg": emblemSvg("ink", { size: 512 }),
  "lychee-icon-dark.svg": emblemSvg("color", { size: 512, background: BRAND.ink, padding: 5 }),
  "lychee-seal.svg": emblemSvg("color", { size: 512, seal: true }),
  "lychee-seal-ivory.svg": emblemSvg("ivory", { size: 512, seal: true }),
  "lychee-wordmark.svg": wordmark("color"),
  "lychee-wordmark-ivory.svg": wordmark("ivory"),
  "lychee-wordmark-crimson.svg": wordmark("crimson"),
  "lychee-wordmark-ink.svg": wordmark("ink"),
  "lychee-wordmark-dark.svg": wordmark("color", BRAND.ink),
};

for (const [name, svg] of Object.entries(files)) writeFileSync(`${OUT}/${name}`, svg + "\n");
// Favicon via the App Router file convention.
writeFileSync("app/icon.svg", emblemSvg("color", { size: 32, background: null }) + "\n");
console.log(`wrote ${Object.keys(files).length} brand SVGs + app/icon.svg`);
