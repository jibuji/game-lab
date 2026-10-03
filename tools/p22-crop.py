# p22-crop.py - the tank, cropped the way the critic cropped the reference, so the two can be looked at side
# by side instead of described. crop-tank-ref04.png is ref-04-driving.png region (410,305)-(965,695) blown up
# 2x; this takes the same region out of any frame, scaled by the same factor, so a crop of ours and the
# critic's crop are the same picture at the same size.
#
#   python tools/p22-crop.py <frame.png> <x0> <y0> <x1> <y1> <out.png> [scale]
import sys
from PIL import Image

REF_REGION = (410, 305, 965, 695)   # ref-04-driving.png -> crop-tank-ref04.png, 2x

if len(sys.argv) < 7:
    im = Image.open(".shots/reference/ref-04-driving.png")
    x0, y0, x1, y1 = REF_REGION
    im.crop((x0, y0, x1, y1)).resize(((x1 - x0) * 2, (y1 - y0) * 2), Image.NEAREST).save(".shots/p22-ref-region.png")
    print("wrote .shots/p22-ref-region.png")
    raise SystemExit

src, x0, y0, x1, y1, out = sys.argv[1:7]
scale = float(sys.argv[7]) if len(sys.argv) > 7 else 2.0
im = Image.open(src).crop((int(x0), int(y0), int(x1), int(y1)))
im.resize((int(im.width * scale), int(im.height * scale)), Image.NEAREST).save(out)
print("wrote", out, im.size, "x", scale)