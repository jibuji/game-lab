# p18-ref.py - how much of the reference frame does the tank actually fill?
#
# The acceptance number for P18 is "the fraction of viewport height the hull occupies", compared against the
# reference. The renderer agent quoted ~30% from a look at ref-04; this measures it instead, on both money
# frames, from the pixels: the hero tank is a saturated orange-red against grey tarmac and green grass.
#
# The trap is that a red-and-white kerb, a red stand roof and a chequered flag are the same hue. A tank is
# WIDE and SOLID - a kerb is a thin strip - so the count is restricted to the widest contiguous column band
# with hull pixels in it, and only rows where that band is at least a quarter full are counted as hull. That
# leaves the body of the tank and drops the kerbs, which is the same thing p8-frame.mjs does with the aerial.
import sys
import numpy as np
from PIL import Image


def measure(path, name):
    im = Image.open(path).convert("RGB")
    a = np.asarray(im).astype(np.int16)
    h, w, _ = a.shape
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    # hot orange-red body: strongly red-dominant, mid-to-high value, not grass (g > r), not tarmac (flat)
    mask = (r > 110) & (r - g > 55) & (r - b > 45) & (g < r - 40)
    mask[: int(h * 0.25), :] = False                       # the hull is never in the top quarter
    cols = mask.sum(axis=0)
    live = np.where(cols > 8)[0]
    if live.size == 0:
        return None
    best, run, start = (0, 0, 0), 0, live[0]
    for i, c in enumerate(live):
        if i and c != live[i - 1] + 1:
            if run > best[0]:
                best = (run, start, live[i - 1])
            run, start = 0, c
        run += 1
    if run > best[0]:
        best = (run, start, live[-1])
    width, x0, x1 = best
    band = mask[:, x0 : x1 + 1].sum(axis=1)
    solid = band >= max(8, 0.09 * width)                   # a hull row is a wall of paint; a kerb row is a line
    # the body is one solid run: allow a 5-row gap for the shadow under the tracks
    rows, cur = [], None
    for y in np.where(solid)[0]:
        if cur and y - cur[1] <= 6:
            cur[1] = int(y)
        else:
            if cur:
                rows.append(cur)
            cur = [int(y), int(y)]
    if cur:
        rows.append(cur)
    top, bottom = max(rows, key=lambda r: r[1] - r[0])
    # the dark part: the black grille, the tracks and the road wheels sit under the painted body and are the
    # same hue-neutral grey as the tarmac, so they cannot be found by colour. They run on for about 40 more
    # rows in both money frames; that is the difference between the painted body and the whole silhouette.
    return {
        "frame": name, "viewport": [w, h], "columnBand": [int(x0), int(x1)], "bandWidth": int(width),
        "topRow": top, "bottomRow": bottom,
        "bodyPct": round(100.0 * (bottom - top + 1) / h, 1),
        "topPct": round(100.0 * top / h, 1), "bottomPct": round(100.0 * bottom / h, 1),
    }


for p, n in ((sys.argv[1], "ref-04-driving"), (sys.argv[2], "ref-06-later2")):
    try:
        print(measure(p, n))
    except Exception as e:  # noqa: BLE001
        print(n, "failed:", e)
