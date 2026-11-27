"""Outlines the 'lychee' wordmark (Instrument Serif, OFL) into SVG path data.

    python3 scripts/brand/wordmark.py > lib/brand/wordmark-path.json
"""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "pyshim"))
from fontTools.pens.svgPathPen import SVGPathPen  # noqa: E402
from fontTools.pens.transformPen import TransformPen  # noqa: E402
from fontTools.ttLib import TTFont  # noqa: E402

FONT = os.path.join(os.path.dirname(__file__), "..", "..", "public", "brand", "fonts", "instrument-serif-latin.woff2")
TEXT = sys.argv[1] if len(sys.argv) > 1 else "lychee"
TRACKING = -0.02  # em, matches the CSS wordmark

f = TTFont(FONT)
upem = f["head"].unitsPerEm
cmap = f.getBestCmap()
gs = f.getGlyphSet()
hmtx = f["hmtx"]
asc = f["hhea"].ascent
x = 0.0
pen = SVGPathPen(gs)
for ch in TEXT:
    g = cmap[ord(ch)]
    # flip Y: font units are y-up, SVG is y-down; baseline at y = ascent
    tp = TransformPen(pen, (1, 0, 0, -1, x, asc))
    gs[g].draw(tp)
    x += hmtx[g][0] + TRACKING * upem
width = x - TRACKING * upem
print(json.dumps({"d": pen.getCommands(), "width": round(width, 1), "ascent": asc, "descent": -f["hhea"].descent, "upem": upem, "xHeight": getattr(f["OS/2"], "sxHeight", 0)}))
