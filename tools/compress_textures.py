"""Shrink game textures in place for the web build (Poki: first download < 8 MB).

- Transparent PNG layers / sprites / icons -> 256-colour palette PNG with alpha (Floyd-Steinberg dither).
  Typically 4-5x smaller; the painted look survives the dithering well.
Run after (re)generating art with gen_bg / prep_bg / cut_sprites / render_icons:
  python tools/compress_textures.py
Already-paletted files are skipped, so running twice is harmless.
"""
import glob, os, pathlib
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[1]
TEX = ROOT / "assets" / "resources" / "textures"
files = [p for p in glob.glob(str(TEX / "**" / "*.png"), recursive=True)
         if os.path.basename(p) not in ("blob.png", "dot.png")]   # tiny soft gradients: keep full precision

before = after = 0
for p in files:
    im = Image.open(p)
    size0 = os.path.getsize(p)
    if im.mode == "P":
        before += size0; after += size0
        continue
    q = im.convert("RGBA").quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
    q.save(p, optimize=True)
    size1 = os.path.getsize(p)
    before += size0; after += size1
    print(f"{os.path.relpath(p, TEX)}: {size0 // 1024} KB -> {size1 // 1024} KB")
print(f"total: {before / 1048576:.2f} MB -> {after / 1048576:.2f} MB")
