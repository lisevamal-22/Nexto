"""From the renders to what the app shows: cut, two sizes, WebP, and a sheet with where each thing goes.
python pack.py folder-of-the-axolotl folder-of-the-home folder-of-the-app"""
import glob, hashlib, json, math, os, sys
import numpy as np
from PIL import Image
import plan

pets, home, app = sys.argv[1:4]; art = f"{app}/public/art"; os.makedirs(f"{art}/casa", exist_ok=True)
def trim(im, pad=2, floor=3):
    """Without the empty edge, in even pixels."""
    a = np.asarray(im)[..., 3] > floor; ys, xs = np.where(a.any(1))[0], np.where(a.any(0))[0]
    return (max(xs[0]-pad, 0), max(ys[0]-pad, 0), min(xs[-1]+1+pad, im.width), min(ys[-1]+1+pad, im.height))
def clear(im, floor=10):
    """What is almost transparent is nothing: it weighs and is not seen."""
    im.putalpha(im.getchannel("A").point(lambda v: max(0, round((v-floor)*255/(255-floor))))); return im
def save(im, name, quality): im.save(f"{art}/{name}.webp", quality=quality, alpha_quality=88, method=6, exact=False)
def small(im, width): return im.convert("RGBa").resize((round(width), max(1, round(im.height*width/im.width))), Image.LANCZOS).convert("RGBA")
sheet = {"pet": {}, "wide": {}, "tall": {}}
# The axolotl: always the same window, so that no pose is bigger or smaller than another
F, (left, top, side) = plan.FRAME, plan.WINDOW
for f in sorted(glob.glob(f"{pets}/*-*.png")):
    pose, layer = os.path.basename(f)[:-4].split("-", 1)
    if pose in ("front", "rear") or pose.startswith("_"): continue
    im = Image.open(f).convert("RGBA"); im = im if layer == "shadow" else clear(im); k = im.width/F; w = im.crop([round(v*k) for v in (left, top, left+side, top+side)])
    if layer == "shadow": n = w.width; x = np.linspace(0, 1, n); a = np.asarray(w.getchannel("A"))*np.clip(np.minimum(x, 1-x)/.16, 0, 1)[None]*np.clip((1-np.linspace(0, 1, w.height))/.09, 0, 1)[:, None]; w.putalpha(Image.fromarray(a.astype(np.uint8)))
    # Gills and tail may stand out of the window a little: cut there, they would end in a straight line
    x0, y0 = (0, 0) if layer == "shadow" else (round(left*k), round(top*k)); whole = w if layer == "shadow" else im
    b = trim(whole, 3); cut = whole.crop(b); b = (b[0]-x0, b[1]-y0, b[2]-x0, b[3]-y0)
    sheet["pet"].setdefault(pose, {})[layer] = [round(v/w.width*100, 2) for v in (b[0], b[1], b[2]-b[0], b[3]-b[1])]
    # A shadow is all blur: half the pixels are enough
    for size, px in (("l", 580), ("s", 300)): save(small(cut, cut.width*px/w.width/(2.5 if layer == "shadow" else 1)), f"{pose}-{layer}-{size}", 40 if layer == "shadow" else 80)
def own_shadow(im, empty):
    """The nook shades itself too, and that is already in the wall. Here stays only what each thing adds."""
    a, a0 = np.asarray(im.getchannel("A"))/255, empty; b = np.clip(1-(1-a)/(1-a0), 0, 1); b = np.clip((b-.06)/.94, 0, 1)
    # Only the surroundings were rendered: a long shadow fades out before they end
    for axis, n in ((0, a.shape[0]), (1, a.shape[1])):
        on = np.where((a > .004).any(1-axis))[0]; lo, hi, soft = on[0], on[-1], n*.085; at = np.arange(n); fade = np.clip((at-lo)/soft, 0, 1) if lo > 3 else np.ones(n); fade = fade*(np.clip((hi-at)/soft, 0, 1) if hi < n-4 else 1); b = b*(fade[:, None] if axis == 0 else fade[None])
    # A shadow over these walls is blue-green, not grey
    c = np.asarray(im.convert("RGB")).astype(float); only = np.clip(1-c.max(-1)/42, 0, 1)[..., None]; c = c+np.array([34, 66, 80])*only
    return Image.fromarray(np.dstack([np.clip(c, 0, 255), b*255+.5]).astype(np.uint8), "RGBA")
for which in ("wide", "tall"):
    empty = np.minimum(np.asarray(Image.open(f"{home}/{which}-nada.png").convert("RGBA").getchannel("A"))/255, .9)
    s = plan.SIZES[which]; W, H = s["size"]; items = {}
    for f in sorted(glob.glob(f"{home}/{which}-*.png")):
        name = os.path.basename(f)[len(which)+1:-4]
        if name == "nada": continue
        im = Image.open(f).convert("RGBA"); im = im if name.startswith("pared") else own_shadow(im, empty); b = (0, 0, *im.size) if name.startswith("pared") else trim(im); cut = im.crop(b); name = name.replace("@front", "-delante").replace("front", "hojas")
        if name == "hojas": cut = Image.merge("RGBA", [c.point(lambda v, k=k: min(255, round(v*k))) for c, k in zip(cut.split(), (.78, .97, .92, 1))])
        items[name] = [round(v/t*100, 2) for v, t in ((b[0], im.width), (b[1], im.height), (b[2]-b[0], im.width), (b[3]-b[1], im.height))]
        for size, px in (("l", 1700 if which == "wide" else 1000), ("s", 880 if which == "wide" else 620)): save(small(cut, cut.width*px/im.width), f"casa/{which}-{name}-{size}", 80)
        if which == "wide" and "-delante" not in name and name != "hojas":
            t = im.crop(trim(im, 6, 120))
            if name.startswith("pared"): t = im.crop((round(im.width*.52), round(im.height*.10), round(im.width*.98), round(im.height*.86)))
            if name.startswith("cama"): g = own_shadow(Image.open(f"{home}/wide-{name}@front.png").convert("RGBA"), empty); both = im.copy(); both.alpha_composite(g); t = both.crop(trim(both, 6, 120))
            if name == "guirnalda": t = t.crop((0, 0, round(t.width*.36), t.height))
            t.thumbnail((260, 170), Image.LANCZOS); save(t, f"casa/{name}", 80)
    px = lambda p: plan.project(s, p)
    def pet(x, y, z, k): cx, cy, u = px((x, y, z)); w = side*k*u; return [round(v, 2) for v in ((cx-(F/2-left)*k*u)*100, (cy*H/W-(plan.GROUND-top)*k*u)*100*W/H, w*100)]
    hx, hz, hr, hq = s["hole"]; a, b = px((hx-hr*1.12, s["back"]-.3, hz+hq*1.12)), px((hx+hr*1.12, s["back"]-.3, hz-hq*1.12)); g = s["lamp"]
    sheet[which] = {"items": items, "pet": {k: pet(*v) for k, v in plan.SPOTS[which].items()}, "view": [round(v*100, 2) for v in (a[0], a[1], b[0]-a[0], b[1]-a[1])], "lamp": [round(v*100, 2) for v in px((g[0], g[1], g[2]-3.2))[:2]]}
for f in glob.glob(f"{home}/view-*.png"): Image.open(f).convert("RGB").save(f"{art}/casa/{os.path.basename(f)[:-4]}.webp", quality=72, method=6)
h = hashlib.sha256()
for f in sorted(glob.glob(f"{art}/**/*.webp", recursive=True)): h.update(open(f, "rb").read())
sheet["version"] = h.hexdigest()[:8]; json.dump(sheet, open(f"{app}/src/components/art.json", "w"), separators=(",", ":"))
print(sheet["version"], round(sum(os.path.getsize(f) for f in glob.glob(f"{art}/**/*.webp", recursive=True))/1e6, 2), "MB")
# The face on its own: the picture of the profile and the icon of the app
from PIL import ImageDraw
im = Image.open(f"{pets}/front-body.png").convert("RGBA"); k = im.width/F; face = im.crop([round(v*k) for v in (.72, .52, 5.28, 5.08)])
def badge(px, rounded, back=("#cfe4f1", "#a9c4d9")):
    n = px*4; c = [np.array([int(h[i:i+2], 16) for i in (1, 3, 5)]) for h in back]; t = np.linspace(0, 1, n)[:, None, None]; bg = Image.fromarray(np.broadcast_to(c[0]*(1-t)+c[1]*t, (n, n, 3)).astype(np.uint8)).convert("RGBA"); f = small(face, round(n*.94)); bg.alpha_composite(f, (round(n*.03), round(n*.12)))
    if rounded: m = Image.new("L", (n, n)); ImageDraw.Draw(m).rounded_rectangle((0, 0, n-1, n-1), n*.24, fill=255); bg.putalpha(m)
    return small(bg, px)
save(badge(160, False), "cara", 86); badge(96, True).quantize(200, method=Image.Quantize.FASTOCTREE).save(f"{app}/src/app/icon.png", optimize=True); badge(180, False).convert("RGB").save(f"{app}/src/app/apple-icon.png", optimize=True)
