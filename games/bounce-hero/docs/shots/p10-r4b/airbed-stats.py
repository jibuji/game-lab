#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""把 airbed-check.py 的残差列读出来，统计「除 crash 两小节外」的恒定性。
不改 airbed-check.py 的任何口径，只是对它已有的输出做二次统计。
用法: python airbed-stats.py <airbed-out.txt> [<airbed-out2.txt> ...]
"""
import re
import sys
import traceback

import numpy as np

ROW = re.compile(r"^\s*([\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+\|\s+(-?[\d.]+)\s+(-?[\d.]+)\s*$")
# airbed-check 的 t 取样是 1.00 s 步长（0.25, 1.25, 2.25 ...）；crash 在 bar4 (t=8.25) 与 bar9 (t=18.25)
CRASH_T = (8.25, 18.25)


def parse(path):
    cur, out = None, []
    for line in open(path, encoding="utf-8", errors="replace"):
        m = ROW.match(line)
        if m:
            t, code, meas, resid, fixed, resid_fixed = (float(x) for x in m.groups())
            out.append(dict(t=t, code=code, meas=meas, resid=resid, fixed=fixed, resid_fixed=resid_fixed))
    return out


def main():
    for path in sys.argv[1:]:
        rows = parse(path)
        print("=== %s ===" % path)
        for key, label in (("resid", "旧代码假设 b*4*STEP_T"), ("resid_fixed", "修正后假设 b*STEPS_BAR*STEP_T")):
            v = np.array([r[key] for r in rows])
            keep = np.array([r["t"] not in CRASH_T for r in rows])
            vc = v[keep]
            print("  %-26s 全部: mean=%+7.2f std=%5.2f min=%+7.2f max=%+7.2f"
                  % (label, v.mean(), v.std(ddof=0), v.min(), v.max()))
            print("  %-26s 去掉 crash 两点: mean=%+7.2f std=%5.2f 峰峰=%5.2f min=%+7.2f max=%+7.2f"
                  % ("", vc.mean(), vc.std(ddof=0), vc.max() - vc.min(), vc.min(), vc.max()))
        print()


if __name__ == "__main__":
    try:
        main()
        sys.exit(0)
    except Exception:
        traceback.print_exc()
        sys.exit(1)