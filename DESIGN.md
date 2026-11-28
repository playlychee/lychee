# DESIGN

**Concept:** an ancient garden meets a modern onchain market. A brass-and-glass capsule instrument hidden in a classical garden in Elysium. Mysterious, elegant, slightly playful — never casino, never arcade, never generic crypto.

Lychee shares Montra's broad vocabulary (near-black ground, editorial serif, compact financial UI, thin rules, painted landscapes) while keeping its own identity: crimson fruit, antique brass, botanical engraving.

## Color

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#080909` | page |
| `--bg-1` | `#0D0F0E` | cards, panels |
| `--bg-2` | `#141614` | elevated, hover |
| `--line` / `--line-2` | `#252824` / `#323630` | rules, borders |
| `--fg` | `#F0EFE7` | primary text (ivory) |
| `--fg-1` / `--fg-2` / `--fg-3` | `#A2A59E` / `#666C65` / `#41463F` | secondary, muted, faint |
| `--forest` | `#29483D` | leaf, ornament |
| `--up` | `#51B78A` | market up |
| `--down` | `#C8636C` | market down (muted rose, distinct from crimson identity) |
| `--crimson` | `#B84651` | identity: logo, capsules, pull button, Rare |
| `--gold` | `#B6A078` | rarity only: Legendary, demo badge, brass |

Rules: the page is charcoal and ivory. Crimson appears on the machine, capsules, logo and the single primary action of a screen. Gold is reserved for Legendary and the machine's brass. Never full-red or full-green surfaces.

## Type

| Role | Face | Notes |
|---|---|---|
| Display / headings | **Instrument Serif** 400 + italic | Chosen over Cormorant (too delicate at body-adjacent sizes on dark) and Libre Caslon Display (too heavy). Selective italics: "The fruit of *chance.*" |
| Body / UI | **Inter** (cv11, ss01) | 14 px base, -0.005em |
| Data | **Geist Mono**, tabular | prices, addresses, hashes, percentages, eyebrows |

Scale: display `clamp(48, 7.2vw, 96)`; hero 44/58/76; title 32/40; subtitle 24; figure 34/44; lead 16–17; label 13; caption 12; eyebrow mono 10.5 uppercase +0.14em.

## Shape and density

- Radius **2px** everywhere (buttons, cards, inputs). No pills except status dots.
- 1px borders, `gap-px` grids on a `--line` background for ledger-like tables of cards.
- Header 56 px sticky + 36 px ticker. Content max-width 1240 px (1480 for /play), 16/24/32 px gutters.
- Tables: 64 px rows, 40 px caption headers, 36 px avatars, 2px radius avatars.
- Buttons: primary = ivory metal gradient; crimson = the pull; secondary = hairline + sheen. 44 px default, 52 large, 34 small.

## Artwork

Generated procedurally and deterministically by `scripts/artwork/paint.py` (numpy + Pillow) — no stock imagery, no external image service:

- `hero-garden` — dark repoussoir tree mass on the left (text sits on it), a luminous valley with a temple reflected in a lake, god-rays behind mountains.
- `footer-garden` — evening lake with a domed tholos, framing trees; the closing scene.
- `night-garden` — very dark moonlit valley for the final call to action.

Each ships as AVIF + WebP at 960/1600/2560 widths. Treatment in CSS: bottom mask fade, left-to-right legibility gradient, subtle SVG grain.

Botanical engravings (`components/lychee/botanical.tsx`, exported to `public/artwork/botanical/`): lychee branch with fruit, opened fruit, seed, and three "how it works" vignettes (gate, dial, opened capsule). Monochrome antique-gold strokes at 15–35% opacity, used sparingly.

## The machine

`components/machine/lychee-machine.tsx` — pure SVG, ~600 viewBox units tall:
domed brass cap with a leaf finial · antique glass globe (rim light, specular arcs, faint window reflection) · ~40 lychee capsules piled inside · riveted brass collar · blackened cabinet with diagonal engraving texture and botanical flank engravings · name plaque, status lamp, edition number · 24-tick crank dial (keyboard operable) · arched chute with flap · brass tray and plinth.

States: `idle` · `waiting` (lamp pulses, pile breathes) · `mixing` (crank turns 360°, capsules tumble ~1 s) · `dispensed` (flap opens, capsule drops and bounces) · `closed`. Reduced motion skips straight to the result.

Capsules (`capsule.tsx`): deep crimson sphere with engraved tubercle texture. Rarity is carried only by the seam band — patinated bronze (Common), ivory (Rare), antique gold with a faint halo (Legendary).

## Logo

Owner-supplied artwork (2026-11-28), kept as the master at `public/brand/source/lychee-logo.png`. It shows a crimson lychee with a faceted skin, a brass band and clasp, a brass stem and a green leaf, inside a thin gold ring with two four-point stars.

- **Mark** (`lychee-mark.*`, `png/lychee-mark-{16…512}.png`): the lychee and leaf only, cropped from inside the ring. Used at small sizes: header, footer, favicons, app icons. The ring and stars would turn to noise below about 64px.
- **Seal** (`lychee-seal.*`, `png/lychee-seal-dark-*.png`): the full artwork. Used large: X avatar, announcements.
- **Wordmark** (`lychee-wordmark{,-ink,-dark}.svg`): the mark plus "lychee" in Instrument Serif, outlined to paths, in ivory, ink and on-ink versions.
- **App icons:** `app/icon.png`, `app/apple-icon.png` (on #080909) and `app/favicon.ico` (16/32/48).

Regenerate everything from the master with `python3 scripts/brand/logo-assets.py && node scripts/brand/build.mts`, then `node scripts/brand/render.mjs <dev-url>` for the social and OG images. The contact sheet is at `docs/brand-sheet.png`.

## Motion

Motion (`motion/react`) with `MotionConfig reducedMotion="user"`. Total reveal ≈ 2.6 s and always skippable. No marquees (the ticker scrolls manually), no infinite decorative loops except the waiting lamp.

## Voice

Short, confident, slightly poetic, always subordinate to clear product information. "The fruit of chance." "Every pull leaves a trace." "The garden is quiet." Avoid: revolutionary, moon, guaranteed, risk-free, GameFi.

## Accessibility

Visible 1px ivory focus rings; skip link; `aria-live` pull status; result dialog labelled; keyboard-operable crank; tables with `scope` and `aria-sort`; contrast ≥ 4.5:1 for body text (`--fg-1` on `--bg` ≈ 7.6:1); no horizontal overflow at 375 px (tested).
