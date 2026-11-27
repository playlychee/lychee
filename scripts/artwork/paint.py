"""
Lychee — procedural classical landscape painter.

Generates original, painterly landscape artwork (hero + footer) without any
external image service. Everything is derived from seeded noise, so output is
deterministic and reproducible:

    python3 scripts/artwork/paint.py            # writes public/artwork/*.webp|avif

The look is inspired by Romantic-era landscape painting (dark repoussoir trees,
a luminous distant valley, classical architecture lost in haze) and graded to
Lychee's palette: charcoal, forest green, antique ivory, a hint of warm gold.
"""

from __future__ import annotations

import math
import os
import sys
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "artwork")


# ----------------------------------------------------------------------------
# Noise helpers
# ----------------------------------------------------------------------------

def fbm(w: int, h: int, rng: np.random.Generator, base: float, octaves: int = 6,
        gain: float = 0.5, aniso: float = 1.0) -> np.ndarray:
    """Fractal value noise in [0,1]. `base` is the size in px of the largest
    feature; `aniso` > 1 stretches features horizontally."""
    out = np.zeros((h, w), np.float32)
    amp, total, scale = 1.0, 0.0, base
    for _ in range(octaves):
        gw = max(2, int(w / (scale * aniso)) + 2)
        gh = max(2, int(h / scale) + 2)
        g = rng.random((gh, gw)).astype(np.float32)
        im = Image.fromarray(g).resize((w, h), Image.BICUBIC)
        out += amp * np.asarray(im, np.float32)
        total += amp
        amp *= gain
        scale /= 2.0
        if scale < 1.5:
            break
    out /= total
    lo, hi = np.percentile(out, 0.5), np.percentile(out, 99.5)
    return np.clip((out - lo) / (hi - lo + 1e-6), 0, 1)


def noise1d(n: int, rng: np.random.Generator, base: float, octaves: int = 7,
            gain: float = 0.52, ridged: bool = False) -> np.ndarray:
    xs = np.arange(n, dtype=np.float32)
    out = np.zeros(n, np.float32)
    amp, total, scale = 1.0, 0.0, base
    for _ in range(octaves):
        k = int(n / scale) + 3
        pts = rng.random(k).astype(np.float32)
        t = xs / scale
        i = np.floor(t).astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        v = pts[i] * (1 - f) + pts[i + 1] * f
        if ridged:
            v = 1 - np.abs(2 * v - 1)
        out += amp * v
        total += amp
        amp *= gain
        scale /= 2
        if scale < 1:
            break
    return out / total


def hexrgb(h: str) -> np.ndarray:
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255.0


def lerp(a, b, t):
    return a + (b - a) * t


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def paste(canvas: np.ndarray, mask: np.ndarray, color: np.ndarray):
    """Alpha-composite a colour (HxWx3 or 3) through a mask (HxW) onto canvas."""
    m = mask[..., None]
    canvas[:] = canvas * (1 - m) + color * m


# ----------------------------------------------------------------------------
# Scene elements
# ----------------------------------------------------------------------------

@dataclass
class Scene:
    w: int
    h: int
    seed: int
    horizon: float          # fraction of height
    sun: tuple[float, float]  # fraction coords
    sky_top: str
    sky_mid: str
    haze: str
    sun_col: str
    warmth: float = 1.0


def paint_sky(s: Scene, rng) -> np.ndarray:
    w, h = s.w, s.h
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    yn = Y / h
    top, mid, haze = hexrgb(s.sky_top), hexrgb(s.sky_mid), hexrgb(s.haze)
    t = smoothstep(0.0, s.horizon, yn)[..., None]
    sky = lerp(top, mid, np.clip(t * 1.25, 0, 1))
    sky = lerp(sky, haze, smoothstep(s.horizon * 0.55, s.horizon * 1.02, yn)[..., None] * 0.85)

    # sun glow
    sx, sy = s.sun[0] * w, s.sun[1] * h
    d = np.sqrt(((X - sx) / w) ** 2 * 1.0 + ((Y - sy) / h) ** 2 * 2.2)
    glow = np.exp(-d * 6.0)[..., None]
    core = np.exp(-d * 28.0)[..., None]
    sun = hexrgb(s.sun_col)
    sky = sky + sun * glow * 0.55 * s.warmth + sun * core * 0.5

    # clouds: anisotropic fbm, lit from the sun direction
    dens = fbm(w, h, rng, base=w * 0.22, octaves=8, gain=0.55, aniso=2.6)
    detail = fbm(w, h, rng, base=w * 0.05, octaves=6, gain=0.5, aniso=1.6)
    dens = dens * 0.78 + detail * 0.22
    band = smoothstep(0.02, 0.18, yn) * (1 - smoothstep(s.horizon * 0.78, s.horizon * 1.0, yn))
    cloud = smoothstep(0.42, 0.78, dens) * band
    # lighting: sample density offset toward the sun -> lit edges
    dx = int(np.sign(sx - w / 2) * w * 0.006) or 6
    dy = int(h * 0.010)
    shifted = np.roll(np.roll(dens, -dy, axis=0), dx, axis=1)
    lightness = np.clip((dens - shifted) * 4.0 + 0.45, 0, 1)
    near_sun = np.exp(-d * 3.2)
    cloud_dark = hexrgb("#141a17")
    cloud_mid = hexrgb("#4b5249")
    cloud_lit = lerp(hexrgb("#c8b994"), sun, 0.35)
    ccol = lerp(cloud_dark, cloud_mid, lightness[..., None])
    ccol = lerp(ccol, cloud_lit, (lightness * near_sun * 1.4).clip(0, 1)[..., None])
    # higher clouds are darker (storm-like canopy)
    ccol = ccol * (0.55 + 0.45 * smoothstep(0.0, s.horizon, yn))[..., None]
    sky = lerp(sky, ccol, (cloud * 0.92)[..., None])

    # god-ray streaks
    ang = np.arctan2(Y - sy, X - sx)
    rays = fbm(720, 4, rng, base=24, octaves=3)[1]
    ridx = ((ang + math.pi) / (2 * math.pi) * 719).astype(int)
    r = rays[ridx]
    sky = sky + sun * (smoothstep(0.55, 1.0, r) * glow[..., 0] * 0.16)[..., None]
    return sky


def ridge_profile(n, rng, base, amp, y0, ridged=True, octaves=8):
    p = noise1d(n, rng, base, octaves=octaves, ridged=ridged)
    p = (p - p.min()) / (p.max() - p.min() + 1e-6)
    return y0 - p * amp


def paint_ridge(canvas, s: Scene, rng, y0, amp, base, color, haze_amt, light_amt=0.25,
                ridged=True, texture=0.12, profile=None):
    w, h = s.w, s.h
    prof = profile if profile is not None else ridge_profile(w, rng, base, amp, y0 * h, ridged)
    Y = np.arange(h, dtype=np.float32)[:, None]
    mask = smoothstep(-1.2, 1.2, Y - prof[None, :])
    col = lerp(hexrgb(color), hexrgb(s.haze), haze_amt)
    # slope lighting from the sun side
    k = max(3, int(w * 0.010))
    slope = np.convolve(np.gradient(prof), np.ones(k) / k, mode="same")
    slope = slope / (np.abs(slope).max() + 1e-6) * 2.0
    sundir = 1.0 if s.sun[0] * w > w / 2 else -1.0
    lit = np.clip(-slope * sundir * 0.9, -1, 1)
    tex = fbm(w, h, rng, base=max(8, amp * 0.25 + 8), octaves=5, aniso=1.3)
    depth = np.clip((Y - prof[None, :]) / (amp * 0.9 + 1), 0, 1)
    rock = fbm(w, h, rng, base=max(16, amp * 0.7 + 10), octaves=6, gain=0.55, aniso=0.9)
    rock_lit = (np.roll(rock, int(-4 * sundir), axis=1) - rock) * 14.0
    rock_lit = np.clip(rock_lit, -1, 1)
    edge_lit = lit[None, :] * (1 - depth) ** 3
    rock_k = min(1.0, amp / (h * 0.08))
    shade = 1 + (edge_lit * 0.6 + rock_lit * 0.42 * rock_k) * light_amt + (tex - 0.5) * texture
    # mist pooling at the base of each ridge
    mist = smoothstep(0.35, 1.0, depth) * haze_amt * 0.55
    img = col[None, None, :] * shade[..., None]
    img = lerp(img, hexrgb(s.haze), mist[..., None])
    paste(canvas, mask, img)
    return prof


def foliage_mask(w, h, rng, cx, cy, rx, ry, n=220, rmin=0.04, rmax=0.16, jitter=1.0):
    """Organic canopy silhouette from many overlapping blobs + edge noise."""
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    for _ in range(n):
        a = rng.random() * 2 * math.pi
        rr = math.sqrt(rng.random())
        x = cx + math.cos(a) * rx * rr * jitter
        y = cy + math.sin(a) * ry * rr * jitter
        r = (rmin + (rmax - rmin) * rng.random()) * min(rx, ry) * 2
        d.ellipse([x - r, y - r * 0.85, x + r, y + r * 0.85], fill=255)
    arr = np.asarray(m, np.float32) / 255
    return arr


def leafy_edges(mask, rng, strength=0.55, base=10):
    h, w = mask.shape
    n = fbm(w, h, rng, base=base, octaves=4)
    blurred = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(base * 0.6)), np.float32) / 255
    return smoothstep(0.5 - strength * 0.25, 0.5 + strength * 0.25, blurred + (n - 0.5) * strength)


def paint_tree_mass(canvas, s, rng, blobs, base_col, rim_col, rim_amt=0.35, edge=12):
    """Painterly foliage: canopy clusters made of thousands of shaded leaf dabs."""
    w, h = s.w, s.h
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    base = hexrgb(base_col)
    rim = hexrgb(rim_col)
    sx, sy = s.sun[0] * w, s.sun[1] * h
    for (cx, cy, rx, ry, n) in blobs:
        cx, cy, rx, ry = cx * w, cy * h, rx * w, ry * h
        nclusters = max(6, n // 6)
        for _ in range(nclusters):
            a = rng.random() * 2 * math.pi
            rr = math.sqrt(rng.random())
            kx = cx + math.cos(a) * rx * rr
            ky = cy + math.sin(a) * ry * rr
            kr = (0.10 + 0.22 * rng.random()) * min(rx, ry) * 1.6
            # direction to the light for this cluster
            vx, vy = sx - kx, sy - ky
            vl = math.hypot(vx, vy) + 1e-6
            vx, vy = vx / vl, vy / vl
            outer = rr  # clusters on the edge of the canopy catch more light
            ndabs = int(70 + kr * 2.2)
            for _ in range(ndabs):
                da = rng.random() * 2 * math.pi
                dr = math.sqrt(rng.random())
                x = kx + math.cos(da) * kr * dr
                y = ky + math.sin(da) * kr * dr * 0.8
                facing = (math.cos(da) * vx + math.sin(da) * vy) * dr  # -1..1
                lit = max(0.0, facing) ** 2.2 * (outer ** 2)
                shade = 0.55 + 0.45 * (0.5 + 0.5 * facing) * (0.75 + 0.25 * rng.random())
                col = base * shade * 1.15
                col = col + (rim - col) * min(1.0, lit * rim_amt * 1.6)
                r = max(1.2, edge * (0.18 + 0.5 * rng.random()))
                c8 = tuple(int(max(0, min(1, v)) * 255) for v in col)
                d.ellipse([x - r, y - r * 0.7, x + r, y + r * 0.7], fill=c8 + (255,))
    arr = np.asarray(layer.filter(ImageFilter.GaussianBlur(0.9)), np.float32) / 255
    m = arr[..., 3]
    paste(canvas, m, arr[..., :3] / np.maximum(m[..., None], 1e-3))
    return m


def draw_temple(canvas, s, x, y, width, lit_col, shadow_col, haze_amt, columns=8):
    """Classical temple facade: stylobate, columns, entablature, pediment."""
    w, h = s.w, s.h
    scale = 4
    W, H = int(width * 1.3 * scale), int(width * 0.9 * scale)
    im = Image.new("L", (W, H), 0)
    sh = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(im)
    ds = ImageDraw.Draw(sh)
    ox = int(width * 0.15 * scale)
    tw = int(width * scale)
    base_y = H - 2
    step = max(2, int(tw * 0.022))
    # stylobate steps
    for i in range(3):
        d.rectangle([ox - step * (3 - i), base_y - step * (i + 1), ox + tw + step * (3 - i), base_y - step * i], fill=255)
    top_of_steps = base_y - step * 3
    col_h = int(tw * 0.42)
    col_w = max(2, int(tw / (columns * 2.25)))
    gap = (tw - col_w * columns) / (columns - 1)
    for i in range(columns):
        cx = int(ox + i * (col_w + gap))
        d.rectangle([cx, top_of_steps - col_h, cx + col_w, top_of_steps], fill=255)
        # capitals
        d.rectangle([cx - col_w * 0.25, top_of_steps - col_h - step * 0.8, cx + col_w * 1.25, top_of_steps - col_h], fill=255)
        # shadow side of each column
        ds.rectangle([cx + col_w * 0.55, top_of_steps - col_h, cx + col_w, top_of_steps], fill=255)
    # inner cella shadow
    ds.rectangle([ox, top_of_steps - col_h, ox + tw, top_of_steps], fill=110)
    ent_top = top_of_steps - col_h - step * 0.8 - step * 2.6
    d.rectangle([ox - step, ent_top, ox + tw + step, top_of_steps - col_h - step * 0.8], fill=255)
    ds.rectangle([ox - step, ent_top + step * 1.7, ox + tw + step, ent_top + step * 2.1], fill=200)
    ped_h = tw * 0.17
    d.polygon([(ox - step * 1.5, ent_top), (ox + tw + step * 1.5, ent_top), (ox + tw / 2, ent_top - ped_h)], fill=255)
    ds.polygon([(ox + tw / 2, ent_top - ped_h * 0.8), (ox + tw * 0.1, ent_top - 1), (ox + tw * 0.9, ent_top - 1)], fill=70)
    im = im.resize((W // scale, H // scale), Image.LANCZOS)
    sh = sh.resize((W // scale, H // scale), Image.LANCZOS)
    m = np.asarray(im, np.float32) / 255
    sm = np.asarray(sh, np.float32) / 255
    hh, ww = m.shape
    x0, y0 = int(x * w - ww / 2), int(y * h - hh)
    x1, y1 = x0 + ww, y0 + hh
    region = canvas[y0:y1, x0:x1]
    lit = lerp(hexrgb(lit_col), hexrgb(s.haze), haze_amt)
    shd = lerp(hexrgb(shadow_col), hexrgb(s.haze), haze_amt)
    col = lerp(lit[None, None, :], shd[None, None, :], sm[..., None])
    region[:] = region * (1 - m[..., None]) + col * m[..., None]


def draw_tholos(canvas, s, x, y, width, lit_col, shadow_col, haze_amt):
    """Small round temple with a dome — seen frontally."""
    w, h = s.w, s.h
    scale = 4
    W, H = int(width * 1.4 * scale), int(width * 1.4 * scale)
    im = Image.new("L", (W, H), 0)
    sh = Image.new("L", (W, H), 0)
    d, ds = ImageDraw.Draw(im), ImageDraw.Draw(sh)
    tw = int(width * scale)
    ox = (W - tw) // 2
    base = H - 2
    step = max(2, int(tw * 0.03))
    for i in range(3):
        d.rectangle([ox - step * (3 - i), base - step * (i + 1), ox + tw + step * (3 - i), base - step * i], fill=255)
    top = base - step * 3
    col_h = int(tw * 0.55)
    n = 7
    cw = max(2, int(tw / (n * 2.4)))
    for i in range(n):
        # cylindrical spacing
        t = (i + 0.5) / n
        cx = ox + tw / 2 + math.sin((t - 0.5) * math.pi) * tw / 2 - cw / 2
        d.rectangle([cx, top - col_h, cx + cw, top], fill=255)
        ds.rectangle([cx + cw * 0.5, top - col_h, cx + cw, top], fill=255)
    ds.rectangle([ox, top - col_h, ox + tw, top], fill=120)
    et = top - col_h - step * 2.5
    d.rectangle([ox - step, et, ox + tw + step, top - col_h], fill=255)
    # drum + dome
    dr = tw * 0.42
    d.rectangle([ox + tw / 2 - dr, et - step * 2, ox + tw / 2 + dr, et], fill=255)
    d.pieslice([ox + tw / 2 - dr, et - step * 2 - dr, ox + tw / 2 + dr, et - step * 2 + dr], 180, 360, fill=255)
    ds.pieslice([ox + tw / 2 - dr * 0.1, et - step * 2 - dr, ox + tw / 2 + dr, et - step * 2 + dr], 270, 360, fill=150)
    d.rectangle([ox + tw / 2 - step * 0.6, et - step * 2 - dr - step * 3, ox + tw / 2 + step * 0.6, et - step * 2 - dr + 2], fill=255)
    im = im.resize((W // scale, H // scale), Image.LANCZOS)
    sh = sh.resize((W // scale, H // scale), Image.LANCZOS)
    m = np.asarray(im, np.float32) / 255
    sm = np.asarray(sh, np.float32) / 255
    hh, ww = m.shape
    x0, y0 = int(x * w - ww / 2), int(y * h - hh)
    region = canvas[y0:y0 + hh, x0:x0 + ww]
    lit = lerp(hexrgb(lit_col), hexrgb(s.haze), haze_amt)
    shd = lerp(hexrgb(shadow_col), hexrgb(s.haze), haze_amt)
    col = lerp(lit[None, None, :], shd[None, None, :], sm[..., None])
    region[:] = region * (1 - m[..., None]) + col * m[..., None]


def draw_cypresses(canvas, s, rng, items, col, haze_amt):
    """items: (x, base_y, height, width) in fractions."""
    w, h = s.w, s.h
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    for (x, by, ht, wd) in items:
        X, B, H, W = x * w, by * h, ht * h, wd * w
        pts = []
        steps = 40
        for i in range(steps + 1):
            t = i / steps
            prof = math.sin(math.pi * min(1, t * 1.05)) ** 0.75 * (1 - t) ** 0.25
            jitter = (rng.random() - 0.5) * W * 0.25
            pts.append((X + W / 2 * prof + jitter, B - H * t))
        for i in range(steps, -1, -1):
            t = i / steps
            prof = math.sin(math.pi * min(1, t * 1.05)) ** 0.75 * (1 - t) ** 0.25
            jitter = (rng.random() - 0.5) * W * 0.25
            pts.append((X - W / 2 * prof + jitter, B - H * t))
        d.polygon(pts, fill=255)
    arr = np.asarray(m.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255
    color = lerp(hexrgb(col), hexrgb(s.haze), haze_amt)
    tex = fbm(w, h, rng, base=6, octaves=3)
    paste(canvas, arr, color[None, None, :] * (0.75 + tex[..., None] * 0.5))


def paint_water(canvas, s, rng, y_top, y_bot, tint="#0c1210"):
    """Reflective lake: mirror what's above y_top, add ripples + darkening."""
    w, h = s.w, s.h
    t0, t1 = int(y_top * h), int(y_bot * h)
    hh = t1 - t0
    src = canvas[max(0, t0 - hh):t0][::-1].copy()
    if src.shape[0] < hh:
        src = np.concatenate([src, np.repeat(src[-1:], hh - src.shape[0], 0)], 0)
    ripple = fbm(w, hh, rng, base=w * 0.02, octaves=4, aniso=14.0)
    shift = ((ripple - 0.5) * 14).astype(int)
    cols = np.clip(np.arange(w)[None, :] + shift, 0, w - 1)
    refl = src[np.arange(hh)[:, None], cols]
    depth = np.linspace(0, 1, hh)[:, None, None]
    refl = lerp(refl * 0.82, hexrgb(tint), 0.22 + depth * 0.5)
    streaks = smoothstep(0.62, 0.95, fbm(w, hh, rng, base=w * 0.03, octaves=3, aniso=22))
    refl = refl + hexrgb(s.sun_col) * streaks[..., None] * 0.05 * (1 - depth)
    canvas[t0:t1] = refl


def finish(canvas, s, rng, vignette=0.55, grain=0.035, fade_bottom=0.0, fade_top=0.0,
           bg="#080909", fade_left=0.0):
    w, h = s.w, s.h
    img = np.clip(canvas, 0, 1)
    # brush-stroke texture: directional noise modulating luminance
    strokes = fbm(w, h, rng, base=18, octaves=4, aniso=3.2)
    strokes2 = fbm(w, h, rng, base=9, octaves=3, aniso=0.5)
    img = img * (0.93 + strokes[..., None] * 0.09 + strokes2[..., None] * 0.04)
    # soften like oil: blur blend
    pil = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
    soft = np.asarray(pil.filter(ImageFilter.GaussianBlur(1.1)), np.float32) / 255
    img = lerp(img, soft, 0.55)
    # canvas weave
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    weave = (np.sin(X * 1.9) * np.sin(Y * 1.9)) * 0.012
    img = img * (1 + weave[..., None])
    # grade: lift shadows to green-charcoal, gently roll off highlights
    lum = img.mean(-1, keepdims=True)
    img = lerp(img, hexrgb("#0f1512"), (1 - smoothstep(0.0, 0.25, lum)) * 0.25)
    img = 1 - np.exp(-img * 1.15)
    img = img / (1 - math.exp(-1.15))
    # vignette
    d = np.sqrt(((X - w * 0.55) / w) ** 2 + ((Y - h * 0.5) / h) ** 2 * 0.8)
    img = img * (1 - smoothstep(0.25, 0.85, d)[..., None] * vignette)
    # grain
    img = img + (rng.random((h, w, 1)).astype(np.float32) - 0.5) * grain
    bgc = hexrgb(bg)
    yn = Y / h
    xn = X / w
    if fade_bottom:
        img = lerp(img, bgc, smoothstep(1 - fade_bottom, 1.0, yn)[..., None])
    if fade_top:
        img = lerp(img, bgc, (1 - smoothstep(0.0, fade_top, yn))[..., None])
    if fade_left:
        img = lerp(img, bgc, (1 - smoothstep(0.0, fade_left, xn))[..., None] * 0.65)
    return np.clip(img, 0, 1)


def save(img: np.ndarray, name: str, widths=(2560, 1600, 960)):
    os.makedirs(OUT, exist_ok=True)
    pil = Image.fromarray((img * 255).astype(np.uint8))
    for wd in widths:
        im = pil if wd >= pil.width else pil.resize((wd, round(pil.height * wd / pil.width)), Image.LANCZOS)
        im.save(os.path.join(OUT, f"{name}-{wd}.webp"), "WEBP", quality=80, method=6)
        im.save(os.path.join(OUT, f"{name}-{wd}.avif"), "AVIF", quality=60)
    pil.resize((48, round(pil.height * 48 / pil.width)), Image.LANCZOS).save(os.path.join(OUT, f"{name}-blur.webp"), "WEBP", quality=50)
    print("wrote", name)


# ----------------------------------------------------------------------------
# Compositions
# ----------------------------------------------------------------------------

def hero(w=2560, h=1360, seed=7):
    rng = np.random.default_rng(seed)
    s = Scene(w, h, seed, horizon=0.60, sun=(0.66, 0.47),
              sky_top="#080b0a", sky_mid="#26302b", haze="#7f8170", sun_col="#f0d29c", warmth=1.25)
    c = paint_sky(s, rng)
    # far mountains (cool, hazy) with lit ridges toward the sun
    paint_ridge(c, s, rng, 0.585, h * 0.19, w * 0.28, "#3d4843", 0.50, light_amt=0.45, texture=0.10)
    paint_ridge(c, s, rng, 0.618, h * 0.12, w * 0.20, "#2c3832", 0.36, light_amt=0.35, texture=0.10)
    # mid hill holding the temple
    prof = ridge_profile(w, rng, w * 0.5, h * 0.05, 0.655 * h, ridged=False, octaves=4)
    tx = int(0.56 * w)
    sl = slice(tx - int(w * 0.05), tx + int(w * 0.05))
    prof[sl] = np.minimum(prof[sl], prof[tx])
    paint_ridge(c, s, rng, 0.655, 0, 0, "#25302a", 0.26, light_amt=0.3, profile=prof, texture=0.08)
    draw_temple(c, s, 0.56, prof[tx] / h + 0.004, w * 0.05, "#e2d6b8", "#4d4a40", 0.22)
    draw_cypresses(c, s, rng, [(0.518, prof[int(0.518 * w)] / h + 0.01, 0.07, 0.008),
                               (0.529, prof[int(0.529 * w)] / h + 0.01, 0.05, 0.007),
                               (0.602, prof[int(0.602 * w)] / h + 0.01, 0.065, 0.008),
                               (0.74, prof[int(0.74 * w)] / h + 0.01, 0.05, 0.007)], "#141c17", 0.2)
    # lake with an irregular far shore
    paint_water(c, s, rng, 0.70, 0.86)
    shore = ridge_profile(w, rng, w * 0.25, h * 0.012, 0.712 * h, ridged=False, octaves=5)
    thick = 2 + noise1d(w, rng, w * 0.05) * h * 0.012
    Yc = np.arange(h, dtype=np.float32)[:, None]
    strip = smoothstep(-1, 1, Yc - shore[None, :]) * (1 - smoothstep(-1, 1, Yc - shore[None, :] - thick[None, :]))
    paste(c, strip, lerp(hexrgb("#1c261f"), hexrgb(s.haze), 0.25))
    # valley mist band
    Y = np.arange(h, dtype=np.float32)[:, None, None] / h
    mist = smoothstep(0.60, 0.69, Y) * (1 - smoothstep(0.69, 0.76, Y))
    mf = fbm(w, h, rng, base=w * 0.12, octaves=5, aniso=4)[..., None]
    c[:] = lerp(c, hexrgb(s.haze) * 0.9, mist * mf * 0.45)
    # near banks
    paint_ridge(c, s, rng, 0.86, h * 0.09, w * 0.35, "#0f1611", 0.05, light_amt=0.35, ridged=False)
    # repoussoir trees: big dark mass on the left (text sits on it), smaller on far right
    trunk = Image.new("L", (w, h), 0)
    td = ImageDraw.Draw(trunk)
    td.polygon([(0.12 * w, h), (0.16 * w, 0.40 * h), (0.178 * w, 0.40 * h), (0.205 * w, h)], fill=255)
    td.line([(0.165 * w, 0.46 * h), (0.07 * w, 0.18 * h)], fill=230, width=int(w * 0.005))
    paste(c, np.asarray(trunk.filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255, hexrgb("#0b0e0c"))
    paint_tree_mass(c, s, rng, [
        (0.06, 0.16, 0.14, 0.24, 300), (0.20, 0.07, 0.15, 0.13, 240), (0.32, 0.12, 0.10, 0.11, 180),
        (0.06, 0.52, 0.10, 0.30, 220), (0.24, 0.30, 0.09, 0.14, 160), (0.37, 0.28, 0.05, 0.08, 90),
        (0.40, 0.05, 0.08, 0.07, 120), (0.15, 0.82, 0.10, 0.12, 140),
    ], "#0d1610", "#8f8a5e", rim_amt=0.55, edge=11)
    paint_tree_mass(c, s, rng, [
        (0.97, 0.30, 0.06, 0.22, 160), (0.99, 0.08, 0.08, 0.14, 160), (0.93, 0.58, 0.05, 0.12, 90),
    ], "#0d1610", "#9a9064", rim_amt=0.6, edge=10)
    # foreground shrubs along the bank
    paint_tree_mass(c, s, rng, [
        (0.36, 0.97, 0.14, 0.06, 140), (0.62, 0.99, 0.18, 0.05, 160), (0.86, 0.95, 0.12, 0.07, 120),
    ], "#0a100c", "#867f5c", rim_amt=0.35, edge=10)
    img = finish(c, s, rng, vignette=0.38, fade_bottom=0.20)
    save(img, "hero-garden")


def footer(w=2560, h=1100, seed=21):
    rng = np.random.default_rng(seed)
    s = Scene(w, h, seed, horizon=0.58, sun=(0.30, 0.55),
              sky_top="#0a0d0c", sky_mid="#222b27", haze="#76776a", sun_col="#d9b98a", warmth=0.9)
    c = paint_sky(s, rng)
    paint_ridge(c, s, rng, 0.575, h * 0.24, w * 0.25, "#465049", 0.6, light_amt=0.35)
    paint_ridge(c, s, rng, 0.605, h * 0.12, w * 0.2, "#323d36", 0.45)
    prof = ridge_profile(w, rng, w * 0.6, h * 0.04, 0.64 * h, ridged=False, octaves=4)
    tx = int(0.70 * w)
    prof[tx - int(w * 0.05): tx + int(w * 0.05)] = np.minimum(prof[tx - int(w * 0.05): tx + int(w * 0.05)], prof[tx])
    paint_ridge(c, s, rng, 0.64, 0, 0, "#25302a", 0.28, profile=prof)
    draw_tholos(c, s, 0.70, prof[tx] / h + 0.004, w * 0.04, "#d3c8ab", "#4a473e", 0.28)
    draw_cypresses(c, s, rng, [(0.665, prof[int(0.665 * w)] / h + 0.01, 0.08, 0.008),
                               (0.735, prof[int(0.735 * w)] / h + 0.01, 0.07, 0.008),
                               (0.75, prof[int(0.75 * w)] / h + 0.01, 0.05, 0.006),
                               (0.42, prof[int(0.42 * w)] / h + 0.01, 0.06, 0.007)], "#17201a", 0.25)
    paint_water(c, s, rng, 0.70, 0.86)
    paint_ridge(c, s, rng, 0.90, h * 0.05, w * 0.4, "#0c120e", 0.05, ridged=False)
    paint_tree_mass(c, s, rng, [
        (0.98, 0.25, 0.12, 0.32, 220), (0.88, 0.10, 0.10, 0.12, 140), (0.95, 0.65, 0.08, 0.25, 140),
    ], "#0b110d", "#8a8462", rim_amt=0.35, edge=14)
    paint_tree_mass(c, s, rng, [
        (0.02, 0.45, 0.08, 0.35, 150), (0.08, 0.80, 0.08, 0.12, 80),
    ], "#0b110d", "#8a8462", rim_amt=0.4, edge=12)
    paint_ridge(c, s, rng, 0.955, h * 0.04, w * 0.3, "#080c09", 0.0, ridged=False)
    img = finish(c, s, rng, vignette=0.4, fade_top=0.30)
    save(img, "footer-garden")


def cta(w=2560, h=900, seed=33):
    """Night garden for the final CTA: low moonlit valley, very dark."""
    rng = np.random.default_rng(seed)
    s = Scene(w, h, seed, horizon=0.62, sun=(0.5, 0.60),
              sky_top="#080a09", sky_mid="#18201c", haze="#56594d", sun_col="#b9a67e", warmth=0.5)
    c = paint_sky(s, rng)
    paint_ridge(c, s, rng, 0.62, h * 0.18, w * 0.3, "#2c3530", 0.55)
    paint_ridge(c, s, rng, 0.68, h * 0.10, w * 0.25, "#1b241e", 0.35)
    paint_water(c, s, rng, 0.74, 0.92, tint="#080b0a")
    paint_tree_mass(c, s, rng, [(0.0, 0.4, 0.14, 0.5, 220), (1.0, 0.4, 0.14, 0.5, 220)], "#070b08", "#5e5a44", rim_amt=0.3)
    img = finish(c, s, rng, vignette=0.6, fade_top=0.25, fade_bottom=0.25)
    save(img, "night-garden")


if __name__ == "__main__":
    which = sys.argv[1:] or ["hero", "footer", "cta"]
    for name in which:
        {"hero": hero, "footer": footer, "cta": cta}[name]()
