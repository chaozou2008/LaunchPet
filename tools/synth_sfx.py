"""Synthesize all sound effects + a looping BGM procedurally (no third-party audio, no copyright issues).

Usage: python tools/synth_sfx.py
Writes art/audio/*.wav (raw, not in git) and assets/resources/audio/*.mp3 (via ffmpeg, mono).
"""
import math, pathlib, subprocess, wave
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[1]
RAW = ROOT / "art" / "audio"
OUT = ROOT / "assets" / "resources" / "audio"
RAW.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)
SR = 32000
rng = np.random.default_rng(7)


def t_(dur):
    return np.arange(int(SR * dur)) / SR


def env(n, a=0.005, d=None, curve=4.0):
    """attack then exponential-ish decay over the whole length"""
    t = np.arange(n) / SR
    att = np.clip(t / max(a, 1e-4), 0, 1)
    dur = n / SR if d is None else d
    dec = np.exp(-curve * t / dur)
    return att * dec


def osc(freq, dur, kind="sine"):
    """freq can be a float or an array (sweep); phase-accumulated"""
    n = int(SR * dur)
    f = np.broadcast_to(np.asarray(freq, dtype=np.float64), (n,)) if np.ndim(freq) else np.full(n, freq)
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "sine":
        return np.sin(ph)
    if kind == "tri":
        return 2 / np.pi * np.arcsin(np.sin(ph))
    if kind == "square":
        return np.tanh(np.sin(ph) * 3) * 0.7
    if kind == "saw":
        return 2 * ((ph / (2 * np.pi)) % 1) - 1
    raise ValueError(kind)


def lowpass(x, cutoff):
    """one-pole low-pass (vectorized enough for short sfx)"""
    a = math.exp(-2 * math.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def noise(dur):
    return rng.uniform(-1, 1, int(SR * dur))


def write(name, x, gain=0.8):
    x = np.asarray(x, dtype=np.float64)
    peak = np.max(np.abs(x)) or 1
    x = x / peak * gain
    fade = min(len(x), int(SR * 0.01))
    x[-fade:] *= np.linspace(1, 0, fade)
    pcm = (x * 32767).astype(np.int16)
    wav = RAW / f"{name}.wav"
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    mp3 = OUT / f"{name}.mp3"
    br = "96k" if name == "bgm" else "64k"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-b:a", br, str(mp3)], check=True)
    print(f"{name}: {len(x) / SR:.2f}s -> {mp3.stat().st_size // 1024}KB")


def note(midi):
    return 440 * 2 ** ((midi - 69) / 12)


# ---------- sound effects ----------

def stretch():   # rubber band creak while charging
    d = 0.45
    t = t_(d)
    f = 180 + 260 * (t / d) ** 1.5 + 12 * np.sin(2 * np.pi * 28 * t)
    return osc(f, d, "saw") * 0.4 * np.clip(t / 0.05, 0, 1) * (1 - 0.3 * t / d) + osc(f * 2, d, "sine") * 0.2


def launch():    # twang + whoosh
    d = 0.5
    t = t_(d)
    tw = osc(320 * np.exp(-t * 3), d, "tri") * env(len(t), 0.002, 0.25)
    wh = lowpass(noise(d), 1800) * np.sin(np.pi * np.clip(t / 0.45, 0, 1)) * 0.9
    return tw * 0.8 + wh


def boing(base=260, d=0.38):
    t = t_(d)
    f = base * (1 + 0.9 * np.exp(-t * 18)) * (1 + 0.08 * np.sin(2 * np.pi * 14 * t))
    return osc(f, d, "sine") * env(len(t), 0.002, d, 3.5) + osc(f * 2.01, d, "sine") * env(len(t), 0.002, d * 0.5, 4) * 0.3


def coin():
    a = osc(note(83), 0.07, "square") * env(int(SR * 0.07), 0.002, 0.07, 2)
    b = osc(note(88), 0.22, "square") * env(int(SR * 0.22), 0.002, 0.22, 4)
    return np.concatenate([a, b]) * 0.6


def ring():      # rising sparkle arpeggio
    parts = []
    for i, m in enumerate([72, 76, 79, 84, 88]):
        d = 0.09 if i < 4 else 0.3
        parts.append(osc(note(m), d, "tri") * env(int(SR * d), 0.002, d, 3) + osc(note(m + 12), d, "sine") * 0.25 * env(int(SR * d), 0.002, d, 5))
    return np.concatenate(parts)


def thud():
    d = 0.3
    t = t_(d)
    body = osc(110 * np.exp(-t * 6) + 40, d, "sine") * env(len(t), 0.001, d, 5)
    crack = lowpass(noise(d), 900) * env(len(t), 0.001, 0.08, 4) * 0.6
    return body + crack


def land():
    d = 0.18
    t = t_(d)
    return osc(150 * np.exp(-t * 8) + 50, d, "sine") * env(len(t), 0.001, d, 6) + lowpass(noise(d), 1200) * env(len(t), 0.001, 0.05, 4) * 0.4


def rocket():    # loopable roar (1 s)
    d = 1.0
    x = lowpass(noise(d), 700) + lowpass(noise(d), 2500) * 0.3
    t = t_(d)
    x *= 0.85 + 0.15 * np.sin(2 * np.pi * 9 * t)
    n = int(SR * 0.05)   # crossfade the loop seam
    x[:n] = x[:n] * np.linspace(0, 1, n) + x[-n:] * np.linspace(1, 0, n)
    return x[:-n]


def click():
    d = 0.06
    return osc(1300, d, "sine") * env(int(SR * d), 0.001, d, 8) + osc(2600, d, "sine") * env(int(SR * d), 0.001, d * 0.4, 8) * 0.3


def buy():
    parts = [osc(note(m), d, "square") * env(int(SR * d), 0.002, d, 3) for m, d in [(72, 0.08), (76, 0.08), (79, 0.08), (84, 0.35)]]
    return np.concatenate(parts) * 0.7


def record():    # short fanfare
    seq = [(67, 0.12), (72, 0.12), (76, 0.12), (79, 0.24), (76, 0.1), (79, 0.5)]
    parts = []
    for m, d in seq:
        n = int(SR * d)
        parts.append((osc(note(m), d, "square") * 0.6 + osc(note(m - 12), d, "tri") * 0.5) * env(n, 0.004, d * 1.4, 2.5))
    return np.concatenate(parts)


# ---------- BGM: cheerful 16-bar loop, 124 bpm, C major pentatonic ----------

def bgm():
    bpm = 124
    beat = 60 / bpm
    bars = 16
    total = int(SR * beat * 4 * bars)
    out = np.zeros(total)
    chords = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]]   # C Am F G
    melody = [  # (beat offset within 4 bars, midi, beats)
        (0, 72, 1), (1, 74, 0.5), (1.5, 76, 0.5), (2, 79, 1), (3, 76, 1),
        (4, 74, 1), (5, 72, 0.5), (5.5, 69, 0.5), (6, 72, 2),
        (8, 77, 1), (9, 76, 0.5), (9.5, 74, 0.5), (10, 72, 1), (11, 74, 1),
        (12, 76, 1), (13, 74, 1), (14, 79, 2),
    ]

    def put(start_s, sig):
        i = int(start_s * SR)
        j = min(total, i + len(sig))
        out[i:j] += sig[: j - i]

    for bar in range(bars):
        ch = chords[bar % 4]
        t0 = bar * 4 * beat
        # bass: root on 1 and 3, fifth on 2 and 4
        for b in range(4):
            m = ch[0] - 12 if b % 2 == 0 else ch[2] - 12
            d = beat * 0.9
            put(t0 + b * beat, osc(note(m), d, "tri") * env(int(SR * d), 0.005, d, 3) * 0.55)
        # off-beat chord stabs
        for b in range(4):
            d = beat * 0.35
            sig = sum(osc(note(m + 12), d, "square") for m in ch) / 3
            put(t0 + (b + 0.5) * beat, sig * env(int(SR * d), 0.003, d, 4) * 0.16)
        # hi-hat ticks
        for k in range(8):
            d = 0.04
            put(t0 + k * beat / 2, noise(d) * env(int(SR * d), 0.001, d, 9) * (0.08 if k % 2 else 0.05))
    # melody over bars 4..15 (first 4 bars are intro)
    for rep in range(1, 4):
        base = rep * 4 * 4 * beat
        for off, m, dur in melody:
            d = dur * beat * 0.95
            sig = osc(note(m), d, "tri") * 0.7 + osc(note(m) * 2, d, "sine") * 0.12
            put(base + off * beat, sig * env(int(SR * d), 0.01, d * 1.6, 2.2) * 0.42)
    return out


if __name__ == "__main__":
    write("stretch", stretch(), 0.5)
    write("launch", launch())
    write("bounce", boing(240, 0.32), 0.7)
    write("trampoline", boing(180, 0.55), 0.8)
    write("coin", coin(), 0.55)
    write("ring", ring(), 0.6)
    write("thud", thud(), 0.85)
    write("land", land(), 0.6)
    write("rocket", rocket(), 0.5)
    write("click", click(), 0.5)
    write("buy", buy(), 0.6)
    write("record", record(), 0.7)
    write("bgm", bgm(), 0.55)
