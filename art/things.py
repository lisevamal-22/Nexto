"""The things of its home. Everything is a surface worked out here: nothing is brought from outside. Same units as the axolotl."""
import math
import bpy, numpy as np

def lin(hexa): c = np.array([int(hexa[i:i+2], 16) for i in (1, 3, 5)])/255; return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
WHITE, PALE, MINT, SAGE, LEAF, DEEP, SKY, BLUE, NIGHT, TURQ, WOOD, STONE, BLUSH = "#eef4f5", "#dbe9ee", "#cfe6de", "#a9c1b1", "#7fa58f", "#5f8a79", "#c4d9e8", "#a3c1d8", "#4c6b86", "#a5d6d6", "#c3cbc8", "#b4c2c9", "#e6cfd6"
def material(kind="ceramic"):
    m = bpy.data.materials.get(kind)
    if m: return m
    m = bpy.data.materials.new(kind); m.use_nodes = True; t = m.node_tree; b = t.nodes["Principled BSDF"]; put = lambda **k: [setattr(b.inputs[n.replace("_", " ")], "default_value", v) for n, v in k.items()]
    a = t.nodes.new("ShaderNodeVertexColor"); a.layer_name = "tint"; t.links.new(a.outputs["Color"], b.inputs["Base Color"])
    def bump(scale, strength, detail=3):
        n = t.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = detail; k = t.nodes.new("ShaderNodeBump"); k.inputs["Strength"].default_value = strength; k.inputs["Distance"].default_value = .05
        g = t.nodes.new("ShaderNodeTexCoord"); t.links.new(g.outputs["Object"], n.inputs["Vector"]); t.links.new(n.outputs["Fac"], k.inputs["Height"]); t.links.new(k.outputs[0], b.inputs["Normal"])
    if kind == "ceramic": put(Roughness=.5, Specular_IOR_Level=.3)
    elif kind == "wall": put(Roughness=.9, Specular_IOR_Level=.1)
    elif kind == "felt": put(Roughness=.95, Specular_IOR_Level=.05, Sheen_Weight=.35, Sheen_Roughness=.5); bump(34, .35)
    elif kind == "wool": put(Roughness=1., Specular_IOR_Level=.02, Sheen_Weight=.5, Sheen_Roughness=.6); bump(16, .8, 5)
    elif kind == "leaf": put(Roughness=.55, Specular_IOR_Level=.25, Subsurface_Weight=.25, Subsurface_Scale=.08)
    elif kind == "stone": put(Roughness=.7, Specular_IOR_Level=.2); bump(7, .12)
    elif kind == "glass": put(Roughness=.3, Specular_IOR_Level=.5, Alpha=.34)
    elif kind == "water": put(Roughness=.08, Specular_IOR_Level=.5)
    elif kind == "lamp": put(Roughness=.6, Emission_Strength=.35); t.links.new(a.outputs["Color"], b.inputs["Emission Color"])
    return m
def surface(fn, nu, nv, color, kind="ceramic", close_u=False, close_v=False, u=(0, 1), v=(0, 1), thick=0, name="t"):
    """A sheet: fn(u, v) gives x, y, z. color is one hex or a function that gives a list of colours and how much of each."""
    U, V = np.meshgrid(np.linspace(*u, nu, endpoint=not close_u), np.linspace(*v, nv, endpoint=not close_v), indexing="ij"); P = np.stack(np.broadcast_arrays(*fn(U, V)), -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(nu if close_u else nu-1), np.arange(nv if close_v else nv-1), indexing="ij"); i, j = i.ravel(), j.ravel(); q = lambda a, b: (a % nu)*nv + b % nv
    F = np.c_[q(i, j), q(i+1, j), q(i+1, j+1), q(i, j+1)]
    me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], F.tolist()); me.validate(); me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    if callable(color): c = lin(PALE)[None].repeat(len(P), 0); parts = color(U.ravel(), V.ravel(), P)
    else: c = lin(color)[None].repeat(len(P), 0); parts = []
    for tone, w in parts: w = np.broadcast_to(np.clip(w, 0, 1), len(P))[:, None]; c = c*(1-w) + lin(tone)*w
    a = me.color_attributes.new("tint", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.c_[c, np.ones(len(c))].astype(np.float32).ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(material(kind))
    w = o.modifiers.new("w", "WELD"); w.merge_threshold = 1e-4
    if thick: s = o.modifiers.new("s", "SOLIDIFY"); s.thickness = thick; s.offset = 0
    return o
TAU = 2*math.pi; cos, sin, exp = np.cos, np.sin, np.exp
def lathe(points, color, kind="ceramic", at=(0, 0, 0), n=96, m=60, arc=(0, 1), squash=1., wave=None):
    """A profile that turns: points of radius and height, joined by a soft curve."""
    p = np.array(points, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; d /= d[-1]
    from scipy.interpolate import PchipInterpolator as Soft; r, z = Soft(d, p[:, 0]), Soft(d, p[:, 1])
    def fn(u, v): k = r(v)*(1 if wave is None else 1+wave(u, v)); return at[0]+k*cos(u*TAU), at[1]+k*sin(u*TAU)*squash, at[2]+z(v)
    return surface(fn, n, m, color, kind, close_u=arc == (0, 1), u=arc)
def ball(at, size, color, kind="ceramic", power=1., n=64, m=40, turn=0.):
    sx, sy, sz = (size,)*3 if np.isscalar(size) else size; f = lambda a: np.sign(a)*np.abs(a)**power
    def fn(u, v):
        t, p = u*TAU, (v-.5)*math.pi; x, y, z = sx*f(cos(t))*f(cos(p)), sy*f(sin(t))*f(cos(p)), sz*f(sin(p)); return at[0]+x*math.cos(turn)-y*math.sin(turn), at[1]+x*math.sin(turn)+y*math.cos(turn), at[2]+z
    return surface(fn, n, m, color, kind, close_u=True)
def tube(path, radius, color, kind="ceramic", closed=False, n=None, m=14, taper=None):
    """A cord along some points."""
    p = np.array(path, float)
    if not closed and len(p) < 40:
        from scipy.interpolate import CubicSpline; t = np.linspace(0, 1, len(p)); p = CubicSpline(t, p)(np.linspace(0, 1, n or 60)) if len(p) > 2 else p[0]+(p[1]-p[0])*np.linspace(0, 1, 8)[:, None]
    N = len(p); tan = np.roll(p, -1, 0)-np.roll(p, 1, 0) if closed else np.gradient(p, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None]+1e-9
    ref = np.array([.31, .42, .85]); a = np.cross(tan, ref); a /= np.linalg.norm(a, axis=1)[:, None]+1e-9; b = np.cross(tan, a); r = np.full(N, radius) if taper is None else radius*taper(np.linspace(0, 1, N))
    def fn(u, v): i = np.rint(u*(N if closed else N-1)).astype(int) % N; q = p[i] + (a[i]*cos(v*TAU)[..., None] + b[i]*sin(v*TAU)[..., None])*r[i][..., None]; return q[..., 0], q[..., 1], q[..., 2]
    return surface(fn, N, m, color, kind, close_u=closed, close_v=True)
def leaf(base, tip, width, color=LEAF, bend=.2, face=(0, -1, .5), cup=.18, vein=PALE, thick=.03, kind="leaf", n=40, m=25):
    """A rounded leaf, like its gills: with its vein, a little cupped and bent."""
    base, tip, face = (np.array(q, float) for q in (base, tip, face)); d = tip-base; L = np.linalg.norm(d); d /= L; s = np.cross(d, face); s /= np.linalg.norm(s)+1e-9; up = np.cross(s, d)
    def fn(u, v):
        w = width*(sin(np.clip(u, 0, 1)**.72*math.pi)**.62)*(v-.5)*2; k = w/width
        q = base + d*(u*L)[..., None] + s*w[..., None] + up*(bend*L*sin(u*math.pi)*.5 + cup*width*k*k - .02*exp(-(k/.08)**2))[..., None]; return q[..., 0], q[..., 1], q[..., 2]
    def tint(u, v, P): k = abs(v-.5)*2; side = exp(-((((u*7-k*1.1) % 1)-.5)/.10)**2)*(k < .85); return [(color, 1), (WHITE, .10+.25*u), (vein, .45*exp(-(k/.07)**2)+.16*side)]
    return surface(fn, n, m, tint, kind, thick=thick)
def rounded(at, size, color, r=.08, kind="ceramic", tilt=0.):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.dimensions = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.location = at; o.rotation_euler = (0, 0, tilt)
    b = o.modifiers.new("b", "BEVEL"); b.width = r; b.segments = 6; bpy.ops.object.shade_smooth(); a = o.data.color_attributes.new("tint", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.tile([*lin(color), 1], len(o.data.vertices)).astype(np.float32)); o.data.materials.append(material(kind)); return o
def bed_ring(R, r, color, kind, squash, front, wave=None):
    # Two halves, so that whoever sleeps goes between them
    arc = (.5, 1.) if front else (0., .5); tau = lambda v: v*TAU
    def fn(u, v): t = u*TAU; k = r*(1 if wave is None else 1+wave(u, v)); c = R+k*cos(tau(v)); return c*cos(t), c*sin(t)*squash, r*.93*(1 if front else 1+.30*sin(t))+k*sin(tau(v))*(1 if front else 1+.30*sin(t))
    return surface(fn, 120, 40, color, kind, close_v=True, u=arc)

# Each one gives what it is made of. The beds also say what goes in front of who sleeps.
def cama_cojin(front):
    o = [bed_ring(2.08, .56, lambda u, v, P: [(BLUE, 1), (WHITE, .55*exp(-((v-.25)/.018)**2))], "felt", .74, front, lambda u, v: .035*cos(u*TAU*14)*sin(v*math.pi))]
    return o if front else o+[lathe([(0, .42), (1.2, .46), (1.9, .30), (2.0, .05)], PALE, "wool", squash=.74)]
def cama_nido(front):
    o = []; rng = np.random.default_rng(4)
    for k in range(30):
        a = k/30*TAU; R, z = 2.06+.40*math.cos(a), .52+.42*math.sin(a); f = rng.uniform(0, 6, 3); t = np.linspace(.5, 1, 90) if front else np.linspace(0, .5, 90)
        th = t*TAU; rr = R+.05*sin(th*9+f[0])+.04*sin(th*5+f[1]); o.append(tube(np.c_[rr*cos(th), rr*sin(th)*.74, z*(1+.3*np.clip(sin(th), 0, 1))+.05*sin(th*7+f[2])], .135, [SAGE, PALE, STONE, MINT][k % 4], "wool", m=10))
    return o if front else o+[lathe([(0, .55), (1.2, .55), (1.9, .30), (2.0, .05)], WHITE, "wool", squash=.74)]
def cama_hoja(front):
    # One big leaf that curls up around it
    def fn(u, v):
        r, t = v, u*TAU; k = 1+.20*np.clip(cos(t), 0, 1)**5; x = 2.62*r*k*cos(t); y = 1.95*r*sin(t); return x, y, .10+.92*np.clip((r-.45)/.55, 0, 1)**2*(1.25 if not front else .85)+.10*np.clip(x/2.6, 0, 1)**2
    def tint(u, v, P): x, y = P[:, 0], P[:, 1]; return [(LEAF, 1), (MINT, .55), (WHITE, .5*exp(-(y/.045)**2)+.30*exp(-((((x*1.25-abs(y)*.9) % 1)-.5)/.055)**2)*(abs(y) > .05)), (SAGE, .4*v**3)]
    o = [surface(fn, 100, 40, tint, "leaf", u=(.5, 1) if front else (0, .5), v=(.55, 1) if front else (0, 1), thick=.10)]
    if not front: o += [surface(fn, 100, 30, tint, "leaf", u=(.5, 1), v=(0, .55), thick=.10), lathe([(0, .42), (1.0, .40), (1.5, .24), (1.6, .10)], WHITE, "wool", squash=.72)]
    return o
def cojin_redondo(): return [lathe([(0, .16), (.5, .10), (1.0, .10), (1.28, .42), (1.0, .76), (.4, .74), (0, .62)], lambda u, v, P: [(MINT, 1), (WHITE, .5*exp(-((v-.52)/.012)**2))], "felt", squash=.86, wave=lambda u, v: .02*cos(u*TAU*10)*sin(v*math.pi)), ball((0, 0, .66), (.12, .12, .05), WHITE, "felt")]
def cojin_hoja():
    def side(s):
        def fn(u, v): t = u*TAU; k = 1+.28*np.clip(cos(t), 0, 1)**6; x, y = 1.36*v*k*cos(t), .98*v*sin(t); return x, y, .42+s*.36*(1-v**2.6)**.6-.05*exp(-(y/.05)**2)*(s > 0)*(1-v)
        return surface(fn, 90, 36, lambda u, v, P: [(SAGE, 1), (WHITE, .22+.45*exp(-(P[:, 1]/.04)**2)+.22*exp(-((((P[:, 0]*1.9-abs(P[:, 1])*1.2) % 1)-.5)/.07)**2))], "felt", close_u=True)
    return [side(1), side(-1)]
def cojin_gota(): return [lathe([(0, .03), (.85, .04), (1.17, .42), (.92, .92), (.42, 1.32), (.13, 1.58), (0, 1.62)], lambda u, v, P: [(SKY, 1), (WHITE, .55*np.clip((P[:, 2]-.3)/1.3, 0, 1)), (BLUE, .45*np.clip((.45-P[:, 2])/.45, 0, 1))], "felt", squash=.82, m=90, wave=lambda u, v: .016*cos(u*TAU*8)*sin(v*math.pi))]
def disc(fn_edge, color, kind, h=.10, n=140, m=50, ripple=None):
    def fn(u, v): r = fn_edge(u); q = np.minimum(v/.94, 1); lift = h*(1-np.clip((v-.94)/.06, 0, 1)**2)**.5; return r[0]*v*cos(u*TAU), r[1]*v*sin(u*TAU), .02+lift+(0 if ripple is None else ripple(u, v)*(1-v**8))
    return surface(fn, n, m, color, kind, close_u=True)
def alfombra_redonda(): return [disc(lambda u: (3.05, 2.1), lambda u, v, P: [(SKY, 1), (WHITE, .85*((v > .30) & (v < .36))+.85*((v > .62) & (v < .70))), (BLUE, .8*(v > .90)), (MINT, .7*(v < .30))], "wool")]
def alfombra_rayas(): return [disc(lambda u: (3.15*(1+.05*cos(u*TAU*2+.6)), 2.0*(1+.07*sin(u*TAU*3))), lambda u, v, P: [(WHITE, 1), (BLUE, .85*(np.abs(((P[:, 1]*1.05+.14*sin(P[:, 0]*1.3)) % 1)-.5) < .20)), (SAGE, .75*(np.abs(((P[:, 1]*1.05+.14*sin(P[:, 0]*1.3)+.5) % 1)-.5) < .07))], "wool")]
def alfombra_musgo():
    rng = np.random.default_rng(2); c = rng.uniform(-1, 1, (150, 2)); s = rng.uniform(.10, .26, 150); o = [disc(lambda u: (3.0*(1+.06*sin(u*TAU*4)+.03*cos(u*TAU*7)), 2.05*(1+.06*cos(u*TAU*3))), lambda u, v, P: [(LEAF, 1), (SAGE, .5+.4*sin(P[:, 0]*3)*cos(P[:, 1]*4)), (MINT, .3*v)], "wool", .14)]
    for (x, y), r in zip(c, s):
        if x*x+y*y < .80: o.append(ball((x*2.9, y*1.95, .13), (r*1.3, r*1.2, r*.62), [LEAF, SAGE, DEEP, MINT][int(r*1000) % 4], "wool", n=20, m=12))
    return o
def pot(r, h, color, squash=1.): return [lathe([(0, 0), (r*.62, 0), (r*.95, h*.35), (r*.98, h*.8), (r*.86, h), (r*.76, h), (r*.78, h*.8), (0, h*.78)], color, "ceramic")]
def helecho():
    o = pot(.95, 1.25, lambda u, v, P: [(WHITE, 1), (SKY, .75*((P[:, 2] > .28) & (P[:, 2] < .52)))]); rng = np.random.default_rng(6)
    for k in range(13):
        a = k*2.39996; reach, high = rng.uniform(.95, 1.75), rng.uniform(1.5, 2.9); T = np.linspace(0, 1, 26); path = np.c_[reach*T**1.2*math.cos(a), reach*T**1.2*math.sin(a)*.7, 1.0+high*sin(T*1.95)/1.0*.95]; o.append(tube(path, .035, DEEP, "leaf", m=8, taper=lambda t: 1-.6*t))
        for i in range(5, 26, 2):
            d = path[min(i+1, 25)]-path[i-1]; d /= np.linalg.norm(d); side = np.cross(d, [0, -.8, .6]); side /= np.linalg.norm(side); l = .46*math.sin(i/26*math.pi*.92)+.10
            for s in (1, -1): o.append(leaf(path[i], path[i]+(side*s*.86+d*.45)*l, l*.26, [LEAF, SAGE, DEEP][k % 3], .12, n=12, m=7, thick=.02))
    return o
def planta_colgante():
    # It hangs from its zero
    top = -3.1; o = [lathe([(0, top-.95), (.55, top-.9), (.95, top-.35), (.98, top), (.86, top), (.8, top-.2), (0, top-.2)], lambda u, v, P: [(MINT, 1), (WHITE, .7*(np.abs(P[:, 2]-top+.42) < .10))])]
    for k in range(3): a = k*TAU/3+.5; o.append(tube([(0, 0, 0), (.9*math.cos(a), .9*math.sin(a), top)], .025, STONE, "felt", m=8))
    rng = np.random.default_rng(3)
    for k in range(11):
        a = k*2.39996; L = rng.uniform(.8, 2.7); path = np.array([(.75*math.cos(a), .6*math.sin(a), top-.05), (1.12*math.cos(a), .9*math.sin(a), top+.12), (1.22*math.cos(a), .95*math.sin(a), top-.5*L), (1.12*math.cos(a+.2), .9*math.sin(a+.2), top-L)]); o.append(tube(path, .03, DEEP, "leaf", m=8))
        for i in range(2, 7+int(L*2)):
            t = i/(7+L*2); q = path[1]*(1-t)+path[3]*t+np.array([.12*math.cos(a), .1*math.sin(a), .12*math.sin(t*3)]); s = 1 if i % 2 else -1; o.append(leaf(q, q+np.array([s*.36, -.15, -.22]), .15, [LEAF, SAGE, DEEP][i % 3], .15, (0, -1, .3), n=14, m=9))
    return o
def cactus():
    ribs = lambda u, v: .055*cos(u*TAU*11)
    o = pot(.85, 1.0, lambda u, v, P: [(SKY, 1), (WHITE, .65*(np.abs(P[:, 2]-.42) < .09))]); green = lambda u, v, P: [(LEAF, 1), (MINT, .30+.35*cos(u*TAU*11))]
    o += [lathe([(.42, .75), (.66, 1.2), (.70, 1.9), (.56, 2.6), (.26, 2.95), (0, 3.02)], green, "leaf", wave=ribs, n=176), tube([(.55, 0, 1.7), (.98, -.05, 1.72), (1.14, -.05, 2.0), (1.14, -.05, 2.42)], .24, LEAF, "leaf", m=24, taper=lambda t: np.sqrt(np.clip(1-(np.clip(t-.4, 0, 1)/.6)**5, 0, 1))), tube([(-.55, 0, 1.35), (-.92, -.05, 1.38), (-1.05, -.05, 1.6), (-1.05, -.05, 1.9)], .21, LEAF, "leaf", m=24, taper=lambda t: np.sqrt(np.clip(1-(np.clip(t-.4, 0, 1)/.6)**5, 0, 1)))]
    for k in range(7): a = k*TAU/7; o.append(leaf((0, 0, 3.0), (.30*math.cos(a), .30*math.sin(a), 3.22), .11, BLUSH, .3, n=12, m=9, vein=WHITE))
    return o
def nenufar():
    o = [lathe([(0, 0), (.9, 0), (1.35, .35), (1.42, .72), (1.30, .74), (1.22, .55), (0, .5)], WHITE), lathe([(0, .62), (1.27, .62)], TURQ, "water", m=6)]
    for x, y, r, t in ((-.45, .1, .62, .6), (.55, .35, .46, 2.4), (.35, -.62, .34, 4.4)): o.append(surface(lambda u, v, x=x, y=y, r=r, t=t: (x+r*v*cos(t+u*TAU*.90), y+r*v*sin(t+u*TAU*.90)*.9, .66+.03*v**3), 60, 14, lambda u, v, P: [(LEAF, 1), (MINT, .25+.35*exp(-((((u*9) % 1)-.5)/.08)**2))], "leaf", thick=.03))
    for ring, (n, l, w, lift) in enumerate(((8, .52, .15, .30), (7, .42, .13, .52), (5, .28, .10, .60))):
        for k in range(n): a = k*TAU/n+ring*.4; o.append(leaf((-.38, .02, .72), (-.38+l*math.cos(a), .02+l*math.sin(a)*.9, .72+lift), w, [WHITE, "#e9e3ee", BLUSH][ring], -.3, (math.cos(a)*-1, math.sin(a)*-1, .8), n=16, m=11, vein=WHITE))
    return o+[ball((-.38, .02, .95), .09, TURQ)]
def concha():
    # A scallop standing on its hinge
    def fn(u, v): a = (u-.5)*2.5; r = 1.02*v*(1+.035*cos(a*11.5*1.0)*v); h = .30*sin(np.clip(v, 0, 1)*math.pi*.92)*(1-.25*(a/1.25)**2)+.045*cos(a*11.5)*v; return r*sin(a), -h+.10-.22*v, .05+r*cos(a)*.98
    ring = lambda u, v, P: [("#e8e6ee", 1), (BLUSH, .55*(1-v)), (SKY, .5*np.clip(sin(v*22), 0, 1)), (WHITE, .35*(cos((u-.5)*2.5*11.5) > .3))]
    return [surface(fn, 150, 50, ring, "ceramic", thick=.05), ball((0, .02, .10), (.30, .14, .11), "#e2dfe9")]
def libros(): return [rounded((0, 0, .16), (1.75, .95, .32), BLUE, .06, "felt", .05), rounded((.06, -.03, .165), (1.68, .97, .23), WHITE, .03, "wall", .05), rounded((.05, 0, .47), (1.55, .9, .28), SAGE, .06, "felt", -.09), rounded((.11, -.03, .475), (1.48, .92, .19), WHITE, .03, "wall", -.09), rounded((-.08, 0, .73), (1.3, .82, .22), PALE, .06, "felt", .12), rounded((-.03, -.03, .735), (1.24, .84, .13), WHITE, .03, "wall", .12)]
def lamina():
    o = [rounded((0, .10, .92), (1.42, .13, 1.80), WOOD, .30, "ceramic")]
    def pic(u, v): return (u-.5)*1.16, .02+0*u, .16+v*1.52
    def tint(u, v, P): w = .36+.06*sin(u*7); w2 = .22+.05*sin(u*9+2); return [(PALE, 1), (SKY, .8*v), (WHITE, 1.*(((u-.62)**2+(v*1.3-.93)**2) < .017)), (SAGE, .9*(v < w+.14+.05*sin(u*5+1))), (BLUE, 1.*(v < w)), (TURQ, .8*(v < w2))]
    p = surface(pic, 90, 90, tint, "wall"); 
    return o+[p]
def tarro():
    o = []; rng = np.random.default_rng(8); pts = [(x*.27, y*.24, .17+z*.25) for z in range(3) for x in (-1, 0, 1) for y in (-1, 0, 1)]
    for k, (x, y, z) in enumerate(pts): o.append(ball((x+rng.uniform(-.05, .05), y, z+rng.uniform(-.03, .03)), (.18, .16, .125), [STONE, SKY, WHITE, SAGE, TURQ][k*7 % 5], "stone", turn=rng.uniform(0, 3), n=24, m=14))
    return o+[lathe([(0, .0), (.50, .02), (.58, .22), (.58, 1.0), (.44, 1.22), (.44, 1.34)], PALE, "glass"), lathe([(0, 1.44), (.40, 1.44), (.47, 1.36), (.47, 1.26), (.40, 1.24)], WOOD, "ceramic"), tube([(-.6, 0, 1.1), (0, -.62, 1.08), (.6, 0, 1.1)], .001, WHITE)]
def pelota(): return [ball((0, 0, .72), .72, lambda u, v, P: [(WHITE, 1), (TURQ, 1.*(((u*6) % 1) < .5)*(abs(v-.5) < .36)), (BLUE, 1.*(v > .86))], "ceramic", n=192, m=80, turn=.5)]
def aro():
    t = np.linspace(0, TAU, 160, endpoint=False); a = .30
    o = surface(lambda u, v: ((1.02+.17*cos(v*TAU))*cos(u*TAU), .17*sin(v*TAU)+((1.02+.17*cos(v*TAU))*sin(u*TAU)+1.18)*a, 1.17+(1.02+.17*cos(v*TAU))*sin(u*TAU)), 160, 24, lambda u, v, P: [(WHITE, 1), (SAGE, 1.*(((u*8) % 1) < .5))], close_u=True, close_v=True); return [o]
def barco():
    # Folded paper: the only thing with an edge
    def fold(ps, c): return surface(lambda u, v: tuple((1-u)*(1-v)*ps[0][i]+u*(1-v)*ps[1][i]+u*v*ps[2][i]+(1-u)*v*ps[3][i] for i in range(3)), 8, 8, c, "wall", thick=.025)
    o = [fold([(-1.25, 0, .62), (1.25, 0, .62), (.68, -.34, .02), (-.68, -.34, .02)], WHITE), fold([(-1.25, 0, .62), (1.25, 0, .62), (.68, .34, .02), (-.68, .34, .02)], PALE), fold([(-.60, -.02, .50), (.60, -.02, .50), (.02, 0, 1.55), (-.02, 0, 1.55)], SKY), fold([(0, -.05, .48), (.60, -.03, .50), (.02, -.01, 1.55), (0, -.02, 1.55)], BLUE)]
    return o
def cometa():
    tip, bot, l, r = np.array([.0, .62, 2.35]), np.array([0, .0, .12]), np.array([-.82, .42, 1.55]), np.array([.82, .42, 1.55])
    def fn(u, v): a, b = u, v; q = (bot*((1-a)*(1-b))[..., None]+r*(a*(1-b))[..., None]+tip*(a*b)[..., None]+l*((1-a)*b)[..., None]); q = q+np.array([0, -.16, 0])*(sin(a*math.pi)*sin(b*math.pi))[..., None]; return q[..., 0], q[..., 1], q[..., 2]
    o = [surface(fn, 60, 60, lambda u, v, P: [(SKY, 1), (WHITE, 1.*((u > .5) == (v > .5))), (MINT, .8*((u > .5) & (v > .5)))], "wall", thick=.03), tube([bot, (.45, -.25, .06), (.95, .1, .06), (1.5, -.3, .06), (1.95, -.05, .06)], .025, STONE, "felt", m=8)]
    for x, y in ((.5, -.24), (1.0, .08), (1.52, -.28)): o += [leaf((x, y, .10), (x+.24, y-.06, .22), .08, BLUE, n=10, m=7), leaf((x, y, .10), (x-.24, y-.06, .22), .08, BLUE, n=10, m=7)]
    return o
def farolillo():
    top = -2.35; o = [tube([(0, 0, 0), (0, 0, top)], .022, STONE, "felt", m=8), lathe([(.24, top), (.62, top-.18), (.92, top-.72), (.86, top-1.25), (.40, top-1.62), (.24, top-1.66)], WHITE, "lamp", wave=lambda u, v: 0*u, m=120), lathe([(0, top+.10), (.22, top+.07), (.27, top-.03)], WOOD), lathe([(.27, top-1.62), (.24, top-1.74), (0, top-1.76)], WOOD)]
    for k in range(7): z = top-.18-k*.21; r = np.interp(-z+top, [.0, .18, .72, 1.25, 1.62], [.24, .63, .93, .87, .41]); t = np.linspace(0, TAU, 60, endpoint=False); o.append(tube(np.c_[r*cos(t), r*sin(t), z+0*t], .016, PALE, closed=True, m=6))
    return o
def guirnalda(width, y=0):
    """From one side to the other, hanging in two curves."""
    W = width/2; f = lambda t: -.35-1.05*np.abs(sin(t*TAU))**.9; T = np.linspace(0, 1, 160); o = [tube(np.c_[-W+width*T, y+0*T, f(T)], .024, STONE, "felt", m=8)]
    for k in range(1, 12): t = k/12; x, z = -W+width*t, float(f(np.array(t))); o += [lathe([(0, .0), (.10, -.02), (.11, -.12), (.09, -.16)], WOOD, at=(x, y, z), n=20, m=8), lathe([(.08, -.14), (.19, -.36), (.17, -.52), (0, -.62)], WHITE if k % 2 else MINT, "lamp", at=(x, y, z), n=28, m=20)]
    return o
