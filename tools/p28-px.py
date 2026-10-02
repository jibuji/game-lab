# p28-px.py — sample pixels out of a frame. The rock face's colour is a number, not a feeling: this
# prints the mean, median and spread of any box in a PNG, and can write a magnified crop next to it.
#   python p28-px.py in.png box x y w h [...]        # mean/median/percentiles of one or more boxes
#   python p28-px.py in.png --crop out.png x y w h scale
import sys
from PIL import Image

def stat(im, x, y, w, h, label):
    px = im.crop((x, y, x + w, y + h)).getdata()
    n = len(px)
    mean = [sum(p[i] for p in px) / n for i in range(3)]
    med = [sorted(p[i] for p in px)[n // 2] for i in range(3)]
    lo = [sorted(p[i] for p in px)[int(n * 0.1)] for i in range(3)]
    hi = [sorted(p[i] for p in px)[int(n * 0.9)] for i in range(3)]
    print(f"{label:28s} mean=({mean[0]:5.1f},{mean[1]:5.1f},{mean[2]:5.1f})  "
          f"med=({med[0]:3d},{med[1]:3d},{med[2]:3d})  p10=({lo[0]:3d},{lo[1]:3d},{lo[2]:3d})  p90=({hi[0]:3d},{hi[1]:3d},{hi[2]:3d})")
    return mean

a = sys.argv[1:]
im = Image.open(a[0]).convert("RGB")
if a[1:2] == ["--crop"]:
    # p28-px.py in.png --crop out.png x y w h scale
    x, y, w, h, s = (int(v) for v in a[3:8])
    im.crop((x, y, x + w, y + h)).resize((w * s, h * s), Image.NEAREST).save(a[2])
    print(a[2], (w * s, h * s))
    raise SystemExit
print(f"{a[0]}  {im.size}")
i = 1
while i < len(a):
    x, y, w, h = (int(v) for v in a[i:i + 4])
    stat(im, x, y, w, h, f"({x},{y},{w},{h})")
    i += 4
