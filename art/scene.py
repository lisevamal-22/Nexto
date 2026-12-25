"""Turns a pose into an image. Run with Blender as a module: python scene.py out.png view size samples threads [pose=value ...]"""
import sys, math, time
import bpy, numpy as np
from mathutils import Vector
import shape

VIEWS = {"front": (0, 4), "three": (22, 6), "left": (90, 3), "right": (-90, 3), "rear": (180, 5)}
TAIL = dict(tail_x=-1.1, tail_z=.5)
# Only turns, slides, lids and mouth: never a size
POSES = {
    "calm": ("22,6", dict(**TAIL)),
    "happy": ("18,6", dict(mouth=.42, mouth_curve=1.6, head_roll=-.07, head_pitch=-.05, gill_l=.06, gill_r=.06, tail_x=-1.2, tail_z=.9)),
    "excited": ("20,6", dict(mouth=.75, mouth_curve=1.3, arm_l=1.0, arm_r=1.0, arm_out=.25, head_pitch=-.07, gill_l=.12, gill_r=.12, tail_x=-1.1, tail_z=1.3)),
    "curious": ("20,6", dict(head_roll=.16, head_yaw=.10, mouth=.9, mouth_w=.25, tail_x=-1.0, tail_z=.9)),
    "drowsy": ("22,6", dict(eye=.60, brow=.10, head_pitch=.12, head_roll=.09, gill_l=-.12, gill_r=-.12, **TAIL)),
    "asleep": ("24,8", dict(lie=1., eye=0, lid=-1, mouth_curve=1.1, head_z=-1.52, head_y=-.62, head_roll=.05, arm_l=1.15, arm_r=1.15, gill_l=-.14, gill_r=-.14, tail_x=-1.9, tail_z=-.25)),
    "surprised": ("20,6", dict(mouth=1.25, mouth_w=.25, head_pitch=-.05, gill_l=.18, gill_r=.18, arm_l=.35, arm_r=.35, tail_x=-1.0, tail_z=1.1)),
    "with_you": ("22,6", dict(mouth_curve=1.7, head_pitch=.07, head_roll=.09, arm_l=.75, arm_out=-.05, **TAIL)),
    "celebrating": ("16,6", dict(eye=0, lid=1, mouth=1, arm_l=1.75, arm_r=1.75, arm_out=-1.0, head_pitch=-.06, gill_l=.12, gill_r=.12, tail_x=-1.2, tail_z=1.3)),
    "playful": ("22,6", dict(mouth=.7, mouth_curve=1.4, head_roll=-.20, head_yaw=-.18, head_pitch=.06, arm_l=1.25, tail_x=-1.7, tail_z=1.2)),
    "focused": ("9,5", dict(mouth_curve=.6, tail_x=-1.6, tail_z=.6)),
    "left": ("-74,5", dict(mouth_curve=1.2, tail_z=.4)), "right": ("74,5", dict(mouth_curve=1.2, tail_z=.4)),
    "front": ("0,4", {}), "rear": ("180,5", {}),
}
def nodes(kind, **inputs):
    m = bpy.data.materials.new(kind); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    for k, v in inputs.items(): b.inputs[k.replace("_", " ")].default_value = v
    return m, b
def skin():
    m, b = nodes("skin", Roughness=.52, Subsurface_Weight=.35, Subsurface_Scale=.16, Specular_IOR_Level=.32); b.inputs["Subsurface Radius"].default_value = (.8, 1., .9)
    a = m.node_tree.nodes.new("ShaderNodeVertexColor"); a.layer_name = "tint"; m.node_tree.links.new(a.outputs["Color"], b.inputs["Base Color"]); return m
def flat():
    m = bpy.data.materials.new("flat"); m.use_nodes = True; t = m.node_tree; a = t.nodes.new("ShaderNodeVertexColor"); a.layer_name = "tint"; e = t.nodes.new("ShaderNodeEmission")
    t.links.new(a.outputs["Color"], e.inputs["Color"]); t.links.new(e.outputs[0], t.nodes["Material Output"].inputs["Surface"]); return m
def eye():
    m, b = nodes("eye", Roughness=.11, Specular_IOR_Level=.55, Coat_Weight=.6, Coat_Roughness=.03); t = m.node_tree; n = t.nodes; l = t.links
    # Almost black, bluer above, with a faint lighter ring below
    geo = n.new("ShaderNodeTexCoord"); sep = n.new("ShaderNodeSeparateXYZ"); l.new(geo.outputs["Object"], sep.inputs[0])
    ramp = n.new("ShaderNodeValToRGB"); mr = n.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = -1; l.new(sep.outputs["Z"], mr.inputs["Value"]); l.new(mr.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements; e[0].position = .04; e[0].color = (.12, .16, .13, 1); e[1].position = .34; e[1].color = (.004, .006, .008, 1); x = e.new(.75); x.color = (.008, .014, .032, 1)
    l.new(ramp.outputs[0], b.inputs["Base Color"]); return m
def add(name, v, f, tint=None, mat=None):
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set("co", np.asarray(v, np.float32).ravel())
    me.loops.add(len(f)*3); me.loops.foreach_set("vertex_index", np.asarray(f, np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set("loop_start", np.arange(0, len(f)*3, 3, dtype=np.int32))
    me.update(calc_edges=True); me.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
    if tint is not None: a = me.color_attributes.new("tint", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.c_[tint, np.ones(len(tint))].astype(np.float32).ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o
def light(name, where, to, size, watts, color, spread=math.pi):
    l = bpy.data.lights.new(name, "AREA"); l.shape = "DISK"; l.size = size; l.energy = watts; l.color = color; l.spread = spread; o = bpy.data.objects.new(name, l); o.location = where
    o.rotation_euler = (Vector(to)-Vector(where)).to_track_quat("-Z", "Y").to_euler(); bpy.context.scene.collection.objects.link(o); o.visible_glossy = name == "glint"; o.visible_diffuse = name != "glint"; return o
def head_matrix(p):
    from mathutils import Matrix
    i = shape.IX; t = Matrix.Translation(Vector((p[i["head_x"]], p[i["head_y"]], p[i["head_z"]])) + Vector(shape.NECK))
    return t @ Matrix.Rotation(-p[i["head_roll"]], 4, "Y") @ Matrix.Rotation(p[i["head_pitch"]], 4, "X") @ Matrix.Rotation(p[i["head_yaw"]], 4, "Z") @ Matrix.Translation(-Vector(shape.NECK))
def solid(name, v, f, lab, p, tint=None):
    me = add(name, v, f); n = np.empty(len(v)*3, np.float32); me.data.vertices.foreach_get("normal", n); n = n.reshape(-1, 3)
    if (n*(v-v.mean(0))).sum(1).mean() < 0: f = f[:, ::-1]; n = -n
    bpy.data.objects.remove(me); add(name, v, f, shape.paint(v, lab, n, p) if tint is None else tint(v, lab), skin() if tint is None else flat())
def build(p, h, tint=None):
    solid("body", *shape.mesh(p, h), p, tint)
    if tint: return
    from mathutils import Matrix
    for s in (1, -1) if p[shape.IX["eye"]] > 0 else ():
        bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=64); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(bpy.data.materials.get("eye") or eye())
        o.matrix_world = head_matrix(p) @ Matrix.Translation((s*.865, -1.135, 3.20)) @ Matrix.Rotation(s*math.radians(31), 4, "Z") @ Matrix.Diagonal((.327, .31, .345, 1))
def scene(view, size, samples, threads, frame=(6.0, 2.42)):
    s = bpy.context.scene; az, el = VIEWS[view] if view in VIEWS else tuple(map(float, view.split(","))); a, e = math.radians(az), math.radians(el)
    look = Vector((0, .35 if view != "left" and view != "right" else .75, frame[1])); far = 24; d = Vector((-math.sin(a)*math.cos(e), -math.cos(a)*math.cos(e), math.sin(e)))
    c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", c); o.location = look + d*far; o.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler(); c.sensor_width = 36; c.lens = 36*far/frame[0]; s.collection.objects.link(o); s.camera = o
    # The light goes with the camera: the same in every image
    right, up = Vector((math.cos(a), -math.sin(a), 0)), Vector((0, 0, 1)); fwd = Vector((d.x, d.y, 0)).normalized(); at = lambda r, u, f: look + right*r + up*u + fwd*f
    light("key", at(4.2, 5.6, 6.5), look, 5.6, 600, (1, .985, .955)); light("glint", at(4.4, 6.0, 8.5), look, 8.5, 1500, (1, 1, 1)); light("fill", at(-7.5, 1.5, 5), look, 6, 175, (.62, .86, 1)); light("rim", at(-3, 5.5, -7), look, 4, 170, (.86, 1, .97))
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; b = w.node_tree.nodes["Background"]; b.inputs[0].default_value = (.86, .95, 1, 1); b.inputs[1].default_value = .32
    s.render.engine = "CYCLES"; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.render.film_transparent = True; s.view_settings.view_transform = "Standard"
    s.render.threads_mode = "FIXED"; s.render.threads = threads; s.render.resolution_x = s.render.resolution_y = size; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"
def ground():
    """Only the shadow of the main light falls on it."""
    s = bpy.context.scene; animal = bpy.data.collections.new("animal"); s.collection.children.link(animal)
    for o in [o for o in s.objects if o.type == "MESH"]: animal.objects.link(o)
    for n in ("rim", "fill", "glint"): bpy.data.objects[n].light_linking.receiver_collection = animal
    bpy.ops.mesh.primitive_plane_add(size=40); bpy.context.object.is_shadow_catcher = True
if __name__ == "__main__":
    out, views, size, samples, threads, h, *rest = sys.argv[1:]; p = shape.pose(**{k: float(v) for k, v in (r.split("=") for r in rest)})
    for view in views.split(";"):
        t = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); build(p, float(h)); t1 = time.time(); scene(view, int(size), int(samples), int(threads)); ground()
        bpy.context.scene.render.filepath = out.replace("%", view); bpy.ops.render.render(write_still=True); print("SEG", view, round(t1-t, 1), round(time.time()-t1, 1), flush=True)
