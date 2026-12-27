"""
A lute, played by numbers: each string is a loop of noise that dulls as it rings (Karplus and Strong, 1983), in pairs that
are never quite in tune with each other, on a body with a few resonances, in a small room. No recording is used.
Three pieces: the old tune of Greensleeves (16th century, public domain) in an arrangement made for this game, and two of its own.
"""
import numpy as np
from scipy.signal import lfilter
SR = 44100
A4 = 415.0      # The old pitch, a little lower and softer than today's.
STEPS = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}

def pitch(name):
    """'a3', 'f#4', 'bb2' to a frequency."""
    n = STEPS[name[0]] + name.count('#') - name[1:].count('b')
    return A4 * 2 ** ((n + 12 * (int(name[-1]) + 1) - 69) / 12)

def string(f, seconds, loud, pick, rng):
    """One string. A finger plucks softly: the harder, the brighter."""
    n = int(seconds * SR)
    period = SR / f
    N = int(period - .5); frac = period - .5 - N
    a = (1 - frac) / (1 + frac)
    burst = rng.uniform(-1, 1, N)
    soft = np.exp(-np.arange(24) / (1.6 + 5.5 * (1 - loud))); soft /= soft.sum()
    burst = np.convolve(np.tile(burst, 3), soft, 'same')[N:2 * N]
    # Plucked at one place, a string lacks the tones that have a knot there.
    burst = burst - np.roll(burst, max(1, int(N * pick)))
    burst -= burst.mean(); burst /= np.abs(burst).max() + 1e-9
    # Low strings ring longer. The loss is set so that the tone fades in this many seconds.
    ring = np.clip(5.2 * (110 / f) ** .42, 1.1, 6.0)
    keep = 10 ** (-3 / (f * ring))
    y = np.zeros(n + N + 2)
    y[1:N + 1] = burst
    # One period at a time: mean of two neighbours, then a fraction of a sample of delay.
    ap = 0.0; last_in = 0.0
    i = N + 1
    damp = .5
    while i < len(y):
        m = min(N, len(y) - i)
        x = keep * ((1 - damp) * y[i - N:i - N + m] + damp * y[i - N - 1:i - N - 1 + m])
        # all-pass: out[k] = a*x[k] + x[k-1] - a*out[k-1]
        prev_x, prev_o = last_in, ap
        b = a * x + np.concatenate([[prev_x], x[:-1]])
        k = lfilter([1], [1, a], b, zi=[-a * prev_o])[0]
        last_in, ap = x[-1], k[-1]
        y[i:i + m] = k
        i += m
    return y[1:n + 1]

def play(notes, seed, tail=5.0):
    """notes: (beat time in seconds, name, loudness 0..1, how long it may ring)."""
    rng = np.random.default_rng(seed)
    end = max(t + d for t, _, _, d in notes) + tail
    out = np.zeros(int(end * SR) + SR)
    for t, name, loud, rings in notes:
        f = pitch(name)
        t = max(0, t + rng.normal(0, .007))
        loud = np.clip(loud * rng.uniform(.9, 1.08), .05, 1)
        pairs = [(1, 1)] if f > 400 else [(2 ** (1.4 / 1200), 1), (2 ** (-1.7 / 1200), .8)]
        if f < 150:
            pairs[1] = (2 * 2 ** (1.2 / 1200), .42)      # Low courses carry a second string an octave above.
        for k, (tune, part) in enumerate(pairs):
            s = string(f * tune, min(rings + .5, 6.5), loud, .17 + .03 * rng.random(), rng) * loud ** 1.35 * part
            hold = int(rings * SR); fade = np.ones(len(s))
            if hold < len(s):
                fade[hold:] = np.exp(-np.arange(len(s) - hold) / (.09 * SR))
            at = int((t + k * .0045) * SR)
            out[at:at + len(s)] += (s * fade)[:len(out) - at] * (110 / f) ** .12
    # The body: a bowl of thin ribs that likes some tones more than others.
    X = np.fft.rfft(out); fr = np.fft.rfftfreq(len(out), 1 / SR)
    body = .55 + sum(g / (1 + ((fr - c) / w) ** 2) for c, w, g in ((118, 26, .55), (215, 45, .75), (395, 70, .5), (610, 110, .35), (1180, 260, .25)))
    body *= 1 / (1 + (fr / 5200) ** 2) * (fr / np.sqrt(fr ** 2 + 70 ** 2 + 1e-9)) ** 2
    out = np.fft.irfft(X * body, len(out))
    # A small room of stone and wood.
    n = int(1.1 * SR); ir = rng.normal(0, 1, n) * np.exp(-np.arange(n) / (.20 * SR)); ir[:int(.012 * SR)] = 0
    IR = np.fft.rfft(ir, len(out) + n); fi = np.fft.rfftfreq(len(out) + n, 1 / SR); IR *= 1 / (1 + (fi / 2600) ** 2)
    wet = np.fft.irfft(np.fft.rfft(out, len(out) + n) * IR, len(out) + n)[:len(out)]
    out = out + wet * .17 * np.sqrt((out ** 2).mean() / (wet ** 2).mean())
    return out

def bars(tempo, seed, *rows, sway=.035):
    """
    Rows of text. A voice is 'name:loudness | bar | bar'. A bar holds notes 'a4/2' (name and length in beats), '.' is a rest.
    Time breathes: a bar slows a little toward its end, and so does the piece.
    """
    beat = 60 / tempo
    notes = []; lengths = None
    voices = []
    for row in rows:
        head, *cells = [c.strip() for c in row.split('|')]
        voices.append((float(head), [[(n.split('/')[0], float(n.split('/')[1]) if '/' in n else 1.0) for n in c.split()] for c in cells if c]))
    count = max(len(v) for _, v in voices)
    lengths = [max(sum(d for _, d in v[i]) for _, v in voices if i < len(v)) for i in range(count)]
    start = np.concatenate([[0], np.cumsum(lengths)])
    total = start[-1]
    def when(b):
        i = min(np.searchsorted(start, b, 'right') - 1, count - 1)
        phrase = (b % (lengths[0] * 4)) / (lengths[0] * 4)
        slow = 1 + sway * (2 * phrase - 1) ** 3
        late = max(0, b - total + lengths[-1] * 2) / (lengths[-1] * 2)
        return b, slow + .35 * late ** 2
    grid = np.arange(0, total + .5, 1 / 12)
    clock = np.concatenate([[0], np.cumsum([when(b)[1] * beat / 12 for b in grid[:-1]])])
    at = lambda b: float(np.interp(b, grid, clock))
    for loud, cells in voices:
        for i, cell in enumerate(cells):
            b = start[i]
            for k, (name, d) in enumerate(cell):
                if name != '.':
                    # The first of a bar leans a little, and a top note sings on into the next.
                    for j, one in enumerate(name.split('+')):
                        notes.append((at(b) + j * .022, one, loud * (1.12 if k == 0 else 1), at(min(total, b + d * 1.6)) - at(b) + .5))
                b += d
    return play(notes, seed)

def greensleeves():
    # Six beats to a bar. The tune is from the 1580s. Bass and middle voices were set for this game.
    tune = '0.62 | ./5 a4/1 | c5/2 d5/1 e5/1.5 f#5/.5 e5/1 | d5/2 b4/1 g4/1.5 a4/.5 b4/1 | c5/2 a4/1 a4/1.5 g#4/.5 a4/1 | b4/2 g#4/1 e4/2 a4/1 | c5/2 d5/1 e5/1.5 f#5/.5 e5/1 | d5/2 b4/1 g4/1.5 a4/.5 b4/1 | c5/1.5 b4/.5 a4/1 g#4/1.5 f#4/.5 g#4/1 | a4/3 a4/3 | g5/3 g5/1.5 f#5/.5 e5/1 | d5/2 b4/1 g4/1.5 a4/.5 b4/1 | c5/2 a4/1 a4/1.5 g#4/.5 a4/1 | b4/2 g#4/1 e4/3 | g5/3 g5/1.5 f#5/.5 e5/1 | d5/2 b4/1 g4/1.5 a4/.5 b4/1 | c5/1.5 b4/.5 a4/1 g#4/1.5 f#4/.5 g#4/1 | a4/6'
    bass = '0.50 | ./6 | a2/3 a2/3 | g2/3 g2/3 | a2/3 f2/3 | e2/3 e3/3 | a2/3 a2/3 | g2/3 g2/3 | f2/3 e2/3 | a2/3 a2/3 | c3/3 c3/3 | g2/3 g2/3 | a2/3 f2/3 | e2/3 e2/3 | c3/3 c3/3 | g2/3 g2/3 | f2/3 e2/3 | a2/6'
    mid = '0.30 | ./6 | ./1 e3/1 a3/1 ./1 e3/1 c4/1 | ./1 d3/1 b3/1 ./1 d3/1 g3/1 | ./1 e3/1 c4/1 ./1 c3/1 a3/1 | ./1 b2/1 g#3/1 ./1 b3/1 ./1 | ./1 e3/1 a3/1 ./1 e3/1 c4/1 | ./1 d3/1 b3/1 ./1 d3/1 g3/1 | ./1 c3/1 a3/1 ./1 b2/1 d3/1 | ./1 e3/1 c4/1 ./1 e3/1 ./1 | ./1 g3/1 e4/1 ./1 g3/1 c4/1 | ./1 d3/1 b3/1 ./1 d3/1 g3/1 | ./1 e3/1 c4/1 ./1 c3/1 a3/1 | ./1 b2/1 g#3/1 ./1 b3/1 ./1 | ./1 g3/1 e4/1 ./1 g3/1 c4/1 | ./1 d3/1 b3/1 ./1 d3/1 g3/1 | ./1 c3/1 a3/1 ./1 b2/1 d3/1 | ./1 e3/1 a3/1 c4/1 e4/2'
    return bars(104, 11, tune, bass, mid)

def ledger_song():
    """The Ledger: D dorian, four slow beats. A theme that climbs a step further each time, and comes home."""
    tune = '0.55 | ./4 | ./4 | a4/2 g4/1 f4/1 | e4/3 d4/1 | f4/2 g4/1 a4/1 | c5/3 a4/1 | d5/2 c5/1 a4/1 | b4/2 g4/2 | a4/1.5 g4/.5 f4/1 e4/1 | d4/4 | ./1 a4/1 d5/1 e5/1 | f5/2 e5/1 d5/1 | c5/2 a4/2 | ./1 g4/1 c5/1 d5/1 | e5/2 d5/1 b4/1 | a4/4 | a4/2 g4/1 f4/1 | e4/3 d4/1 | f4/1 e4/1 d4/1 c4/1 | d4/4 | ./4 | d4/4'
    low = '0.34 | d3/1 a3/1 d4/1 a3/1 | c3/1 g3/1 c4/1 g3/1 | d3/1 a3/1 d4/1 a3/1 | a2/1 e3/1 a3/1 e3/1 | bb2/1 f3/1 bb3/1 f3/1 | f3/1 c4/1 f3/1 c4/1 | d3/1 a3/1 d4/1 a3/1 | g2/1 d3/1 g3/1 d3/1 | a2/1 e3/1 a2/1 c#4/1 | d3/1 a3/1 d4/1 a3/1 | d3/1 a3/1 d4/1 a3/1 | bb2/1 f3/1 bb3/1 d4/1 | f3/1 c4/1 f3/1 a3/1 | c3/1 g3/1 c4/1 e4/1 | g2/1 d3/1 g3/1 b3/1 | a2/1 e3/1 a3/1 e4/1 | d3/1 a3/1 d4/1 a3/1 | a2/1 e3/1 a3/1 e3/1 | bb2/1 f3/1 a2/1 e3/1 | d3/1 a3/1 d4/1 a3/1 | g2/1 d3/1 g3/1 bb3/1 | d3+a3+d4/4'
    return bars(66, 23, tune, low, sway=.05)

def rain_song():
    """Rain on the Sill: G major, three beats, falling notes like drops, with room between them."""
    tune = '0.50 | ./3 | b4/1 a4/1 g4/1 | d4/2 g4/1 | e4/1 g4/1 a4/1 | b4/3 | c5/1 b4/1 g4/1 | a4/2 e4/1 | f#4/1 a4/1 g4/1 | f#4/3 | b4/1 a4/1 g4/1 | d5/2 b4/1 | c5/1 a4/1 e4/1 | g4/3 | ./1 e5/1 d5/1 | b4/2 g4/1 | a4/1 g4/1 f#4/1 | g4/3 | ./3 | d5/1 b4/1 g4/1 | e4/2 a4/1 | g4/1 f#4/1 e4/1 | d4/3 | e4/1 g4/1 b4/1 | a4/1.5 g4/.5 f#4/1 | g4/3'
    low = '0.32 | g2/1 d3/1 b3/1 | g2/1 d3/1 b3/1 | b2/1 f#3/1 b3/1 | c3/1 g3/1 c4/1 | g2/1 d3/1 b3/1 | a2/1 e3/1 c4/1 | c3/1 g3/1 c4/1 | d3/1 a3/1 c4/1 | d3/1 a3/1 d4/1 | g2/1 d3/1 b3/1 | b2/1 f#3/1 d4/1 | a2/1 e3/1 c4/1 | g2/1 d3/1 b3/1 | c3/1 g3/1 c4/1 | g2/1 d3/1 b3/1 | d3/1 a3/1 c4/1 | g2/1 d3/1 b3/1 | e3/1 b3/1 e3/1 | b2/1 f#3/1 d4/1 | c3/1 g3/1 c4/1 | a2/1 e3/1 c4/1 | b2/1 f#3/1 b3/1 | c3/1 g3/1 e4/1 | d3/1 a3/1 c4/1 | g2+d3+b3/3'
    return bars(78, 37, tune, low, sway=.06)

PIECES = {'greensleeves': greensleeves, 'ledger': ledger_song, 'rain': rain_song}
