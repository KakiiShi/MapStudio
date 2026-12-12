"""Map Studio promo 閳?procedural soundtrack.
100 BPM, 16 bars = 38.4 s. Scenes cut on bars 3, 5, 8, 10, 12, 14.
"""
import os
import wave
import numpy as np

SR = 48000
BPM = 100.0
BEAT = 60.0 / BPM          # 0.6 s
BAR = BEAT * 4             # 2.4 s
DUR = 38.4
N = int(SR * DUR)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "out")

rng = np.random.default_rng(2026)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def env_ad(n, attack, decay, curve=2.0):
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-t * decay)


def place(buf, sig, t0, gain=1.0, pan=0.0):
    i = int(round(t0 * SR))
    if i >= N:
        return
    if i < 0:
        sig = sig[-i:]
        i = 0
    j = min(len(sig), N - i)
    if j <= 0:
        return
    l = gain * np.sqrt((1 - pan) / 2)
    r = gain * np.sqrt((1 + pan) / 2)
    buf[0, i:i + j] += sig[:j] * l * 1.414
    buf[1, i:i + j] += sig[:j] * r * 1.414


# ---------------------------------------------------------------- instruments
def piano(f, dur=2.6, vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = (
        np.sin(2 * np.pi * f * t) * 0.62
        + np.sin(2 * np.pi * 2.002 * f * t) * 0.24 * np.exp(-t * 1.4)
        + np.sin(2 * np.pi * 3.01 * f * t) * 0.10 * np.exp(-t * 2.6)
        + np.sin(2 * np.pi * 4.02 * f * t) * 0.05 * np.exp(-t * 3.4)
    )
    y *= np.exp(-t * 1.55) * np.clip(t / 0.004, 0, 1)
    return y * vel


def pad_note(f, dur, vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    vib = 1 + 0.0018 * np.sin(2 * np.pi * 0.23 * t + rng.random() * 6)
    y = np.zeros(n)
    for det in (-0.0016, 0.0, 0.0017):
        ff = f * (1 + det)
        y += np.sin(2 * np.pi * ff * t * vib) * 0.42
        y += np.sin(2 * np.pi * ff * 2 * t) * 0.07
        y += np.sin(2 * np.pi * ff * 0.5 * t) * 0.10
    # slow lowpass (one pole), state carried across the whole note
    a = np.exp(-2 * np.pi * 1150 / SR)
    y = np.convolve(y, (1 - a) * np.ones(1), mode="same") if False else y
    lp = np.empty_like(y)
    acc = 0.0
    for i in range(0, n, 256):  # block-wise recursive filter for speed
        seg = y[i:i + 256]
        out = np.empty_like(seg)
        for k in range(len(seg)):
            acc = a * acc + (1 - a) * seg[k]
            out[k] = acc
        lp[i:i + len(seg)] = out
    atk = 1.1
    rel = 1.8
    e = np.clip(t / atk, 0, 1) ** 1.4
    e *= np.clip((dur - t) / rel, 0, 1) ** 1.2
    return lp * e * vel * 0.30


def kick(vel=1.0):
    n = int(0.55 * SR)
    t = np.arange(n) / SR
    f = 118 * np.exp(-t * 26) + 46
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) * np.exp(-t * 7.5)
    y += rng.normal(0, 1, n) * np.exp(-t * 220) * 0.25
    return np.tanh(y * 1.3) * vel * 0.85


def shaker(vel=1.0):
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    y = rng.normal(0, 1, n)
    y = np.diff(np.concatenate(([0], y)))  # crude highpass
    return y * np.exp(-t * 42) * vel * 0.52


def rim(vel=1.0):
    n = int(0.18 * SR)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * 1180 * t) * np.exp(-t * 55) * 0.4
    y += rng.normal(0, 1, n) * np.exp(-t * 90) * 0.30
    return y * vel * 0.85


def bass_note(f, dur=0.9, vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * f * t) * 0.85 + np.sin(2 * np.pi * f * 2 * t) * 0.16
    e = np.clip(t / 0.02, 0, 1) * np.exp(-t * 1.6)
    return np.tanh(y * e * 1.15) * vel * 0.55


def whoosh(dur=0.75, up=True):
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.normal(0, 1, n)
    # time-varying one-pole lowpass
    cut = np.linspace(300, 5200, n) if up else np.linspace(5200, 300, n)
    a = np.exp(-2 * np.pi * cut / SR)
    out = np.empty(n)
    acc = 0.0
    for i in range(n):
        acc = a[i] * acc + (1 - a[i]) * noise[i]
        out[i] = acc
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.7
    return out * e * 0.55


def click(gain=1.0):
    n = int(0.05 * SR)
    t = np.arange(n) / SR
    y = rng.normal(0, 1, n) * np.exp(-t * 260) * 0.5
    y += np.sin(2 * np.pi * 1650 * t) * np.exp(-t * 130) * 0.35
    return y * gain


def tick(gain=1.0):
    n = int(0.035 * SR)
    t = np.arange(n) / SR
    y = rng.normal(0, 1, n) * np.exp(-t * 320)
    y = np.diff(np.concatenate(([0], y)))
    return y * gain * 0.5


def impact(gain=1.0):
    n = int(1.8 * SR)
    t = np.arange(n) / SR
    f = 70 * np.exp(-t * 4) + 32
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) * np.exp(-t * 2.2)
    y += rng.normal(0, 1, n) * np.exp(-t * 12) * 0.12
    return np.tanh(y * 1.2) * gain * 0.9


def riser(dur=2.4):
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.normal(0, 1, n)
    cut = np.linspace(400, 7000, n)
    a = np.exp(-2 * np.pi * cut / SR)
    out = np.empty(n)
    acc = 0.0
    for i in range(n):
        acc = a[i] * acc + (1 - a[i]) * noise[i]
        out[i] = acc
    y = out * (t / dur) ** 2.2
    y += np.sin(2 * np.pi * (220 * 2 ** (t / dur * 1.6)) * t) * (t / dur) ** 3 * 0.10
    return y * 0.45


def soft_noise(dur, level=0.006):
    n = int(dur * SR)
    x = rng.normal(0, 1, n)
    a = np.exp(-2 * np.pi * 2600 / SR)
    y = np.empty(n)
    acc = 0.0
    for i in range(0, n, 512):
        seg = x[i:i + 512]
        out = np.empty_like(seg)
        for k in range(len(seg)):
            acc = a * acc + (1 - a) * seg[k]
            out[k] = acc
        y[i:i + len(seg)] = out
    return y * level


# ---------------------------------------------------------------- arrangement
drums = np.zeros((2, N))
music = np.zeros((2, N))
sfx = np.zeros((2, N))

CH = {
    "Am7": dict(pad=[57, 60, 64, 67], bass=45, arp=[57, 60, 64, 67, 72]),
    "Fmaj7": dict(pad=[53, 57, 60, 64], bass=41, arp=[53, 57, 60, 64, 69]),
    "Cmaj7": dict(pad=[48, 52, 55, 59], bass=36, arp=[48, 52, 55, 59, 64]),
    "G6": dict(pad=[55, 59, 62, 64], bass=43, arp=[55, 59, 62, 64, 67]),
}
prog = ["Am7", "Fmaj7", "Cmaj7", "G6", "Am7", "Fmaj7", "Cmaj7", "G6"]

# ---- pads: 2 bars each
for i, name in enumerate(prog):
    t0 = i * 2 * BAR
    ch = CH[name]
    for k, note in enumerate(ch["pad"]):
        s = pad_note(midi(note), 2 * BAR + 1.6, vel=0.9)
        place(music, s, t0, 0.26, pan=(-0.35 if k % 2 == 0 else 0.35))

# ---- bass
for i, name in enumerate(prog):
    t0 = i * 2 * BAR
    root = CH[name]["bass"]
    if t0 < 9.6:
        place(music, bass_note(midi(root + 12), 1.6, 0.5), t0 + 0.05, 0.5)
    else:
        for b in range(8):
            tt = t0 + b * BEAT
            if 21.6 <= tt < 26.4:
                if b in (0, 4):
                    place(music, bass_note(midi(root + 12), 1.5, 0.6), tt, 0.55)
            elif tt < 31.2:
                if b in (0, 3, 4, 6):
                    place(music, bass_note(midi(root + 12), 0.75, 0.6), tt, 0.5)

# ---- piano arpeggio
pattern = [0, 2, 1, 3, 2, 4, 3, 1]
for i, name in enumerate(prog):
    t0 = i * 2 * BAR
    arp = CH[name]["arp"]
    if t0 < 4.8:
        hits = [(0, 0, 0.55), (2.5, 2, 0.35)]
    elif t0 < 21.6:
        hits = [(b * BEAT, pattern[b % 8], 0.5 if b % 4 == 0 else 0.32) for b in range(8)]
    elif t0 < 26.4:
        hits = [(0, 0, 0.5), (3 * BEAT, 3, 0.3)]
    else:
        hits = [(b * BEAT, pattern[b % 8], 0.55 if b % 2 == 0 else 0.3) for b in range(8)]
    for dt, idx, vel in hits:
        note = arp[idx % len(arp)] + 12
        place(music, piano(midi(note), 3.0, vel), t0 + dt, 0.72,
              pan=(-0.25 if idx % 2 else 0.25))

# ---- drums
for bar in range(16):
    t0 = bar * BAR
    if 4.8 <= t0 < 31.2:
        place(drums, kick(0.9), t0, 0.9)
        place(drums, kick(0.75), t0 + 2 * BEAT, 0.75)
        if 26.4 <= t0 < 31.2:
            place(drums, kick(0.6), t0 + 3 * BEAT, 0.6)
    if 4.8 <= t0 < 9.6:
        for b in range(8):
            place(drums, shaker(0.5 if b % 2 else 0.3), t0 + b * 0.5 * BEAT, 0.5, pan=0.3)
    elif 9.6 <= t0 < 21.6:
        for b in range(8):
            place(drums, shaker(0.55 if b % 2 else 0.28), t0 + b * 0.5 * BEAT, 0.55, pan=0.3)
            if b in (2, 6):
                place(drums, rim(0.45), t0 + b * 0.5 * BEAT, 0.45, pan=-0.15)
    elif 21.6 <= t0 < 26.4:
        for b in (0, 4):
            place(drums, shaker(0.25), t0 + b * BEAT, 0.35, pan=0.3)
        place(drums, rim(0.35), t0 + 3 * BEAT, 0.4, pan=-0.15)
    elif 26.4 <= t0 < 31.2:
        for b in range(16):
            place(drums, shaker(0.5 if b % 4 == 0 else 0.22), t0 + b * 0.25 * BEAT, 0.45, pan=0.3)
        for b in (0, 4):
            place(drums, rim(0.4), t0 + b * BEAT + 2 * BEAT, 0.4, pan=-0.15)

# ---- sound design cues
place(sfx, whoosh(0.8), 4.55, 0.85)
place(sfx, whoosh(0.9), 9.35, 0.8)
place(sfx, whoosh(0.8), 16.5, 0.8)
place(sfx, impact(0.8), 16.85, 0.55)
place(sfx, whoosh(1.0, up=False), 21.35, 0.45)
place(sfx, impact(1.0), 21.6, 0.7)
place(sfx, whoosh(0.7), 26.2, 0.5)
place(sfx, whoosh(0.55), 23.8, 0.5)
place(sfx, click(1.0), 26.46, 0.85, pan=0.2)
place(sfx, riser(2.2), 29.0, 0.6)
place(sfx, impact(1.1), 31.2, 0.75)
place(sfx, whoosh(1.4, up=False), 36.8, 0.25)

place(sfx, click(1.0), 11.3, 1.5, pan=-0.2)
place(sfx, click(1.0), 12.5, 1.4, pan=-0.2)
for i in range(14):
    place(sfx, tick(0.7), 12.55 + i * 0.072 + rng.random() * 0.02, 0.5, pan=-0.25)
place(sfx, kick(0.9), 17.05, 0.75)
place(sfx, tick(1.0), 18.75, 0.2)

# ---- vinyl-ish bed
bed = soft_noise(DUR, 0.010)
music[0] += bed
music[1] += soft_noise(DUR, 0.010)

# ---------------------------------------------------------------- reverb
def make_ir(sec=1.7, decay=3.0):
    n = int(sec * SR)
    t = np.arange(n) / SR
    a = rng.normal(0, 1, n) * np.exp(-t * decay)
    b = rng.normal(0, 1, n) * np.exp(-t * decay)
    a[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
    b[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
    return a / np.abs(a).max(), b / np.abs(b).max()


def convolve(x, ir):
    n = len(x) + len(ir) - 1
    nfft = 1 << (n - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(ir, nfft), nfft)
    return y[: len(x)]


irL, irR = make_ir()
send = music * 0.9 + sfx * 0.5
wetL = convolve(send[0], irL)
wetR = convolve(send[1], irR)
music[0] += wetL * 0.16
music[1] += wetR * 0.16

mix = music + drums + sfx

# ---------------------------------------------------------------- master EQ
from scipy.signal import butter, sosfilt


def lp(x, fc, order=2):
    return sosfilt(butter(order, fc / (SR / 2), 'low', output='sos'), x)


def hp(x, fc, order=2):
    return sosfilt(butter(order, fc / (SR / 2), 'high', output='sos'), x)


for ch in (0, 1):
    x = mix[ch]
    x = hp(x, 34)                                  # rumble
    x = x - 0.30 * lp(hp(x, 190), 470)             # de-mud 190-470 Hz
    x = x + 0.60 * hp(x, 2700)                     # air / sparkle
    mix[ch] = x

# ---------------------------------------------------------------- intro layer
INTRO = 3.6
N2 = int((INTRO + DUR) * SR)
OFF = int(INTRO * SR)
out = np.zeros((2, N2))
out[:, OFF:OFF + N] = mix


def place2(buf, sig, t0, gain=1.0, pan=0.0):
    n = buf.shape[1]
    i = int(round(t0 * SR))
    if i >= n:
        return
    if i < 0:
        sig = sig[-i:]
        i = 0
    j = min(len(sig), n - i)
    if j <= 0:
        return
    l = gain * np.sqrt((1 - pan) / 2) * 1.414
    r = gain * np.sqrt((1 + pan) / 2) * 1.414
    buf[0, i:i + j] += sig[:j] * l
    buf[1, i:i + j] += sig[:j] * r


# low drone under the title card
nt = int(INTRO * SR)
td = np.arange(nt) / SR
drone = (np.sin(2 * np.pi * 55 * td) * 0.55
         + np.sin(2 * np.pi * 82.5 * td) * 0.25
         + np.sin(2 * np.pi * 110 * td) * 0.12)
drone *= (np.clip(td / 1.1, 0, 1) ** 1.2) * (np.clip((INTRO - td) / 0.5, 0, 1) ** 1.1)
place2(out, drone * 0.8, 0.0)

# soft logo hit
place2(out, impact(0.55), 0.5, 0.75)
place2(out, piano(midi(81), 2.2, 0.5), 0.5, 0.42, pan=0.1)
place2(out, piano(midi(88), 1.6, 0.35), 0.52, 0.2, pan=-0.2)

# split + riser into the first shot
place2(out, whoosh(0.6, up=True), 2.86, 0.8, pan=0.15)
place2(out, whoosh(1.1, up=True), 2.55, 0.75)
place2(out, riser(1.0), 2.6, 0.65)

# ---------------------------------------------------------------- master
pre_peak = float(np.abs(out).max())
pre_rms = float(np.sqrt((out ** 2).mean()))
print("pre-master peak", round(pre_peak, 2), "rms", round(pre_rms, 3))

n2 = np.arange(N2)
fade_in = np.clip(n2 / (0.25 * SR), 0, 1)
fade_out = np.clip((N2 - n2) / (2.2 * SR), 0, 1)
out *= (fade_in * fade_out) ** 0.8

# leave headroom, only kiss the peaks
out *= 0.62 / max(pre_peak, 1e-6)
out = np.tanh(out * 1.15) / np.tanh(1.15)
out *= 0.90 / max(float(np.abs(out).max()), 1e-6)
mix = out

post_rms = float(np.sqrt((mix ** 2).mean()))

# write 16-bit stereo
os.makedirs(OUT, exist_ok=True)
path = os.path.join(OUT, "score.wav")
data = (mix.T * 32767).astype(np.int16)
with wave.open(path, "wb") as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes(data.tobytes())

print("wrote", path, "peak", round(float(np.abs(mix).max()), 3),
      "rms", round(post_rms, 4), "dur", DUR)


