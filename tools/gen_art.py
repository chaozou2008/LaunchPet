"""Generate painted sprites / layers with Volcengine Seedream (same painted style as the backgrounds).

Usage: python -I tools/gen_art.py <name> [<name> ...] | all
Output: art/gen/<name>.jpg + .prompt.json. Key read from huoshanNewKey.txt, never printed.
Isolated sprites are generated on flat magenta for keying (tools/cut_sprites.py).
"""
import base64, json, sys, pathlib, urllib.request, urllib.error, concurrent.futures

ROOT = pathlib.Path(__file__).resolve().parents[1]
KEY = (ROOT / "huoshanNewKey.txt").read_text().strip()
URL = "https://ark.cn-beijing.volces.com/api/v3/images/generations"
MODEL = "doubao-seedream-5-5-261028"
OUT = ROOT / "art" / "gen"
OUT.mkdir(parents=True, exist_ok=True)

PAINT = ("stylized painted art for a cute casual 3D mobile game, soft rounded shapes, soft cel-shaded volume, "
         "bright saturated fresh colors, clean edges, no text, no characters, no logo")
MAGENTA = ("isolated on a perfectly flat solid pure magenta #FF00FF background with no gradient, no shadow on the background, "
           "crisp clean silhouette edges")

ITEMS = {
    "fg_a": ("foreground layer seen from ground level: soft out-of-focus blurred tall grass blades, round leafy bushes and a few "
             "white and yellow wildflowers along the bottom edge, filling only the bottom third of the image with an uneven top "
             "silhouette, the upper two thirds is " + MAGENTA, PAINT + ", shallow depth of field, blurry"),
    "trees_a": ("four separate cute round fluffy cartoon trees standing in a row with wide empty gaps between them, each tree "
                "fully visible from the trunk base to the top, side view, slightly different sizes and shades of green, " + MAGENTA, PAINT),
    "pines_a": ("four separate cute cartoon pine trees with soft rounded layered foliage standing in a row with wide empty gaps, "
                "each fully visible from trunk base to tip, side view, " + MAGENTA, PAINT),
    "bushes_a": ("six separate small cute round cartoon bushes and flower clumps with pink white and yellow flowers, arranged in "
                 "two rows with wide empty gaps between every item, side view, " + MAGENTA, PAINT),
    "fg_snow": ("foreground layer seen from ground level: soft out-of-focus blurred snow drifts, frosty white grass tufts and small "
                "snowy bushes along the bottom edge, filling only the bottom third of the image with an uneven top silhouette, "
                "the upper two thirds is " + MAGENTA, PAINT + ", shallow depth of field, blurry, winter"),
    "snowpines_a": ("four separate cute cartoon pine trees heavily covered with soft white snow on their layered branches, standing in a "
                    "row with wide empty gaps, each fully visible from trunk base to tip, side view, " + MAGENTA, PAINT + ", winter"),
    "snowbits_a": ("six separate small winter items arranged in two rows with wide empty gaps: snow-covered round bushes, a small icy "
                   "blue rock with snow cap, a little snow mound with a few frosty grass blades, side view, " + MAGENTA, PAINT + ", winter"),
    "fg_beach": ("foreground layer seen from ground level: soft out-of-focus blurred tall beach grass blades, sand mounds, "
                 "a few big seashells and green tropical leaves along the bottom edge, filling only the bottom third of the image with an "
                 "uneven top silhouette, the upper two thirds is " + MAGENTA, PAINT + ", shallow depth of field, blurry, summer beach"),
    "palms_a": ("four separate cute cartoon palm trees with curved trunks and lush rounded green fronds, some with coconuts, standing in "
                "a row with wide empty gaps, each fully visible from trunk base to the top, side view, " + MAGENTA, PAINT + ", tropical"),
    "beachbits_a": ("six separate small beach items arranged in two rows with wide empty gaps: a small sandcastle, a tuft of green beach "
                    "grass on a sand mound, a big pink seashell, an orange starfish on a little rock, a small tropical bush, a beach "
                    "rock with seaweed, side view, " + MAGENTA, PAINT + ", summer beach"),
    "coin_icon": ("one single shiny thick gold coin with a raised star emblem, game UI icon, front view, centered, " + MAGENTA,
                  "glossy casual mobile game icon, bold readable shape"),
}

def gen(name):
    prompt, style = ITEMS[name]
    full = prompt + ". " + style
    body = json.dumps({"model": MODEL, "prompt": full, "size": "2560x1440",
                       "response_format": "b64_json", "watermark": False}).encode()
    req = urllib.request.Request(URL, body, {"Content-Type": "application/json", "Authorization": f"Bearer {KEY}"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        return name, f"HTTP {e.code}: {e.read().decode()[:200]}"
    p = OUT / f"{name}.jpg"
    p.write_bytes(base64.b64decode(data["data"][0]["b64_json"]))
    (OUT / f"{name}.prompt.json").write_text(json.dumps({"model": MODEL, "prompt": full}, ensure_ascii=False, indent=2), encoding="utf-8")
    return name, f"ok -> {p}"

names = list(ITEMS) if sys.argv[1:] in ([], ["all"]) else sys.argv[1:]
with concurrent.futures.ThreadPoolExecutor(5) as ex:
    for n, msg in ex.map(gen, names):
        print(n, msg, flush=True)
