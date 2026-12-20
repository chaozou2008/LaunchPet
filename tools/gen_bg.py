"""Generate parallax background layers with Volcengine Seedream.

Usage: python -I tools/gen_bg.py <name> [<name> ...]   (names: far_a far_b mid_a mid_b, or 'all')
Output: art/gen/bg_<name>.jpg (+ .prompt.json). Key is read from huoshanNewKey.txt and never printed.
"""
import base64, json, sys, pathlib, urllib.request, urllib.error, concurrent.futures

ROOT = pathlib.Path(__file__).resolve().parents[1]
KEY = (ROOT / "huoshanNewKey.txt").read_text().strip()
URL = "https://ark.cn-beijing.volces.com/api/v3/images/generations"
MODEL = "doubao-seedream-5-5-261028"
OUT = ROOT / "art" / "gen"
OUT.mkdir(parents=True, exist_ok=True)

STYLE = ("stylized painted background for a cute casual 3D mobile game, soft cel-shaded look, bright saturated pastel colors, "
         "clean simple shapes, soft atmospheric perspective, no characters, no text, no UI, no logo, wide panorama")

PROMPTS = {
    "far_a": "bright blue sky with big soft fluffy white clouds, a distant range of soft blue-lavender mountains with gentle haze, "
             "far rolling light green hills along the very bottom edge, horizon in the lower third, calm sunny day",
    "far_b": "warm sunny sky gradient from light cyan to pale blue with a few puffy cumulus clouds, distant pastel teal mountains "
             "with snowy tips fading into haze, gentle meadow hills along the bottom, horizon in the lower third",
    "mid_a": "side view of rolling bright green grassy hills with round fluffy cartoon trees and small bushes and a few flowers, "
             "the hills fill the lower half of the image and touch the bottom edge, upper half is a perfectly flat solid pure magenta "
             "#FF00FF background with no gradient, crisp silhouette edges against the magenta",
    "grass_a": "seamless tileable texture of stylized cartoon grass ground seen from directly above, soft hand-painted look, "
               "bright fresh green with subtle lighter and darker patches, tiny grass tufts, a few very small white and yellow flowers, "
               "even lighting, no shadows, no perspective, flat texture fills the whole image",
    "far_snow": "pale icy blue sky with soft white clouds, a distant range of tall snowy mountains with sharp white peaks and soft "
                "lavender shadows fading into haze, gentle snowy hills along the bottom edge, horizon in the lower third, crisp winter day",
    "mid_snow": "side view of rolling snowy hills covered in soft white snow with clusters of snow-covered cartoon pine trees and a few "
                "icy rocks, the hills fill the lower half of the image and touch the bottom edge, upper half is a perfectly flat solid "
                "pure magenta #FF00FF background with no gradient, crisp silhouette edges against the magenta",
    "snow_ground": "seamless tileable texture of stylized cartoon snow ground seen from directly above, soft hand-painted look, "
                   "white and very pale blue snow with gentle soft bumps, a few small icy sparkles and tiny blue ice patches, "
                   "even lighting, no shadows, no perspective, flat texture fills the whole image",
    "far_beach": "bright tropical sky with soft white puffy clouds, a calm turquoise ocean stretching to the horizon with gentle "
                 "sparkles, a few distant small green islands with palm trees fading into haze, light sandy dunes along the very bottom "
                 "edge, horizon in the lower third, sunny summer day",
    "mid_beach": "side view of soft golden sand dunes with clusters of cute cartoon palm trees, tropical bushes and a few beach rocks, "
                 "the dunes fill the lower half of the image and touch the bottom edge, upper half is a perfectly flat solid "
                 "pure magenta #FF00FF background with no gradient, crisp silhouette edges against the magenta",
    "sand_ground": "seamless tileable texture of stylized cartoon beach sand seen from directly above, soft hand-painted look, "
                   "warm light golden sand with subtle soft ripples, a few tiny pink and white seashells and small pebbles, "
                   "even lighting, no shadows, no perspective, flat texture fills the whole image",
    "mid_b": "side view of gentle green meadow hills with clusters of low-poly style pine trees and round trees, some rocks, "
             "the hills fill the lower half of the image and touch the bottom edge, upper half is a perfectly flat solid pure magenta "
             "#FF00FF background with no gradient, crisp silhouette edges against the magenta",
}

def gen(name):
    prompt = PROMPTS[name] + ". " + STYLE
    body = json.dumps({"model": MODEL, "prompt": prompt, "size": "2560x1440",
                       "response_format": "b64_json", "watermark": False}).encode()
    req = urllib.request.Request(URL, body, {"Content-Type": "application/json", "Authorization": f"Bearer {KEY}"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        return name, f"HTTP {e.code}: {e.read().decode()[:200]}"
    p = OUT / f"bg_{name}.jpg"
    p.write_bytes(base64.b64decode(data["data"][0]["b64_json"]))
    (OUT / f"bg_{name}.prompt.json").write_text(json.dumps({"model": MODEL, "prompt": prompt}, ensure_ascii=False, indent=2), encoding="utf-8")
    return name, f"ok -> {p}"

names = list(PROMPTS) if sys.argv[1:] in ([], ["all"]) else sys.argv[1:]
with concurrent.futures.ThreadPoolExecutor(4) as ex:
    for n, msg in ex.map(gen, names):
        print(n, msg, flush=True)
