"""Generate 5 cover / thumbnail key-art variants for Poki (Seedream), then export 1280x720 and 512x512 crops.

Usage: python -I tools/gen_cover.py
Output: art/cover/cover_<n>_raw.jpg (2560x1440), cover_<n>_16x9.png (1280x720), cover_<n>_square.png (512x512)
"""
import base64, json, pathlib, urllib.request, urllib.error, concurrent.futures, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
KEY = (ROOT / "huoshanNewKey.txt").read_text().strip()
URL = "https://ark.cn-beijing.volces.com/api/v3/images/generations"
MODEL = "doubao-seedream-5-5-261028"
OUT = ROOT / "art" / "cover"
OUT.mkdir(parents=True, exist_ok=True)

STYLE = ("cute stylized 3D cartoon game key art, soft rounded shapes, bright saturated pastel colors, soft lighting, "
         "high appeal, clean composition, no text, no letters, no logo, no watermark, original characters")
HERO = "a round chubby orange hamster with big shiny eyes and an open happy mouth"
VARIANTS = [
    f"{HERO} flying through a bright blue sky toward the camera with a long rainbow trail, a big wooden slingshot on a green "
    "meadow hill below, gold star coins bursting around, empty sky area at the top for a title",
    f"{HERO} launched from a chunky wooden slingshot with a red rubber band, mid-air with arms spread, speed lines, a white "
    "kitten ball, a penguin ball and a pink piglet ball cheering on the grass below, gold coins arc, empty space at the top",
    f"close-up of {HERO} wearing a small red rocket backpack blasting through fluffy clouds with orange flames and a rainbow "
    "trail, gold coins flying, snowy mountains far below, dynamic diagonal composition, empty space at the top",
    f"{HERO} bouncing high off a giant red mushroom with white spots on a sunny meadow, a blue trampoline and a glowing golden "
    "ring nearby, gold coins in an arc, round trees and rolling hills, empty space at the top for a title",
    f"{HERO} gliding under a red and yellow striped parachute canopy over snowy peaks and a green valley, a cute penguin ball "
    "sliding on ice below, gold coins sparkling, bright sunny day, empty space at the top for a title",
]


def gen(i):
    prompt = VARIANTS[i] + ". " + STYLE
    body = json.dumps({"model": MODEL, "prompt": prompt, "size": "2560x1440", "response_format": "b64_json",
                       "watermark": False}).encode()
    req = urllib.request.Request(URL, body, {"Content-Type": "application/json", "Authorization": f"Bearer {KEY}"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        return i, f"HTTP {e.code}: {e.read().decode()[:200]}"
    raw = OUT / f"cover_{i + 1}_raw.jpg"
    raw.write_bytes(base64.b64decode(data["data"][0]["b64_json"]))
    (OUT / f"cover_{i + 1}.prompt.json").write_text(json.dumps({"model": MODEL, "prompt": prompt}, ensure_ascii=False, indent=2), encoding="utf-8")
    return i, f"ok -> {raw}"


with concurrent.futures.ThreadPoolExecutor(5) as ex:
    for i, msg in ex.map(gen, range(len(VARIANTS))):
        print(i + 1, msg, flush=True)
