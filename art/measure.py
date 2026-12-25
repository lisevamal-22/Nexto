"""Head, eyes and gills measured on the surface of every pose. A pose turns them; it must not change them more than 3 %."""
import numpy as np
import scene, shape

def sizes(p):
    v, _, lab = shape.mesh(p, .04); q = lab[:, 3:]; head, gill = lab[:, 0] == 0, (lab[:, 0] == 2) & (lab[:, 1] > .3); c = q[head & (q[:, 2] > 2.7)]; out = {"head wide": np.ptp(c[:, 0]), "head high": c[:, 2].max()-shape.NECK[2]}
    for side in (1, -1):
        g = q[gill & (q[:, 0]*side > 0)]
        for i, (bx, bz, *_, by, _t, _r, _s) in enumerate(shape.GILLS): own = g[np.argmin([np.linalg.norm(g-np.array([side*b[0], b[4], b[1]]), axis=1)-b[7] for b in shape.GILLS], axis=0) == i]; out[f"gill {i+1} {'left' if side > 0 else 'right'}"] = np.linalg.norm(own-np.array([side*bx, by, bz]), axis=1).max()
    return out
if __name__ == "__main__":
    base = sizes(shape.pose()); worst = 0
    for name, (_, change) in scene.POSES.items():
        now = sizes(shape.pose(**change)); far = max(((abs(now[k]/base[k]-1), k) for k in base)); worst = max(worst, far[0]); print(f"{name:12} {far[0]*100:4.1f} %  {far[1]}")
    print({k: round(float(v), 2) for k, v in base.items()}); assert worst < .03, worst
