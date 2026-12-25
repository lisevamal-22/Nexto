"""Its home: a rounded nook by the water. python home.py folder wide|tall scale samples threads what [what ...]
what: "wall:ID", an item, "front" or "sheet". Every item is lit in its place and brings its own shadow, so any mixture works."""
import json, math, os, sys
import bpy, numpy as np
from mathutils import Vector
from PIL import Image
import things as T
from plan import SIZES
from things import TAU, cos, sin, exp, surface, tube, lathe, leaf, ball, WHITE, PALE, MINT, SAGE, LEAF, DEEP, SKY, BLUE, NIGHT, TURQ, WOOD, STONE

BEDS = {"cama-cojin": T.cama_cojin, "cama-nido": T.cama_nido, "cama-hoja": T.cama_hoja}
FLOOR = {"cojin-redondo": ("cushion", T.cojin_redondo), "cojin-hoja": ("cushion", T.cojin_hoja), "cojin-gota": ("cushion", T.cojin_gota), "alfombra-redonda": ("rug", T.alfombra_redonda), "alfombra-rayas": ("rug", T.alfombra_rayas), "alfombra-musgo": ("rug", T.alfombra_musgo), "helecho": ("plant", T.helecho), "cactus": ("plant", T.cactus), "nenufar": ("plant", T.nenufar), "planta-colgante": ("hanging", T.planta_colgante), "concha": ("shelf", T.concha), "libros": ("shelf", T.libros), "lamina": ("shelf", T.lamina), "tarro": ("shelf", T.tarro), "pelota": ("toy", T.pelota), "aro": ("toy", T.aro), "barco": ("toy", T.barco), "cometa": ("toy", T.cometa), "farolillo": ("lamp", T.farolillo)}
WALLS = ["pared-crema", "pared-azul", "pared-lago", "pared-noche"]
THINGS = [f"{b}{e}" for b in BEDS for e in ("", "@front")] + list(FLOOR) + ["guirnalda"]

def nook(s, wall):
    a, b, h = s["half"], s["back"], s["high"]; hx, hz, hr, hq = s["hole"]
    # A wall that closes above and at the sides like the inside of a shell; soft ribs come up from the floor
    def shell(u, v):
        t = (u-.5)*math.pi*1.12; e = .62; p = v*math.pi/2*1.02; rib = 1+.012*cos(u*TAU*13)*sin(v*math.pi)**.5
        k = np.clip(cos(p), 0, 1)**.42; x = a*np.sign(sin(t))*abs(sin(t))**e*k*rib; y = b-(b+7.5)*(1-np.clip(cos(t), 0, 1)**.42)*.98; y = y-(1-k)*b*1.4; return x, y+.0*u, h*sin(p)**.86*(1+.0*u)
    def tint(u, v, P):
        z, x = P[:, 2], P[:, 0]; base = {"pared-crema": WHITE, "pared-azul": SKY, "pared-lago": PALE, "pared-noche": NIGHT}[wall]; up = np.clip(z/h, 0, 1); c = [(base, 1)]
        if wall == "pared-crema": c += [(MINT, .22*(1-up))]
        if wall == "pared-azul": c += [(BLUE, .50*(1-up)), (WHITE, .25*up)]
        if wall == "pared-noche": c += [("#31506b", .75*up), (SAGE, .16*(1-up))]
        if wall == "pared-lago":
            # Hills and water, painted in broad strokes
            for tone, base_z, amp, f, ph in ((SKY, .46, .055, 1.0, .4), (MINT, .36, .06, 1.35, 2.2), (SAGE, .27, .045, 1.8, .9), (BLUE, .185, .012, 3.5, 0), (TURQ, .12, .010, 4.5, 1), (SKY, .06, .008, 5, 2)): c.append((tone, np.clip((base_z+amp*sin(u*TAU*f+ph)+amp*.5*sin(u*TAU*f*2.3+ph*2)-up)/.006, 0, 1)*.9))
        return c
    w = surface(shell, 420, 260, tint, "wall", name="shell")
    w.visible_shadow = False  # The room is open at the front and its light is soft: the roof takes none away
    import bmesh; m = bmesh.new(); m.from_mesh(w.data); out = [f for f in m.faces if f.calc_center_median().y > 0 and ((f.calc_center_median().x-hx)/hr)**2+((f.calc_center_median().z-hz)/hq)**2 < 1.02]; bmesh.ops.delete(m, geom=out, context="FACES"); m.to_mesh(w.data); m.free()
    # The edge of the opening: thick, turned, paler
    from scipy.spatial import cKDTree
    P = np.empty(len(w.data.vertices)*3, np.float32); w.data.vertices.foreach_get("co", P); P = P.reshape(-1, 3); P = P[P[:, 1] > 0]; near = cKDTree(P[:, [0, 2]]); on = lambda x, z: P[near.query(np.c_[x, z], k=12)[1], 1].mean(1)
    t = np.linspace(0, TAU, 200, endpoint=False); wob = 1+.012*cos(t*3); dark = wall == "pared-noche"
    def ring(grow, r, color, m): x, z = hx+(hr+grow)*cos(t)*wob, hz+(hq+grow)*sin(t)*wob; y = on(hx+(hr+.25)*cos(t), hz+(hq+.25)*sin(t)); y = np.real(np.fft.ifft(np.fft.fft(y)*(np.abs(np.fft.fftfreq(200, 1/200)) < 5))); tube(np.c_[x, y-.08, z], r, color, "ceramic", closed=True, m=m)
    ring(.12, .33, "#8fa9bd" if dark else WHITE, 28); ring(.48, .085, "#6f8da6" if dark else MINT, 16)
    y = float(on([hx], [hz-hq-.4])[0]); leaf((hx-hr*.80, y-.35, hz-hq-.42), (hx+hr*.80, y-.35, hz-hq-.42), .60, "#8fa9bd" if dark else WHITE, 0, (0, -.12, 1), .0, WHITE, .20, "ceramic")
    # Floor: it ripples at one edge, as if the water came in
    cx, cy = (a*.98, -4.2) if s["size"][0] > s["size"][1] else (-a*1.02, -5.4)
    def ground(u, v): x, y = (u-.5)*a*2.6, -9+v*(b+9.6); r = np.hypot(x-cx, (y-cy)*1.5); near = np.clip(1-r/5.2, 0, 1)**1.3; return x, y, -.0*u+.075*near*sin(r*4.6)
    def wash(u, v, P): r = np.hypot(P[:, 0]-cx, (P[:, 1]-cy)*1.5); k = np.clip(1-r/5.2, 0, 1); return [("#e3edef", 1), (TURQ, .75*k**1.2), (WHITE, .45*np.clip(sin(r*4.6), 0, 1)*k**.6), (SKY, .18)]
    surface(ground, 520, 300, wash, "ceramic", name="floor")
    x, y, z, k = s["shelf"]; leaf((x-1.75*k, y-.15, z-.13), (x+1.75*k, y-.15, z-.13), .98*k, WOOD, 0, (0, -.05, 1), 0, WOOD, .20, "ceramic")
def camera(s, scale):
    sc = bpy.context.scene; e = math.radians(10.5); far = 34; look = Vector((0, 0, s["look"])); c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", c); d = Vector((0, -math.cos(e), math.sin(e))); o.location = look+d*far; o.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    c.sensor_fit = "HORIZONTAL"; c.sensor_width = 36; c.lens = 36*far/s["width"]; sc.collection.objects.link(o); sc.camera = o; sc.render.resolution_x, sc.render.resolution_y = (int(round(v*scale)) for v in s["size"])
def lights(s):
    def area(name, where, to, size, watts, color): l = bpy.data.lights.new(name, "AREA"); l.shape = "DISK"; l.size = size; l.energy = watts; l.color = color; o = bpy.data.objects.new(name, l); o.location = where; o.rotation_euler = (Vector(to)-Vector(where)).to_track_quat("-Z", "Y").to_euler(); bpy.context.scene.collection.objects.link(o); o.visible_glossy = name != "key"; return o
    hx, hz, hr, hq = s["hole"]; b = s["back"]
    area("key", (6.5, -13, 15), (0, 0, 2.5), 8, 1620, (1, .99, .975)); area("window", (hx, b+3.2, hz+1.6), (hx+.8, -3, 0), hr*1.7, 520, (.86, .96, 1)); area("fill", (-10, -12, 5), (0, 1, 3), 10, 260, (.80, .94, 1))
    w = bpy.data.worlds.new("w"); sc = bpy.context.scene; sc.world = w; w.use_nodes = True; n = w.node_tree.nodes["Background"]; n.inputs[0].default_value = (.88, .96, 1, 1); n.inputs[1].default_value = .22
def engine(samples, threads):
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 5; s.render.film_transparent = True; s.view_settings.view_transform = "Standard"; s.render.threads_mode = "FIXED"; s.render.threads = threads; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"
def place(objects, spot):
    e = bpy.data.objects.new("spot", None); bpy.context.scene.collection.objects.link(e); e.location = spot[:3]; e.scale = (spot[3],)*3
    for o in objects: o.parent = e
def put(s, name):
    base, _, front = name.partition("@")
    if base in BEDS: o = BEDS[base](bool(front)); place(o, s["bed"]); return o
    if base == "guirnalda": w, y, z = s["garland"]; o = T.guirnalda(w); place(o, (0, y, z, 1)); return o
    if base == "front":
        (x, y, z), side = s["leafs"]
        return [leaf((x+side*.3*k, y-k*.1, z), (x+side*dx, y-k*.1, z+dz+1), w, c, .15*side, (0, -1, .2)) for k, (dx, dz, w, c) in enumerate(((1.5, 3.0, .62, SAGE), (2.7, 2.1, .58, LEAF), (3.3, 1.0, .5, SAGE), (.4, 3.5, .5, DEEP)))]
    spot, make = FLOOR[base]; o = make(); place(o, s[spot]); return o
def shoot(path): bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)
def render(folder, which, scale, samples, threads, what):
    s = SIZES[which]; bpy.ops.wm.read_factory_settings(use_empty=True); wall = what[5:] if what.startswith("wall:") else "pared-crema"; nook(s, wall); room = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    camera(s, scale); lights(s); engine(samples, threads); path = f"{folder}/{which}-{what.replace('wall:', '')}.png"
    if what.startswith("wall:"): return shoot(path)
    if what.startswith("sheet"): # Everything together, only to look
        for i in what[6:].split(","): put(s, i)
        return shoot(path)
    for o in room: o.is_shadow_catcher = True
    if what == "front":
        for o in room: o.visible_camera = False
    if what == "nada": return shoot(path)  # How much the nook shades itself: pack.py takes it away from the rest
    made = put(s, what); bpy.context.view_layer.update()
    # Only its surroundings are worked out: it and the shadow it leaves
    from bpy_extras.object_utils import world_to_camera_view as seen
    sc = bpy.context.scene; q = np.array([seen(sc, sc.camera, o.matrix_world @ Vector(c))[:2] for o in made for c in o.bound_box]); lo, hi = q.min(0)-(.13, .10), q.max(0)+(.07, .05)
    r = sc.render; r.use_border = True; r.border_min_x, r.border_min_y = np.clip(lo, 0, 1); r.border_max_x, r.border_max_y = np.clip(hi, 0, 1)
    shoot(path)
if __name__ == "__main__":
    folder, which, scale, samples, threads, *what = sys.argv[1:]; os.makedirs(folder, exist_ok=True)
    for w in what:
        try: render(folder, which, float(scale), int(samples), int(threads), w); print("DONE", which, w, flush=True)
        except Exception as e: print("Error", which, w, repr(e), flush=True)
