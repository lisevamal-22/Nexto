# The axolotl and its home, as code

Everything in `public/art/` comes from here. Nothing is drawn by hand and nothing is brought from outside.

| File | What it holds |
|---|---|
| `shape.py` | The body, as one distance field, and its colors. A pose is a list of turns and slides: no size can be changed |
| `scene.py` | Camera, light, skin, eyes and the list of poses (`POSES`) |
| `layers.py` | Each pose in layers that fit: shadow, tail, body, lids, gills of each side |
| `plan.py` | Where each thing of the home goes, in both compositions |
| `things.py`, `home.py` | Each item, and the nook where they are |
| `views.py` | What is seen through the opening at each hour |
| `pack.py` | Cuts, sizes, WebP, and `src/components/art.json` with where each image goes |
| `luz.py` | The light behind each section, by day and at night. It only needs `numpy pillow`, takes seconds and writes to `public/art/luz` |
| `measure.py` | Measures head, eyes and gills in every pose. They must be the same |

It needs Python 3.13 with `bpy numba scikit-image scipy pillow`. The app does not: these are tools of whoever draws.

```bash
python layers.py out/pet 640 36 4 .013 calm happy excited
```

```bash
python views.py out/home && python home.py out/home wide 1.42 28 4 nada wall:pared-crema cama-cojin cama-cojin@front
```

```bash
python measure.py && python pack.py out/pet out/home ..
```

`nada` is the empty nook: `pack.py` takes its own shade away from each item. `pack.py` needs every pose and every item in those folders. Allow about 25 minutes for the poses and 50 for the home on four cores.
