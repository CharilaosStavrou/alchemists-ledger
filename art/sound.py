"""
Makes every sound of the game: cleans, levels and loops the CC0 recordings named in CREDITS.md, and makes the rest from numbers.
usage: python3 art/sound.py <folder with the originals> [name ...]    writes public/sound/*.mp3 and src/sound/files.json
needs: numpy, scipy, and ffmpeg on the path
"""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import fftconvolve
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lute
SR = 44100
RAW = sys.argv[1]
ONLY = sys.argv[2:]
OUT = 'public/sound'
os.makedirs(OUT, exist_ok=True)
# Long averages, quickly.
blur = lambda x, k, mode: fftconvolve(x, k, mode)
db = lambda v: 10 ** (v / 20)
rng = np.random.default_rng(1)

def load(path, a=0.0, b=None):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{RAW}/{path}', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x[int(a * SR):None if b is None else int(b * SR)].copy()

def tone(x, low=None, high=None, bells=(), order=2):
    """Takes away what lies below `low` and above `high`, and lifts or lowers (at, width in octaves, dB)."""
    X = np.fft.rfft(x, len(x) + SR // 4); f = np.fft.rfftfreq(len(x) + SR // 4, 1 / SR); g = np.ones(len(f))
    if low: g *= 1 / np.sqrt(1 + (low / np.maximum(f, 1)) ** (2 * order))
    if high: g *= 1 / np.sqrt(1 + (f / high) ** (2 * order))
    for at, wide, much in bells: g *= db(much * np.exp(-(np.log2(np.maximum(f, 1) / at) / wide) ** 2))
    return np.fft.irfft(X * g, len(x) + SR // 4)[:len(x)]

def trim(x, floor=-52, lead=.004, tail=.05):
    """Cuts the silence before and after."""
    e = np.sqrt(np.maximum(blur(x ** 2, np.ones(256) / 256, 'same'), 0)); hot = np.where(e > np.abs(x).max() * db(floor))[0]
    a, b = max(0, hot[0] - int(lead * SR)), min(len(x), hot[-1] + int(tail * SR))
    return ends(x[a:b], .002, min(tail, .04))

def ends(x, a=.003, b=.03):
    x = x.copy(); n, m = int(a * SR), int(b * SR)
    x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m) ** 1.5
    return x

def loop(x, blend=1.0):
    """The end melts into the beginning, with equal power, so nothing dips where they meet."""
    n = int(blend * SR); t = np.linspace(0, 1, n)
    y = x[:-n].copy(); y[:n] = x[:n] * np.sin(t * np.pi / 2) + x[-n:] * np.cos(t * np.pi / 2)
    return y

def even(x, window=2.0, much=.7):
    """Takes slow ups and downs out of a loop, so that no passage gives away that it repeats."""
    k = int(window * SR); y = np.concatenate([x, x, x]); e = np.sqrt(np.maximum(blur(y ** 2, np.hanning(k) / np.hanning(k).sum(), 'same'), 0))[len(x):2 * len(x)]
    return x * (np.sqrt((x ** 2).mean()) / np.maximum(e, 1e-6)) ** much

def tame(x, ratio=.5, over=12):
    """Pulls single loud cracks nearer to the rest."""
    e = np.sqrt(np.maximum(blur(x ** 2, np.ones(400) / 400, 'same'), 0)) + 1e-9; limit = np.sqrt((x ** 2).mean()) * db(over)
    g = np.where(e > limit, (limit / e) ** ratio, 1); return x * blur(g, np.hanning(600) / np.hanning(600).sum(), 'same')

def room(x, seconds=.35, wet=.2, dark=2600, seed=5):
    n = int(seconds * 3 * SR); r = np.random.default_rng(seed); ir = r.normal(0, 1, n) * np.exp(-np.arange(n) / (seconds * SR / 2.2)); ir[:200] = 0
    m = len(x) + n; w = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m) / (1 + (np.fft.rfftfreq(m, 1 / SR) / dark) ** 2), m)
    y = np.concatenate([x, np.zeros(n)]); return y + w * wet * np.abs(x).max() / np.abs(w).max()

# ---------- Made from numbers.
def bubble(f, loud, rise=.12):
    """One bubble: a drop of air rings like a bell while it comes up, and its tone climbs."""
    damp = .13 / f * 400 + .0072 * 1.5; n = int(min(.35, 6 / (damp * f) + .05) * SR); t = np.arange(n) / SR
    d = .13 * f + .0072 * f ** 1.5
    return loud * np.sin(2 * np.pi * (f * t + .5 * f * rise * d * t ** 2 * .1)) * np.exp(-d * t * .55) * np.minimum(1, t / .0012)

def bubbling(seconds, each, low, high, loud, seed, roar=0.0):
    r = np.random.default_rng(seed); n = int(seconds * SR); y = np.zeros(n)
    for _ in range(int(seconds * each)):
        size = r.random() ** 1.8; f = high * (low / high) ** size
        b = bubble(f * r.uniform(.9, 1.1), loud * (.25 + .75 * size) * r.uniform(.4, 1), r.uniform(.05, .3)); at = r.integers(n)
        i = (at + np.arange(len(b))) % n; y[i] += b
    if roar:
        z = r.normal(0, 1, n); F = np.fft.rfft(z); f = np.fft.rfftfreq(n, 1 / SR); z = np.fft.irfft(F * np.exp(-(np.log2(np.maximum(f, 1) / 210) / 1.1) ** 2), n); z /= z.std()
        slow = np.fft.irfft(np.fft.rfft(r.normal(0, 1, n)) * (f < 7), n); slow = 1 + .5 * slow / slow.std()
        y += z * roar * np.clip(slow, .1, 2.4)
    return y

def hiss(seconds, at, wide, seed, flutter=0.0, crackle=0.0):
    r = np.random.default_rng(seed); n = int(seconds * SR); f = np.fft.rfftfreq(n, 1 / SR)
    z = np.fft.irfft(np.fft.rfft(r.normal(0, 1, n)) * np.exp(-(np.log2(np.maximum(f, 1) / at) / wide) ** 2), n); z /= z.std()
    if flutter:
        s = np.fft.irfft(np.fft.rfft(r.normal(0, 1, n)) * (f < 9), n); z *= np.clip(1 + flutter * s / s.std(), .05, 3)
    for _ in range(int(seconds * crackle)):
        i = r.integers(n - 500); z[i:i + 400] += r.normal(0, 1, 400) * np.exp(-np.arange(400) / 40) * r.uniform(1, 5)
    return z

def bell():
    """A church bell across the fields: hum, prime, tierce, quint, nominal, and the paler tones above."""
    t = np.arange(int(8.5 * SR)) / SR; f = 294.0; y = np.zeros(len(t))
    for ratio, loud, rings in ((.5, .55, 5.5), (1, .9, 3.6), (1.19, .75, 3.0), (1.5, .35, 2.0), (2, .8, 1.7), (2.52, .35, 1.0), (2.66, .28, .9), (3.01, .35, .7), (4.1, .22, .45), (5.4, .13, .3)):
        for beat in (-.35, .4): y += loud * .5 * np.sin(2 * np.pi * (f * ratio + beat * ratio) * t + rng.uniform(0, 6.28)) * np.exp(-t / rings * 1.6)
    y *= np.minimum(1, t / .004); strike = hiss(.05, 2400, .8, 4) * np.exp(-np.arange(int(.05 * SR)) / 300) * .12; y[:len(strike)] += strike
    return tone(room(y, .9, .3, 1500), 90, 1900)

def poof():
    """Air that is pushed away at once, and soot that settles."""
    n = int(1.5 * SR); t = np.arange(n) / SR
    thump = np.sin(2 * np.pi * (52 * t + 38 * (1 - np.exp(-t * 22)) / 22 * 2)) * np.exp(-t * 9)
    a, b = hiss(1.5, 320, 1.5, 8), hiss(1.5, 1500, 1.3, 9)
    y = thump * .9 + a * .30 * np.exp(-t * 6.5) + b * .11 * np.exp(-t * 11) + hiss(1.5, 3800, .9, 10, .6) * .018 * np.exp(-((t - .5) / .4) ** 2)
    return ends(y * np.minimum(1, t / .004), .002, .3)

def bloom(names):
    """The right brew: a small chord on the lute, from below, that rings out."""
    return tone(lute.play([(i * .085, n, .42 + .05 * i, 3.2) for i, n in enumerate(names)], 3, 1.0)[:int(4.2 * SR)], 90, 6000)

def drip(f, seed):
    n = int(.4 * SR); y = np.zeros(n); r = np.random.default_rng(seed)
    b = bubble(f, 1, .25); y[int(.018 * SR):int(.018 * SR) + len(b)] += b[:n - int(.018 * SR)]
    k = hiss(.012, 4200, .8, seed) * np.exp(-np.arange(int(.012 * SR)) / 120); y[:len(k)] += k * .10
    b2 = bubble(f * 1.7, .3, .3); y[int(.05 * SR):int(.05 * SR) + len(b2)] += b2[:n - int(.05 * SR)]
    return trim(room(y, .18, .22, 5000), -50)

def bellows():
    n = int(.75 * SR); t = np.arange(n) / SR
    out = np.exp(-((t - .16) / .13) ** 2); back = np.exp(-((t - .56) / .10) ** 2) * .35
    y = hiss(.75, 900, 1.2, 31, .3) * out + hiss(.75, 1700, 1.0, 32, .3) * back
    creak = sum(np.sin(2 * np.pi * f * t * (1 + .05 * np.sin(t * 40))) for f in (310, 465, 702)) * np.exp(-((t - .05) / .035) ** 2) * .22
    return ends(y * .5 + creak, .004, .08)

stone = lambda *names: [load(f'steps/Fantozzi-footsteps/Fantozzi-footsteps/ogg/Fantozzi-Stone{n}.ogg') for n in names]
W, M, R = 'misc/sfx_100_v2/sfx100v2', 'misc2/100-CC0-SFX_0', 'rpg2/rpg_sound_pack'
V = 'various/sounds_8'
P = 'rpg/80-CC0-RPG-SFX_0'

# name: (what kind, how loud as it leaves here, how it is made). Loops are levelled by their mean, single sounds by their peak.
SOUNDS = {
    # Loops of the workshop.
    'fire': ('loop', -27, lambda: even(tame(loop(tone(load('fire/fire.wav', 2, 27), 70, None, ((180, 1.0, -5), (2600, 1.5, 7))), 2), .55, 14), 3, .4)),
    'simmer': ('loop', -26, lambda: bubbling(9, 26, 320, 1500, .5, 3)),
    'boil': ('loop', -22, lambda: bubbling(9, 120, 150, 900, .5, 4, .10)),
    'hiss': ('loop', -30, lambda: hiss(5, 4600, .8, 12, .35, 9)),
    'grind': ('loop', -24, lambda: even(loop(tone(load(f'{V}/grind_stone.wav'), 160, 6500), .25), .5, .6)),
    'pour': ('loop', -26, lambda: even(loop(tone(load(f'{W}_loop_water_01.ogg'), 180, 6000), 1), 1, .7)),
    'purr': ('loop', -24, lambda: loop(tone(load('cat/cat_purrsleepy_loop.wav'), 38, 3000, ((55, .6, -9), (240, 1.2, 7), (900, 1.2, 9))), .12)),
    # Weather.
    'rain-glass': ('loop', -26, lambda: even(loop(tone(load('rain/Rain_OGG/3.ogg', 1, 27), 260, None, ((3800, 1.2, 2),)), 2), 3, .8)),
    'rain-roof': ('loop', -25, lambda: even(loop(tone(load('rain/Rain_OGG/2.ogg', 2, 24), 55, 950), 2), 3, .8)),
    'wind': ('loop', -25, lambda: even(loop(tone(load('wind/storm_arwen_2022.flac', 60, 92), 55, 1600, ((420, 1.2, 5),)), 4), 6, .4)),
    'thunder-near': ('shot', -2, lambda: ends(tone(load('thunder/rain-thunder.ogg', 21.6, 34), 28, 5200), .02, 5)),
    'thunder-far': ('shot', -4, lambda: ends(tone(load(f'{W}_thunder_01.ogg'), 26, 900), .05, .9)),
    # The village, through a wall and across fields. The distance is already in these.
    'birds': ('loop', -30, lambda: loop(tone(load('birds/birds-isaiah658_0.ogg', .5, 30), 1300, 7500), 1.5)),
    'crickets': ('loop', -32, lambda: loop(tone(load('crickets/crickets_1.mp3', .2, 11.2), 1800, 7000), .8)),
    'voices': ('loop', -32, lambda: even(loop(tone(room(load('crowd/crowd_shouting_0.ogg', 1, 26), .8, .5, 900)[:25 * SR], 170, 620), 3), 2, .8)),
    'anvil': ('shot', -6, lambda: tone(room(load('anvil/blacksmithhammer.wav'), .5, .28, 2200)[:int(1.4 * SR)], 350, 3000)),
    'bell': ('shot', -6, bell),
    # Hands and feet.
    **{f'step-wood-{i}': ('shot', -10, (lambda i: lambda: trim(tone(load(f'{W}_footstep_wood_0{i}.ogg'), 60, 5500, ((110, .8, 3),)), -44))(i)) for i in (1, 2, 3, 4)},
    **{f'step-stone-{i + 1}': ('shot', -12, (lambda n: lambda: trim(tone(stone(n)[0], 80, 7000), -44))(n)) for i, n in enumerate(('L1', 'R1', 'L2'))},
    'creak-1': ('shot', -14, lambda: trim(tone(load(f'{V}/floor_creak1.wav'), 120, 5000), -44)),
    'creak-2': ('shot', -14, lambda: trim(tone(load(f'{V}/floor_creak3.wav'), 120, 5000), -44)),
    **{f'page-{i + 1}': ('shot', -9, (lambda n: lambda: trim(tone(load(f'pages/book_flips_-_starninjas/book_flip.{n}.ogg'), 200, 9000), -40))(n)) for i, n in enumerate((4, 5, 8))},
    'paper': ('shot', -12, lambda: trim(tone(load(f'{M}/paper_02.ogg'), 250, 9000), -42)),
    'door-open': ('shot', -7, lambda: trim(tone(load(f'{V}/door_creak_open.wav'), 70, 7000), -46)),
    'door-close': ('shot', -5, lambda: trim(tone(load(f'{V}/door_creak_close.wav'), 55, 7000), -46)),
    'log': ('shot', -7, lambda: trim(tone(load(f'{P}/item_wood_01.ogg'), 90, 6500), -42)),
    'unlog': ('shot', -10, lambda: trim(tone(load(f'{P}/item_wood_02.ogg'), 90, 6500), -42)),
    'stack': ('shot', -8, lambda: trim(tone(load(f'{P}/item_wood_03.ogg'), 90, 6000), -42)),
    'damper': ('shot', -10, lambda: trim(tone(load(f'{W}_metal_hit_01.ogg'), 150, 4200), -40)),
    'bellows': ('shot', -9, bellows),
    'splash': ('shot', -8, lambda: trim(tone(load('water/water-splash-slime-sfx/splash_07.ogg'), 120, 8000), -42)),
    'tip': ('shot', -11, lambda: trim(tone(load(f'{R}/beads.wav'), 300, 7500), -40)),
    'scoop': ('shot', -12, lambda: trim(tone(load(f'{P}/stones_03.ogg'), 200, 6500), -38)),
    'glass': ('shot', -12, lambda: trim(tone(load(f'{M}/glass_04.ogg'), 500, 9000), -44)),
    'cork': ('shot', -8, lambda: trim(tone(load(f'{M}/plop_02.ogg'), 150, 6000), -40)),
    'chest': ('shot', -8, lambda: trim(tone(load(f'{M}/wooded_box_open.ogg'), 70, 5500), -42)),
    **{f'drip-{i + 1}': ('shot', -10, (lambda f, s: lambda: drip(f, s))(f, i)) for i, f in enumerate((880, 1040, 760))},
    'bloom': ('shot', -9, lambda: bloom(('d4', 'a4', 'd5', 'f#5', 'a5'))),
    'poof': ('shot', -4, poof),
    'mew': ('shot', -9, lambda: trim(tone(load('cat/cat_softmew.wav', .3, 1.25), 200, 7000), -40)),
    'chirrup': ('shot', -10, lambda: trim(tone(load('cat/cat_mewpurr.wav'), 150, 7000), -40)),
    # Music.
    **{f'lute-{n}': ('music', -23, f) for n, f in lute.PIECES.items()},
}
KBPS = {'music': 96, 'loop': 72, 'shot': 80}
PAD = .15       # Every loop carries a little of itself before and after, so it does not matter how a browser counts its first sample.

def seam(x, L):
    """How much louder the jump from the last sample to the first is than the jumps inside. About 1 is no seam at all."""
    d = np.abs(np.diff(np.concatenate([x[-2000:], x[:2000]]))); return float(np.abs(x[0] - x[-1]) / (np.sort(d)[int(len(d) * .99)] + 1e-9))

path = 'src/sound/files.json'
files = json.load(open(path)) if ONLY and os.path.exists(path) else {}
for name, (kind, level, make) in SOUNDS.items():
    if ONLY and name not in ONLY: continue
    x = make(); x = x - x.mean()
    quality = ''
    if kind == 'loop':
        x *= db(level) / np.sqrt((x ** 2).mean()); peak = np.abs(x).max()
        if peak > db(-3): x = np.tanh(x / db(-3)) * db(-3)
        quality = f'seam {seam(x, len(x)):.2f}'
        n = int(PAD * SR); y = np.concatenate([x[-n:], x, x[:n]])
    elif kind == 'music':
        x = trim(x, -58, .05, .8); x *= db(level) / np.sqrt((x ** 2).mean()); peak = np.abs(x).max()
        if peak > db(-2): x = np.where(np.abs(x) > db(-8), np.sign(x) * (db(-8) + (db(-2) - db(-8)) * np.tanh((np.abs(x) - db(-8)) / (db(-2) - db(-8)))), x)
        y = x
    else:
        y = x * db(level) / np.abs(x).max()
    raw = (np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()
    out = f'{OUT}/{name}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ac', '1', '-ar', str(SR), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{KBPS[kind]}k', '-map_metadata', '-1', '-write_xing', '1', out], input=raw, check=True)
    back = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', out, '-f', 'f32le', '-ac', '1', '-'], capture_output=True, check=True).stdout, np.float32)
    files[name] = {'bytes': os.path.getsize(out), 'seconds': round(len(y) / SR, 3), **({'loop': [round(PAD, 3), round(PAD + len(x) / SR, 5)]} if kind == 'loop' else {})}
    print(f"{name:18s} {kind:5s} {len(y) / SR:6.2f} s  peak {20 * np.log10(np.abs(back).max()):6.1f} dB  mean {20 * np.log10(np.sqrt((back ** 2).mean())):6.1f} dB  clipped {int((np.abs(back) >= .999).sum())}  {files[name]['bytes'] / 1024:6.0f} KB  {quality}", flush=True)
os.makedirs('src/sound', exist_ok=True)
json.dump(dict(sorted(files.items())), open(path, 'w'), indent=1); open(path, 'a').write('\n')
print('all together', round(sum(f['bytes'] for f in files.values()) / 1e6, 2), 'MB')
