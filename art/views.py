"""What is seen through the opening at each hour, and the light that comes in. Painted, soft as if far away. python views.py folder"""
import sys, numpy as np
from PIL import Image, ImageFilter
W, H = 760, 560; y, x = np.mgrid[0:H, 0:W]; y = y/H; x = x/W; rng = np.random.default_rng(1)
rgb = lambda h: np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], float)
def view(sky, low, far, mid, near, water, shine, sun, sun_at, stars=0):
    k = np.clip(y/.56, 0, 1)[..., None]; im = rgb(sky)*(1-k)+rgb(low)*k; d = np.hypot((x-sun_at[0])*W/H, y-sun_at[1]); g = np.exp(-(d/.22)**2)[..., None]; im = im*(1-.55*g)+rgb(sun)*.55*g; s = np.clip((.062-d)/.012, 0, 1)[..., None]; im = im*(1-s)+rgb(sun)*s
    for a, b in rng.uniform(0, 1, (stars, 2)): im += 90*np.exp(-(((x-a)*W)**2+((y-b*.42)*H)**2)/3.2)[..., None]
    for tone, base, amp, f, p in ((far, .47, .055, 1.1, .3), (mid, .525, .040, 1.7, 2.1), (near, .575, .022, 2.6, 4.2)):
        line = base-amp*np.sin(x*6.28*f+p)-amp*.4*np.sin(x*6.28*f*2.7+p*2); m = np.clip((y-line)/.012, 0, 1)[..., None]; im = im*(1-m)+rgb(tone)*m
    w = np.clip((y-.60)/.008, 0, 1)[..., None]; deep = np.clip((y-.60)/.40, 0, 1)[..., None]; lake = rgb(low)*.35+rgb(water)*.65; lake = lake*(1-deep*.5)+rgb(water)*deep*.5; im = im*(1-w)+lake*w
    t = np.zeros_like(x)
    for _ in range(90): a, b, l = rng.uniform(0, 1), .61+.39*rng.uniform(0, 1)**1.3, rng.uniform(.03, .13); near_sun = np.exp(-((a-sun_at[0])/.22)**2); t += (.25+.75*near_sun)*np.exp(-((x-a)/l)**2-((y-b)/(.0025+.006*(b-.6)))**2)
    t = np.clip(t, 0, 1)[..., None]*.75*w; im = im*(1-t)+rgb(shine)*t
    return Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))
V = {"dawn": view("#b9d3e8", "#e6e3ee", "#c3d2de", "#a9c4c6", "#8fb2ab", "#a9cddb", "#f3f1f8", "#f6eef2", (.70, .40)), "day": view("#a9d0ea", "#e1f0f6", "#bcd6dc", "#a0c6bd", "#86b09c", "#8cc4d6", "#f4fbfd", "#fafdff", (.63, .27)),
     "dusk": view("#8ea9cf", "#d6cfe3", "#a5b0cb", "#8199b0", "#64839a", "#8ba5c8", "#ece4f2", "#f0e6f0", (.27, .43)), "night": view("#22405e", "#4c7391", "#3d627e", "#2f5169", "#254458", "#33587a", "#b9d6e8", "#e4f0f8", (.64, .27), 26)}
for name, im in V.items(): im.save(f"{sys.argv[1]}/view-{name}.png")
