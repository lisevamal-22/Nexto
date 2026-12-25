"""Every pose in layers that fit: tail, body, lids, gills of each side and shadow. python layers.py folder size samples threads h pose [pose ...]
Laid one over another they give back the whole render, so nothing shows where they join."""
import os, sys
import bpy, numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from PIL import Image, ImageFilter
import shape, scene

STILL = {"left", "right", "rear", "front"}  # Only for walking and for the record: one piece
def start(view, size, samples, threads): scene.scene(view, size, samples, threads)
def shot(path):
    s = bpy.context.scene; s.render.filepath = path; bpy.ops.render.render(write_still=True); a = np.asarray(Image.open(path).convert("RGBA")).astype(np.float32)/255; os.remove(path); return a
def new(p, h, tint=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); scene.build(p, h, tint)
def weights(v, lab):
    """How much of each point moves with the gills of either side."""
    w = np.where(lab[:, 0] == 2, shape.step(.0, .32, lab[:, 1]), 0); side = lab[:, 3] > 0
    return np.c_[w*side, w*~side, np.zeros(len(v))]
def save(folder, name, layer, size):
    im = Image.fromarray((np.clip(layer, 0, 1)*255+.5).astype(np.uint8), "RGBA")
    im.save(f"{folder}/{name}.png")
def around(p, size, radius, soft):
    """The surroundings of both eyes, seen from the camera in use."""
    bpy.context.view_layer.update(); mask = np.zeros((size, size), np.float32); yy, xx = np.mgrid[0:size, 0:size]; sc = bpy.context.scene
    for side in (1, -1):
        c = world_to_camera_view(sc, sc.camera, scene.head_matrix(p) @ Vector((side*.865, -1.36, 3.20))); mask = np.maximum(mask, np.clip((1-np.hypot(xx-c.x*size, yy-(1-c.y)*size)/(size*radius/6.0))/soft, 0, 1))
    return mask*mask*(3-2*mask)
def shadow(view, size, threads):
    """What a soft light from above leaves on the floor: the same on any surface."""
    s = bpy.context.scene
    for o in list(s.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
        elif o.type == "MESH": o.visible_camera = False
    s.world.node_tree.nodes["Background"].inputs[1].default_value = .55
    l = bpy.data.lights.new("top", "AREA"); l.shape = "DISK"; l.size = 7; l.energy = 900; o = bpy.data.objects.new("top", l); o.location = (0, .5, 9); s.collection.objects.link(o)
    bpy.ops.mesh.primitive_plane_add(size=40); bpy.context.object.is_shadow_catcher = True
def pose(folder, name, size, samples, threads, h):
    view, change = scene.POSES[name]; go = lambda: start(view, size, samples, threads); tmp = f"{folder}/_{name}.png"
    new(shape.pose(**change), h); go(); full = shot(tmp)
    if name in STILL: save(folder, f"{name}-body", full, size)
    else:
        new(shape.pose(**{**change, "show": 1}), h); go(); base = shot(tmp)
        body = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        for o in body: o.visible_camera = False
        v, f, lab = shape.mesh(shape.pose(**{**change, "show": 2}), h); scene.solid("tail", v, f, lab, shape.pose(**change)); tail = shot(tmp)
        new(shape.pose(**change), .02, weights); s = bpy.context.scene; go(); s.cycles.samples = 16; s.cycles.use_denoising = False; s.view_settings.view_transform = "Raw"; m = shot(tmp)
        eyes = around(shape.pose(**change), size, .46, .10)
        # Exactly what is missing from the body to be the whole render
        diff = np.clip((np.abs(full[..., :3]*full[..., 3:]-base[..., :3]*base[..., 3:]).sum(-1))*5-.10, 0, 1); out = np.clip(1-base[..., 3], 0, 1)
        for i, side in enumerate(("gills-l", "gills-r")):
            w = m[..., i]*m[..., 3]; near = np.asarray(Image.fromarray((np.clip(w*4, 0, 1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(size/90))).astype(np.float32)/255
            a = np.maximum(w, np.clip(near*1.6, 0, 1)*np.maximum(diff, out*np.clip(near*3, 0, 1))); a = np.where(m[..., 1-i] > w, np.minimum(a, w), a)
            # A soft margin over the head, so that moving it never opens a gap; never over an eye
            wide = Image.fromarray((np.clip(w*4, 0, 1)*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(size//45*2+1)).filter(ImageFilter.GaussianBlur(size/75)); a = np.maximum(a, np.asarray(wide).astype(np.float32)/255*(1-eyes))
            save(folder, f"{name}-{side}", np.dstack([full[..., :3], full[..., 3]*np.clip(a, 0, 1)]), size)
        save(folder, f"{name}-body", base, size); save(folder, f"{name}-tail", tail, size)
        if change.get("eye", 1) > .5:
            q = shape.pose(**{**change, "show": 1, "eye": 0, "lid": -.6}); new(q, h); go(); shut = shot(tmp); mask = around(q, size, .66, .34)
            save(folder, f"{name}-lids", np.dstack([shut[..., :3], shut[..., 3]*mask]), size)
    new(shape.pose(**change), .04); go(); shadow(view, size, threads); sh = shot(tmp); x = np.abs(np.linspace(-1, 1, size)); sh[..., 3] *= np.clip((1-x)/.35, 0, 1)[None]*np.clip((size-1-np.arange(size))/(size*.05), 0, 1)[:, None]; sh[..., :3] = (.10, .20, .24); save(folder, f"{name}-shadow", sh, size)
    print("DONE", name, flush=True)
if __name__ == "__main__":
    folder, size, samples, threads, h, *names = sys.argv[1:]; os.makedirs(folder, exist_ok=True)
    for n in names: pose(folder, n, int(size), int(samples), int(threads), float(h))
