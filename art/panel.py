"""
Two small pictures for the Ledger that opens on the screen: the leather of its cover and the worn gold of its frame.
The leather is the same one as on the book in the room.

Usage: python3 art/panel.py <folder with the Poly Haven textures> src/ui
"""
import sys

import numpy as np
from PIL import Image

SOURCE, OUT = sys.argv[1:3]
SIZE = 512


def picture(name, mode):
    im = Image.open(f'{SOURCE}/brown_leather/{name}.jpg').convert(mode)
    w, h = im.size
    # Half of the original in each direction is grain enough. It is made seamless again below.
    return np.asarray(im.crop((0, 0, w // 2, h // 2)).resize((SIZE, SIZE), Image.LANCZOS)).astype(np.float32) / 255


def seamless(a):
    """Fades each side into the opposite one, so the picture can be laid side by side."""
    n = SIZE // 6
    k = np.ones(SIZE)
    k[:n] = np.linspace(0, 1, n)
    for axis in (0, 1):
        k_ = np.moveaxis(np.broadcast_to(k[:, None], (SIZE, SIZE)), 0, axis)
        # What lies just before the far edge continues here, so the two edges meet.
        a = a * k_ + np.roll(a, n, axis) * (1 - k_)
    return a


def slow(seed, blur):
    """Soft noise that also repeats without a seam."""
    n = np.random.default_rng(seed).random((SIZE, SIZE))
    f = np.fft.fft2(n)
    y, x = np.meshgrid(np.fft.fftfreq(SIZE), np.fft.fftfreq(SIZE), indexing='ij')
    n = np.real(np.fft.ifft2(f * np.exp(-(x * x + y * y) * blur * blur * 20)))
    return (n - n.mean()) / n.std()


normal = picture('nor', 'RGB') * 2 - 1
normal[..., 1] *= -1                                    # up in the picture is up on the screen
light = np.array([-.42, -.62, .66])
shade = (normal * light).sum(2)
high = picture('disp', 'L')
high = (high - high.mean()) / high.std()
# Grey in the middle: laid over a colour as "overlay", so green cover and red ribbons share it.
grain = .5 + (shade - shade.mean()) * .78 + high * .04
grain = seamless(grain) + slow(3, 26) * .024 + slow(5, 60) * .022 - .035
Image.fromarray((np.clip(grain, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/leather.webp', quality=72, method=6)

# Gold leaf: brighter and darker where it was rubbed, and gone where the grain is highest.
rubbed = slow(11, 5) * .5 + slow(12, 14) * .6 + (grain - .5) * 3
tone = np.clip(.62 + slow(13, 9) * .10 + (grain - .5) * 1.4, .25, 1)[..., None]
gold = np.array([246, 204, 112]) / 255 * tone + np.array([.10, .05, 0]) * (1 - tone)
left = np.clip(1.25 - np.clip(rubbed - .35, 0, None) * 1.1, .12, 1)
half = Image.fromarray((np.dstack([np.clip(gold, 0, 1), left]) * 255).astype(np.uint8), 'RGBA').resize((256, 256), Image.LANCZOS)
half.save(f'{OUT}/gold.webp', quality=70, method=6)
