"""The body of the axolotl as one distance field. Lengths are measured on the reference: 1 unit = 100 px of its front view.
x: its left, y: backwards, z: up. A pose only turns or slides parts; no pose touches a size."""
import numpy as np
from numba import njit
from skimage.measure import marching_cubes

POSE = dict(
    head_yaw=0., head_pitch=0., head_roll=0., head_x=0., head_y=0., head_z=0.,
    gill_l=0., gill_r=0., tail_x=0., tail_z=0., arm_l=0., arm_r=0., arm_out=0.,
    mouth=0., mouth_w=1., mouth_curve=1., eye=1., lid=0., brow=0., lie=0.,
    show=0.,  # 0 everything, 1 without gills and tail, 2 only the tail
)
KEYS = list(POSE)
def pose(**change):
    unknown = set(change) - set(KEYS); assert not unknown, unknown
    return np.array([{**POSE, **change}[k] for k in KEYS], dtype=np.float64)
IX = {k: i for i, k in enumerate(KEYS)}
EC, ES = np.cos(np.radians(31)), np.sin(np.radians(31))
NECK = np.array([0., .15, 1.75])
HY, HP, HR, HX, HYY, HZ = (IX[k] for k in ("head_yaw", "head_pitch", "head_roll", "head_x", "head_y", "head_z"))
GL, GR, TX, TZ, AL, AR, AO = (IX[k] for k in ("gill_l", "gill_r", "tail_x", "tail_z", "arm_l", "arm_r", "arm_out"))
MO, MW, MC, EY, LD, BR, LI, SH = (IX[k] for k in ("mouth", "mouth_w", "mouth_curve", "eye", "lid", "brow", "lie", "show"))

# base x, z, tip x, z, y of base, y of tip, radius at the base, radius near the tip (right hand side; mirrored)
GILLS = np.array([
    [1.10, 3.82, 1.86, 4.36, .42, .60, .20, .345],
    [1.40, 3.26, 2.24, 3.51, .46, .66, .19, .355],
    [1.36, 2.69, 2.04, 2.42, .44, .60, .18, .300],
])

@njit(cache=True, error_model="numpy")
def ell(x, y, z, a, b, c):
    k0 = np.sqrt((x/a)**2 + (y/b)**2 + (z/c)**2); k1 = np.sqrt((x/a**2)**2 + (y/b**2)**2 + (z/c**2)**2)
    return k0*(k0 - 1)/(k1 + 1e-9)
@njit(cache=True, error_model="numpy")
def smin(a, b, k):
    h = max(k - abs(a - b), 0.)/k
    return min(a, b) - h*h*h*k/6
@njit(cache=True, error_model="numpy")
def smax(a, b, k): return -smin(-a, -b, k)
@njit(cache=True, error_model="numpy")
def cone(px, py, pz, ax, ay, az, bx, by, bz, r1, r2):
    """A rounded cone between two points."""
    x, y, z = px-ax, py-ay, pz-az; dx, dy, dz = bx-ax, by-ay, bz-az; L2 = dx*dx+dy*dy+dz*dz
    rr = r1-r2; a2 = L2-rr*rr; il2 = 1/L2; t = x*dx+y*dy+z*dz; w = t-L2
    qx, qy, qz = x*L2-dx*t, y*L2-dy*t, z*L2-dz*t; x2 = qx*qx+qy*qy+qz*qz; y2 = t*t*L2; z2 = w*w*L2
    k = (1. if rr > 0 else -1.)*rr*rr*x2
    if (1. if w > 0 else -1.)*a2*z2 > k: return np.sqrt(x2+z2)*il2 - r2
    if (1. if t > 0 else -1.)*a2*y2 < k: return np.sqrt(x2+y2)*il2 - r1
    return (np.sqrt(x2*a2*il2)+t*rr)*il2 - r1
@njit(cache=True, error_model="numpy")
def blade(u, v, w, L, r1, r2): return smin(cone(u, v, w, 0., 0., 0., L*.62, 0., 0., r1, r2*.96), cone(u, v, w, L*.62, 0., 0., L*1.02, 0., 0., r2*.96, r2*.80), .16)
@njit(cache=True, error_model="numpy")
def veins(u, v, L, W, r1):
    """How raised a leaf is: one vein along it and others that leave it, one side after the other."""
    main = np.exp(-(v/(.034*(1.3-.6*u/L)))**2) * (1. if u < L*1.02 else np.exp(-((u-L*1.02)/.04)**2))
    s = L*.30; q = u - abs(v)*.95 + v*v*.9 - (0. if v > 0 else s*.5); m = (q % s) - s/2
    a = abs(v)/W; side = np.exp(-(m/.021)**2) * (1. if q > L*.12 else 0.)
    inner = min(max(-blade(u, v, 0., L, r1, W)/.10, 0.), 1.); return max(main, .50*side*(1-.3*a))*inner*inner*(3-2*inner)
@njit(cache=True, error_model="numpy")
def leaf(x, y, z, g, turn):
    """One gill in the space of the head, x already mirrored. Gives distance, position along it and height of the veins."""
    c, s = np.cos(turn), np.sin(turn)
    ax, az = g[2]-g[0], g[3]-g[1]; ax, az = ax*c - az*s, ax*s + az*c; ay = g[5]-g[4]
    L = np.sqrt(ax*ax+ay*ay+az*az); ax, ay, az = ax/L, ay/L, az/L
    dx, dy, dz = x-g[0], y-g[4], z-g[1]; u = dx*ax+dy*ay+dz*az
    nx, ny, nz = .50, -.86, .06; k = nx*ax+ny*ay+nz*az; nx, ny, nz = nx-k*ax, ny-k*ay, nz-k*az; n = np.sqrt(nx*nx+ny*ny+nz*nz); nx, ny, nz = nx/n, ny/n, nz/n
    vx, vy, vz = ay*nz-az*ny, az*nx-ax*nz, ax*ny-ay*nx
    v = dx*vx+dy*vy+dz*vz; w = dx*nx+dy*ny+dz*nz
    w += .10*(u/L)**2 - .28*v*v
    flat = 1.45 + .40*min(max(u/L, 0.), 1.)
    d = blade(u, v, w*flat, L, g[6], g[7])/(.45+.55*flat)
    return d, u/L, veins(u, v, L, g[7], g[6])
@njit(cache=True, error_model="numpy")
def to_head(x, y, z, p):
    x -= p[HX]; y -= p[HYY]+NECK[1]; z -= p[HZ]+NECK[2]
    c, s = np.cos(-p[HR]), np.sin(-p[HR]); x, z = x*c - z*s, x*s + z*c
    c, s = np.cos(-p[HP]), np.sin(-p[HP]); y, z = y*c - z*s, y*s + z*c
    c, s = np.cos(-p[HY]), np.sin(-p[HY]); x, y = x*c - y*s, x*s + y*c
    return x, y+NECK[1], z+NECK[2]
@njit(cache=True, error_model="numpy")
def skull(x, y, z):
    d = ell(x, y+.06, z-3.02, 1.62, 1.55, 1.385)
    d = smin(d, ell(x, y+.08, z-2.62, 1.64, 1.52, 1.02), .35)
    d = smin(d, ell(x, y+1.30, z-2.53, .82, .42, .34), .42)
    return d
@njit(cache=True, error_model="numpy")
def mouth_z(x, p):
    """The wavy smile: up at the corners, down, and a small peak in the middle."""
    a = min(abs(x)/(.635*p[MW]), 1.); return 2.575 + p[MC]*(.024*np.cos(min(a*2.1, 1.)*np.pi) - .024 + .085*max(0., (a-.42)/.58)**2)
@njit(cache=True, error_model="numpy")
def tail_of(X, Y, Z, p):
    # tail: a core that thins out and a leaf around it
    f = max(Y-1.4, 0.); tx = X - p[TX]*f*f*.3; tz = Z - p[TZ]*f*f*.25
    core = smin(cone(tx, Y, tz, 0., 1.25, .52, 0., 2.05, .44, .46, .22), cone(tx, Y, tz, 0., 2.05, .44, 0., 2.70, .66, .24, .17), .12)
    core = smin(core, cone(tx, Y, tz, 0., 2.70, .66, 0., 3.12, 1.02, .17, .05), .08)
    fin = smin(cone(tx*3.6, Y, tz, 0., 2.05, .46, 0., 2.72, .60, .25, .42), cone(tx*3.6, Y, tz, 0., 2.72, .60, 0., 3.16, 1.10, .42, .15), .15)/2.2
    fin2 = smin(cone(0., Y, tz, 0., 2.05, .46, 0., 2.72, .60, .25, .42), cone(0., Y, tz, 0., 2.72, .60, 0., 3.16, 1.10, .42, .15), .15)
    if core < .5 or fin < .3:
        ly = Y-2.0; m = (ly*1.0 + abs(tz-(.44+.16*ly*ly))*-.8) ; q = (m % .24)-.12
        fin -= .018*np.exp(-(q/.026)**2)*min(max(-(fin2)/.10, 0.), 1.)
    return smin(core, fin, .07), core, fin, tz
@njit(cache=True, error_model="numpy")
def tail_only(X, Y, Z, p):
    tail, core, fin, tz = tail_of(X, Y, Z, p); part, along = 1, 0.
    if fin < core + .01: part, along = 3, min(max((Y-1.9)/1.3, 0.), 1.)
    return smax(tail, -Z, .07), part, along, 0.
@njit(cache=True, error_model="numpy")
def field(x0, y0, z0, p):
    """Distance, and which part it is: 0 head, 1 body, 2 gill, 3 tail."""
    if p[SH] == 2: return tail_only(x0, y0, z0, p)
    x, y, z = to_head(x0, y0, z0, p); head = skull(x, y, z); part, along, raised = 0, 0., 0.; near = 1e3
    if head < 1.4 and p[SH] == 0:
        whole = head; turn = p[GL] if x > 0 else p[GR]; ax = abs(x)
        for i in range(3):
            d, t, h = leaf(ax, y, z, GILLS[i], turn*(1-.18*i))
            if d < .12: d -= .045*h*min(max((t+.05)/.25, 0.), 1.)
            if d < near + .02 and d < head + .02: near = d; part, along, raised = 2, t, h
            whole = min(whole, smin(head, d, .30))
        head = whole
    if head < .5:
        # sockets, with a soft rim
        ax = abs(x)
        if p[EY] > 0:
            ex, ey = ax-.865, y+1.135; ex, ey = ex*EC+ey*ES, ey*EC-ex*ES; e = ell(ex, ey, z-3.20, .338, .33, .356); head = smax(head, -e, .07)
            if p[EY] < 1:
                # upper lid: a skin just over the eye, cut by a line that can lean
                cut = 3.20 + .345 - .69*(1-p[EY]) + p[BR]*(.865-ax)
                head = smin(head, smax(ell(ex, ey, z-3.20, .342, .328, .360), cut-z + .35*(ax-.865)**2, .03), .12)
        else:
            a = min(abs(ax-.865)/.25, 1.); cz = 3.17 + p[LD]*(.085 - .16*a*a)
            head = smax(head, -(np.sqrt((z-cz)**2 + skull(x, y, z)**2 + max(0., abs(ax-.865)-.25)**2) - .046*(1-.55*a**3)), .04)
        if y < -.9:
            m = mouth_z(x, p) if p[MW] > .4 else 2.575; half = .635*p[MW]
            if p[MO] > 0:
                if p[MW] > .4:
                    q = min(abs(x)/(.52*p[MW]), 1.2); d2 = max(z-m, m - .30*p[MO]*max(0., 1-q*q)**.8 - z)
                    if abs(x) > .52*p[MW]: d2 = max(d2, abs(x)-.52*p[MW])
                else: d2 = np.sqrt((x/.82)**2 + (z-m+.13)**2) - .115*p[MO]
                s0 = skull(x, y, z); head = smax(head, -max(d2, -s0-.26), .045)
                if p[MW] > .4: head = smin(head, ell(x, y+1.33, z-m+.33*p[MO], .26*p[MW], .20, .13*p[MO]), .02)
            if abs(x) < half+.1 and p[MW] > .4:
                over = max(abs(x)-half, 0.); front = skull(x, y, z)
                r = .017*(1-.55*(abs(x)/half)**3)
                head = smax(head, -(np.sqrt((z-m)**2 + front**2 + over**2) - r), .035)
                head -= .020*np.exp(-((z-m+.085)/.075)**2)*max(0., 1-(x/.42)**2)   # lower lip
            n = np.sqrt(((ax-.145)*.85-(z-2.83)*.5)**2/.6 + (z-2.83)**2 + (skull(x, y, z)*.55)**2) - .020
            head = smax(head, -n, .03)
    X, Y, Z = x0, y0, z0; li = p[LI]
    body = ell(X, Y-.62, Z-.82, 1.22, 1.20, .98)
    body = smin(body, ell(X, Y-.16-.12*li, Z-1.55+.78*li, 1.10, .82, .80), .55)
    torso, limbs = body, 1e3
    for s, lift in ((1., p[AL]), (-1., p[AR])):
        ox = X*s
        # leg folded at the side, sole to the front
        leg = cone(ox, Y, Z, .92, .80, .52, 1.20, .02, .38, .46, .32)
        foot = ell(ox-1.275, Y+.10, Z-.425, .335, .225, .435)
        for k in (-.085, .085):
            foot = smax(foot, -(np.sqrt((ox-1.275-k)**2 + max(0., .800-Z)**2) - .012), .06)
        limbs = min(limbs, min(leg, foot)); body = smin(body, smin(leg, foot, .12), .10)
        # arm
        c, sn = np.cos(lift), np.sin(lift); ex, ey, ez = ox-.70-.18*li, Y+.10+.25*li, Z-1.42+1.02*li; ey, ez = ey*c - ez*sn, ey*sn + ez*c
        co, so = np.cos(p[AO]), np.sin(p[AO]); ex, ez = ex*co - ez*so, ex*so + ez*co
        arm = cone(ex, ey, ez, 0., 0., 0., -.06, -.48, -1.07, .31, .345)
        for k in (-.10, .10):
            arm = smax(arm, -(np.sqrt((ex+.06-k)**2 + max(0., ez+1.225)**2 + max(0., ey+.66)**2) - .015), .05)
        limbs = min(limbs, arm); body = smin(body, arm, .13)
    if p[SH] == 1:
        body = smax(body, -Z, .07)
        if body < head: part = 1
        if part == 1: raised = min(max((limbs-torso)/.16+.35, 0.), 1.)
        return smin(head, body, .13), part, along, raised
    tail, core, fin, tz = tail_of(X, Y, Z, p)
    if fin < core + .01 and fin < body and fin < head: part, along = 3, min(max((Y-1.9)/1.3, 0.), 1.)
    if part == 0 and tail < head and tail < body and fin <= core: part = 1
    body = smax(smin(body, tail, .22), -Z, .07)
    if body < head and part != 3: part = 1
    if part == 1: raised = min(max((limbs-torso)/.16+.35, 0.), 1.)
    if head < body and part == 3: part = 0
    return smin(head, body, .13), part, along, raised

@njit(cache=True, error_model="numpy")
def fill(vol, idx, ox, oy, oz, h, p):
    for n in range(idx.shape[0]):
        bi, bj, bk = idx[n]
        for i in range(bi, min(bi+8, vol.shape[0])):
            for j in range(bj, min(bj+8, vol.shape[1])):
                for k in range(bk, min(bk+8, vol.shape[2])): vol[i, j, k] = field(ox+i*h, oy+j*h, oz+k*h, p)[0]
@njit(cache=True, error_model="numpy")
def label(v, p):
    out = np.empty((v.shape[0], 6))
    for i in range(v.shape[0]):
        d, part, along, raised = field(v[i, 0], v[i, 1], v[i, 2], p); out[i, 0] = part; out[i, 1] = along; out[i, 2] = raised
        out[i, 3], out[i, 4], out[i, 5] = to_head(v[i, 0], v[i, 1], v[i, 2], p)
    return out
def mesh(p, h=.02):
    """Only the blocks near the surface are worked out finely."""
    lo, hi = np.array([-2.9, -3.1, -.1]), np.array([2.9, 3.7, 5.2]); n = (np.ceil((hi-lo)/h/8)*8).astype(int)+1
    H = h*8; c = np.zeros(tuple((n-1)//8+1)); cidx = np.array([[i, j, k] for i in range(0, c.shape[0], 8) for j in range(0, c.shape[1], 8) for k in range(0, c.shape[2], 8)])
    fill(c, cidx, *lo, H, p)
    near = np.argwhere(np.abs(c) < H*2.2)*8; vol = np.repeat(np.repeat(np.repeat(np.sign(c), 8, 0), 8, 1), 8, 2)[:n[0], :n[1], :n[2]].astype(np.float32)
    near = np.unique(np.concatenate([near+np.array([a, b, d])*-8 for a in (0, 1) for b in (0, 1) for d in (0, 1)]), axis=0); near = near[(near >= 0).all(1) & (near < n).all(1)]
    fill(vol, near, *lo, h, p)
    v, f, _, _ = marching_cubes(vol, 0.); return v*h+lo, f, label(v*h+lo, p)

def lin(hexa): c = np.array([int(hexa[i:i+2], 16) for i in (1, 3, 5)])/255; return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def step(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
C = {k: lin(v) for k, v in dict(mint="#9fd0bf", deep="#78bbaf", pale="#cfdfcf", belly="#dbe2d3", sage="#9cb79c", tip="#aeb98f", vein="#c6dac3", blush="#eaa79c", fin="#8fb79a", line="#3f6a60", lash="#17242a", inside="#8a4247", tongue="#df8f8a").items()}
def paint(v, lab, normal, p):
    part, along, raised = lab[:, 0], lab[:, 1], lab[:, 2]; q = lab[:, 3:]; m = lambda a, b, t: a*(1-t[:, None]) + b*t[:, None]
    body = m(np.tile(C["deep"], (len(v), 1)), np.tile(C["mint"], (len(v), 1)), step(.1, 1.7, v[:, 2])*.75)
    front = step(.35, -.55, v[:, 1])*step(.85, .40, np.abs(v[:, 0]))*step(1.95, 1.3, v[:, 2])*step(-.1, -.6, normal[:, 1]); body = m(body, np.tile(C["belly"], (len(v), 1)), front*step(.1, .9, raised)*.95)
    head = np.tile(C["mint"], (len(v), 1)); r = np.sqrt((q[:, 0]/1.28)**2 + ((q[:, 2]-2.72)/1.12)**2)
    head = m(head, np.tile(C["pale"], (len(v), 1)), step(1.12, .35, r)*step(-.25, -1.15, q[:, 1])*.95)
    ch = np.sqrt(((np.abs(q[:, 0])-1.19)/.31)**2 + ((q[:, 2]-2.56)/.24)**2); head = m(head, np.tile(C["blush"], (len(v), 1)), np.exp(-ch**2*1.1)*step(0, -.6, q[:, 1])*.45)
    mz = np.array([mouth_z(a, p) for a in q[:, 0]]) if p[MW] > .4 else 2.575; near = np.sqrt((q[:, 2]-mz)**2 + np.maximum(np.abs(q[:, 0])-.635*p[MW], 0)**2); ink = np.exp(-(near/.020)**2)*(q[:, 1] < -1)*.5*(p[MW] > .4)
    head = m(head, np.tile(C["line"], (len(v), 1)), ink)
    deep = np.array([skull(*a) for a in q]); ax = np.abs(q[:, 0])
    if p[MO] > 0: cave = step(-.030, -.065, deep)*(q[:, 1] < -1)*(np.abs(q[:, 2]-2.45) < .45)*(ax < .6); head = m(head, m(np.tile(C["inside"], (len(v), 1)), np.tile(C["tongue"], (len(v), 1)), step(2.44, 2.36, q[:, 2])), cave)
    if p[EY] <= 0: a = np.minimum(np.abs(ax-.865)/.25, 1); d = np.sqrt((q[:, 2]-3.17-p[LD]*(.085-.16*a*a))**2 + np.maximum(np.abs(ax-.865)-.25, 0)**2); head = m(head, np.tile(C["lash"], (len(v), 1)), step(.062, .040, d)*(q[:, 1] < -.9))
    out = np.where((part == 1)[:, None], body, head)
    # The colour of a gill starts where it leaves the head, so no edge is seen
    away = np.where(part == 2, step(.10, .55, along), 0); g = m(np.tile(C["sage"], (len(v), 1)), np.tile(C["tip"], (len(v), 1)), step(.55, 1.2, along)*.8); g = m(g, np.tile(C["vein"], (len(v), 1)), raised*.55)
    out = m(out, g, away)
    away = np.where(part == 3, step(0, .25, along), 0); out = m(out, np.tile(C["fin"], (len(v), 1)), away)
    return out
