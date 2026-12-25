"""Where everything goes, in both compositions. The renders and the app read it from here."""
import math

# size: pixels. half, back, high: the nook. hole: x, z and radii of the opening. Each place: x, y, z and size.
SIZES = {
    "wide": dict(size=(1200, 640), width=17.4, look=3.72, half=9.6, back=4.6, high=10.6, hole=(-1.9, 4.75, 3.35, 2.45), bed=(5.35, .9, 0, .98), cushion=(-5.35, -.7, 0, .98), rug=(-.9, -.55, 0, 1.02), plant=(-7.35, 1.5, 0, 1.0), hanging=(-7.2, 1.0, 8.8, .95), shelf=(5.35, 2.55, 4.75, 1.0), toy=(3.0, -2.5, 0, .84), lamp=(2.65, 1.5, 9.1, 1.0), garland=(18.4, 1.2, 8.75), leafs=((-8.9, -5.2, -1.2), 1)),
    "tall": dict(size=(640, 800), width=10.4, look=5.05, half=5.9, back=4.6, high=13.6, hole=(-1.15, 7.1, 2.75, 2.35), bed=(2.45, 1.7, 0, .86), cushion=(-3.35, -3.0, 0, .84), rug=(-.55, -.9, 0, .98), plant=(-3.75, 1.9, 0, .90), hanging=(-4.35, 1.0, 11.7, .86), shelf=(3.5, 3.3, 5.35, .92), toy=(3.0, -3.3, 0, .92), lamp=(3.25, 1.5, 11.9, .95), garland=(10.8, 1.2, 11.7), leafs=((5.9, -5.6, -2.5), -1)),
}
TILT, FAR = math.radians(10.5), 34
# Each place of the axolotl: x, y, z and size
SPOTS = {"wide": {"rug": (-1.0, -.95, 0, 1.0), "toy": (.45, -1.5, 0, 1.0), "bed": (5.35, .75, .42, .92)}, "tall": {"rug": (-.55, -1.3, 0, .94), "toy": (.45, -1.9, 0, .94), "bed": (2.45, 1.55, .38, .81)}}
# The render of the axolotl is a square of FRAME units; the app shows this window of it: left, top and side
FRAME, WINDOW, GROUND = 6.0, (.0, .42, 5.5), 3+2.42*math.cos(math.radians(6))
def project(s, p):
    """A point of the home in the image, as fractions of its width and height, and how much of the width one unit takes there."""
    x, y, z = p[0], p[1], p[2]-s["look"]; up = z*math.cos(TILT)+y*math.sin(TILT); depth = FAR+y*math.cos(TILT)-z*math.sin(TILT); k = FAR/depth/s["width"]; w, h = s["size"]
    return .5+x*k, .5-up*k*w/h, k
