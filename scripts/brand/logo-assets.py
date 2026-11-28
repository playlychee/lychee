"""Builds every raster logo asset from the master logo artwork.

    python3 scripts/brand/logo-assets.py [path/to/master.png|webp]

Master: public/brand/source/lychee-logo.png (transparent, square).
Outputs
  public/brand/lychee-seal.{png,webp}     full logo: lychee, gold ring, stars (large uses)
  public/brand/lychee-mark.{png,webp}     lychee + leaf only, square, transparent (small uses)
  public/brand/png/lychee-mark-{N}.png    16 … 512, transparent
  public/brand/png/lychee-mark-dark-{N}.png   on #080909 (app icons)
  public/brand/png/lychee-seal-dark-{N}.png   full logo on #080909
  app/icon.png, app/apple-icon.png, app/favicon.ico   Next.js icon conventions
"""
import os
import shutil
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC_DIR = os.path.join(ROOT, "public", "brand", "source")
MASTER = os.path.join(SRC_DIR, "lychee-logo.png")
OUT = os.path.join(ROOT, "public", "brand")
PNG = os.path.join(OUT, "png")
INK = (8, 9, 9, 255)

os.makedirs(SRC_DIR, exist_ok=True)
os.makedirs(PNG, exist_ok=True)
if len(sys.argv) > 1:
    Image.open(sys.argv[1]).convert("RGBA").save(MASTER)

src = Image.open(MASTER).convert("RGBA")
a = np.asarray(src)
alpha = a[..., 3]


def bbox(mask):
    ys, xs = np.where(mask)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def square(img, pad_ratio=0.06):
    w, h = img.size
    side = int(max(w, h) * (1 + 2 * pad_ratio))
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(img, ((side - w) // 2, (side - h) // 2), img)
    return canvas


# Seal: everything that is visible.
seal = square(src.crop(bbox(alpha > 8)), 0.03)

# Mark: only what sits well inside the gold ring (the lychee and its leaf).
H, W = alpha.shape
x0, y0, x1, y1 = bbox(alpha > 8)
cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
ring_r = min(x1 - x0, y1 - y0) / 2
yy, xx = np.mgrid[0:H, 0:W]
inside = np.hypot(xx - cx, yy - cy) < ring_r * 0.86
mark_alpha = np.where(inside, alpha, 0).astype(np.uint8)
mark_rgba = a.copy()
mark_rgba[..., 3] = mark_alpha
mark_img = Image.fromarray(mark_rgba)
mark = square(mark_img.crop(bbox(mark_alpha > 8)), 0.04)


def save(img, path, size):
    out = img.resize((size, size), Image.LANCZOS)
    out.save(path)
    return out


def on_ink(img, size, inner=0.84):
    bg = Image.new("RGBA", (size, size), INK)
    s = int(size * inner)
    fg = img.resize((s, s), Image.LANCZOS)
    bg.paste(fg, ((size - s) // 2, (size - s) // 2), fg)
    return bg


save(seal, os.path.join(OUT, "lychee-seal.png"), 1024).save(os.path.join(OUT, "lychee-seal.webp"), "WEBP", quality=90, method=6)
save(mark, os.path.join(OUT, "lychee-mark.png"), 512).save(os.path.join(OUT, "lychee-mark.webp"), "WEBP", quality=90, method=6)
for n in (16, 32, 48, 64, 128, 180, 192, 256, 512):
    save(mark, os.path.join(PNG, f"lychee-mark-{n}.png"), n)
    on_ink(mark, n).save(os.path.join(PNG, f"lychee-mark-dark-{n}.png"))
for n in (180, 400, 512):
    on_ink(seal, n, 0.92).save(os.path.join(PNG, f"lychee-seal-dark-{n}.png"))

# Next.js App Router icon conventions
app = os.path.join(ROOT, "app")
mark.resize((256, 256), Image.LANCZOS).quantize(colors=256, method=Image.Quantize.FASTOCTREE).convert("RGBA").save(os.path.join(app, "icon.png"), optimize=True)
on_ink(mark, 180).save(os.path.join(app, "apple-icon.png"))
icons = [mark.resize((s, s), Image.LANCZOS) for s in (48, 32, 16)]
icons[0].save(os.path.join(app, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)], append_images=icons[1:])
old_svg = os.path.join(app, "icon.svg")
if os.path.exists(old_svg):
    os.remove(old_svg)

print("seal", seal.size, "mark", mark.size, "→ public/brand, public/brand/png, app/icon.png, app/apple-icon.png, app/favicon.ico")
