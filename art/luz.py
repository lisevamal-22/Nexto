"""The light behind the glass: three still pictures, and the same three at night. Only the colours of the brand and what lies between them."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "public", "art", "luz")
rgb = lambda text: np.array([int(text[at:at + 2], 16) for at in (1, 3, 5)]) / 255.0
DAY = dict(base="#f7fafc", sky="#c9deed", leaf="#c1dfd5", folds=["#a9c4d9", "#6fa9d2", "#a3c7ae", "#6fa9d2", "#7f9a86"], edge="#ffffff", shine=.75, rest=.55)
NIGHT = dict(base="#0f1b24", sky="#1b4a70", leaf="#1b4a46", folds=["#24516b", "#1f5a86", "#22504a", "#1f5a86", "#22504a"], edge="#6fa9d2", shine=.2, rest=.5)

def paint(name, seed, blue, green, tilt, tones, w=1600, h=1067):
    chance = np.random.default_rng(seed); y, x = np.mgrid[0:h, 0:w]; u, v = x / w * 1.5, y / h
    along, across = u * np.cos(tilt) + v * np.sin(tilt), -u * np.sin(tilt) + v * np.cos(tilt)
    p = chance.uniform(0, 6.28, 8)
    across = across + .16 * np.sin(2.1 * along + p[0]) + .09 * np.sin(3.7 * along + 1.3 * across + p[1]) + .05 * np.sin(5.3 * along - 2 * across + p[2])
    picture = np.ones((h, w, 3)) * rgb(tones["base"])
    def mix(colour, amount):
        nonlocal picture; amount = np.clip(amount, 0, 1)[..., None]; picture = picture * (1 - amount) + rgb(colour) * amount
    field = lambda cx, cy, size: np.exp(-(((u / 1.5 - cx) ** 2 + (v - cy) ** 2 * .7) / size))
    mix(tones["sky"], .75 * blue * field(.95, .02, .16)); mix(tones["leaf"], .7 * green * field(.72, 1.02, .14)); mix(tones["sky"], .5 * blue * field(0, .85, .1))
    # Folds: a soft side and a bright edge, like a veil of glass.
    for at, (place, width, amount) in enumerate([(-.12, .34, .62 * blue), (.16, .30, .42 * blue), (.42, .32, .62 * green), (.66, .30, .30 * blue), (.90, .36, .30 * green)]):
        d = (across - place - .05 * np.sin(4 * along + p[3 + at % 5])) / width
        strength = .55 + .45 * np.sin(2.4 * along + p[(at * 3) % 8] + at)
        mix(tones["folds"][at], amount * np.where(d > 0, np.exp(-(d * 2.1) ** 2), np.exp(-(d * 16) ** 2)) * strength)
        mix(tones["edge"], tones["shine"] * np.exp(-((d + .05) * 22) ** 2) * strength)
    # Where the menu and the titles are, it rests.
    mix(tones["base"], tones["rest"] * np.clip(1 - (x / w) / .62, 0, 1) ** 1.2)
    image = Image.fromarray((np.clip(picture, 0, 1) * 255 + chance.uniform(-.6, .6, (h, w, 1))).clip(0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(5))
    image.save(os.path.join(OUT, name + ".webp"), quality=86)

os.makedirs(OUT, exist_ok=True)
for ending, tones in (("", DAY), ("-noche", NIGHT)):
    paint("azul" + ending, 3, 1, .8, .55, tones); paint("agua" + ending, 11, .75, 1.1, -.45, tones); paint("calma" + ending, 24, .7, .7, .9, tones)
