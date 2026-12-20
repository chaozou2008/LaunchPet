"""Key out magenta and cut generated sheets into individual sprites (by empty rows / columns).

Usage: python tools/cut_sprites.py
Reads art/gen/{trees_a,pines_a,bushes_a,coin_icon,fg_a}.jpg -> assets/resources/textures/sprites/*.png and textures/bg_fg.png
"""
import pathlib
import numpy as np
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[1]
GEN = ROOT / "art" / "gen"
OUT = ROOT / "assets" / "resources" / "textures" / "sprites"
OUT.mkdir(parents=True, exist_ok=True)


def key(im: Image.Image, erode=5) -> Image.Image:
    """Key out the flat background. The AI's "magenta" drifts (pure magenta to hot pink), so sample the actual
    background color from the image corners and key by color distance to it."""
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    h, w = a.shape[:2]
    c = 24
    corners = np.concatenate([a[:c, :c].reshape(-1, 3), a[:c, -c:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    dist = np.sqrt(((a - bg) ** 2).sum(axis=2))
    alpha = np.clip((dist - 60) / 70, 0, 1) * 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # AI 画在洋红背景上的投影是暗洋红色：色相还偏洋红的像素直接去掉（只去暗的，亮的粉色花保留）
    alpha = np.where((r - g > 50) & (b - g > 30) & (np.maximum(r, b) < 175), 0, alpha)
    # de-spill: pixels that still lean toward the background hue get their red/blue pulled toward green
    spill = np.minimum(r, b) - g
    fix = (spill > 15) & (alpha < 250)
    a[..., 0] = np.where(fix, np.minimum(r, g + 15), r)
    a[..., 2] = np.where(fix, np.minimum(b, g + 15), b)
    alpha = np.asarray(Image.fromarray(alpha.astype(np.uint8)).filter(ImageFilter.MinFilter(erode))).astype(np.float32)
    return Image.fromarray(np.dstack([a, alpha]).astype(np.uint8), "RGBA")


def spans(mask_1d, min_gap=12, min_len=40):
    """Runs of True in a 1D mask, merging gaps shorter than min_gap."""
    runs, start, gap = [], None, 0
    for i, v in enumerate(mask_1d):
        if v:
            if start is None:
                start = i
            gap = 0
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                end = i - gap + 1
                if end - start >= min_len:
                    runs.append((start, end))
                start, gap = None, 0
    if start is not None and len(mask_1d) - start >= min_len:
        runs.append((start, len(mask_1d)))
    return runs


def cut(name, prefix, max_h=512):
    im = key(Image.open(GEN / f"{name}.jpg"))
    alpha = np.asarray(im)[..., 3] > 40
    n = 0
    for (y0, y1) in spans(alpha.any(axis=1)):
        band = alpha[y0:y1]
        for (x0, x1) in spans(band.any(axis=0)):
            sub = alpha[y0:y1, x0:x1]
            ys = np.where(sub.any(axis=1))[0]
            crop = im.crop((x0, y0 + ys[0], x1, y0 + ys[-1] + 1))
            if crop.height > max_h:
                crop = crop.resize((round(crop.width * max_h / crop.height), max_h), Image.LANCZOS)
            pad = Image.new("RGBA", (crop.width + 8, crop.height + 4), (0, 0, 0, 0))
            pad.paste(crop, (4, 4))
            pad.save(OUT / f"{prefix}_{n}.png", optimize=True)
            print(f"{prefix}_{n}", pad.size)
            n += 1


cut("trees_a", "tree")
cut("pines_a", "pine")
cut("bushes_a", "bush", 256)
cut("coin_icon", "coin", 256)
cut("snowpines_a", "snowpine")
cut("snowbits_a", "snowbit", 256)
cut("palms_a", "palm")
cut("beachbits_a", "beachbit", 256)

# foreground layer: same 2:1 treatment as the other backdrop layers
fg = Image.open(GEN / "fg_a.jpg").convert("RGB")
w, h = fg.size
fg = fg.crop((0, h - w // 2, w, h)).resize((2048, 1024), Image.LANCZOS)
key(fg, 3).save(ROOT / "assets" / "resources" / "textures" / "bg_fg.png", optimize=True)
print("bg_fg ok")
fg = Image.open(GEN / "fg_snow.jpg").convert("RGB")
fg = fg.crop((0, h - w // 2, w, h)).resize((2048, 1024), Image.LANCZOS)
key(fg, 3).save(ROOT / "assets" / "resources" / "textures" / "bg_fg_snow.png", optimize=True)
print("bg_fg_snow ok")
fg = Image.open(GEN / "fg_beach.jpg").convert("RGB")
fg = fg.crop((0, h - w // 2, w, h)).resize((2048, 1024), Image.LANCZOS)
key(fg, 3).save(ROOT / "assets" / "resources" / "textures" / "bg_fg_beach.png", optimize=True)
print("bg_fg_beach ok")
