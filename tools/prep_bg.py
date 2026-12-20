"""Prepare background layers for the game: crop to 2:1, resize to 2048x1024, key out magenta on mid layers.

Usage: python tools/prep_bg.py <far.jpg> <mid.jpg> [suffix]   ->  assets/resources/textures/bg_far<suffix>.jpg, bg_mid<suffix>.png
  (suffix e.g. _snow; empty for the meadow)
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

def crop21(im):
    w, h = im.size
    nh = w // 2
    return im.crop((0, h - nh, w, h)).resize((2048, 1024), Image.LANCZOS)

far = crop21(Image.open(sys.argv[1]).convert("RGB"))
SUF = sys.argv[3] if len(sys.argv) > 3 else ""
far.save(f"assets/resources/textures/bg_far{SUF}.jpg", quality=86)

mid = crop21(Image.open(sys.argv[2]).convert("RGB"))
a = np.asarray(mid).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
# magenta-ness: high r and b, low g. 0 = foreground, 1 = pure key color
key = np.clip(((np.minimum(r, b) - g) - 90) / 70, 0, 1)
alpha = (1 - key) * 255
# de-spill: pull magenta fringe toward green on semi-transparent edges
spill = np.minimum(r, b) - g
fix = spill > 20
a[..., 0] = np.where(fix, np.minimum(r, g + 20), r)
a[..., 2] = np.where(fix, np.minimum(b, g + 20), b)
# 收缩边缘 2 像素：去掉 AI 图在洋红背景上留下的紫色描边
alpha = np.asarray(Image.fromarray(alpha.astype(np.uint8)).filter(ImageFilter.MinFilter(5))).astype(np.float32)
out = np.dstack([a, alpha]).astype(np.uint8)
Image.fromarray(out, "RGBA").save(f"assets/resources/textures/bg_mid{SUF}.png", optimize=True)
print("ok", far.size)
