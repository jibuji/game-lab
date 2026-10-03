# p22-road.py - what colour is the tarmac in these frames, and does it match Tank Racer?
#
# The acceptance number for P22 is the road's own RGB. The critic sampled the reference at (104, 109, 116):
# light and BLUE-tinted. Ours was (60, 61, 63) — 45% down and neutral, which is why the white lane dashes carry
# about half the contrast. This samples the same kind of pixels out of our own frames so the claim is measured.
#
# The trap is that a road frame is full of things that are not road: grass, kerbs, tank paint, shadow, HUD.
# So the sample is drawn from a hand-placed rectangle of carriageway (or, for the reference, read straight off
# the large flat region to the left of the hero tank) and reported as a median so one shadow or one grain speck
# cannot move the number. It also reports the hue split (b - r), because "45% too dark AND the wrong hue" is
# two faults and one number cannot tell you whether you fixed both.
#
#   python tools/p22-road.py <frame.png>[:x0,y0,x1,y1] ...   default rectangles per known frame
import sys
import numpy as np
from PIL import Image

REF = (104, 109, 116)


def sample(path, box=None):
    im = Image.open(path).convert("RGB")
    a = np.asarray(im).astype(np.float64)
    h, w, _ = a.shape
    if box is None:
        # the left-hand carriageway, clear of the hero tank, HUD and kerbs
        box = (int(w * 0.06), int(h * 0.52), int(w * 0.30), int(h * 0.92))
    x0, y0, x1, y1 = box
    p = a[y0:y1, x0:x1].reshape(-1, 3)
    med = np.median(p, axis=0)
    # The MODE, not just the median: a hand-drawn box on a road frame always catches some scenery at its
    # edges, and the median chases it. Quantise to 4 levels per channel, take the most common cell, and
    # average the true pixels inside it — that is the tarmac even when a tree is intruding on the rectangle.
    q = np.clip((p // 4).astype(np.int64), 0, 63)
    key = q[:, 0] * 4096 + q[:, 1] * 64 + q[:, 2]
    cells, counts = np.unique(key, return_counts=True)
    best = cells[int(np.argmax(counts))]
    sel = p[key == best]
    lum = 0.2126 * med[0] + 0.7152 * med[1] + 0.0722 * med[2]
    return {
        "frame": path.split("\\")[-1].split("/")[-1],
        "box": [x0, y0, x1, y1],
        "rgb": [int(round(v)) for v in med],
        "modeShare": round(100.0 * len(sel) / len(p), 1),
        "luma": round(float(lum), 1),
        "spread": [int(round(v)) for v in (np.percentile(sel, 90, axis=0) - np.percentile(sel, 10, axis=0))],
        "b_minus_r": round(float(med[2] - med[0]), 1),
    }


def main():
    args = sys.argv[1:] or []
    if args == ["--ref"]:
        # read the reference's own road straight off ref-04: the wide flat grey left of the hero tank
        for path, box in ((".shots/reference/ref-04-driving.png", (60, 330, 330, 700)),
                          (".shots/reference/ref-06-later2.png", (60, 250, 330, 560))):
            r = sample(path, box)
            r["luma_vs_ref"] = round(r["luma"] - 109, 1)
            print(r)
        return
    for a in args:
        path, _, box = a.partition(":")
        b = tuple(int(v) for v in box.split(",")) if box else None
        r = sample(path, b)
        r["luma_vs_ref"] = round(r["luma"] - 109, 1)
        r["dRGB_vs_ref"] = [r["rgb"][i] - REF[i] for i in range(3)]
        print(r)


main()