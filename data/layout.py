"""The finished layout as a coarse map: how much of each square is filled, and by which part of the chip.
usage: layout.py final.def OUT.json LEF..."""
import collections, json, re, sys
dfile, out, lefs = sys.argv[1], sys.argv[2], sys.argv[3:]
size = {}
for f in lefs:
    name = None
    for l in open(f, errors="replace"):
        w = l.split()
        if w[:1] == ["MACRO"]: name = w[1]
        elif name and w[:1] == ["SIZE"]: size[name] = (float(w[1]), float(w[3]))
W, H, COLS, ROWS = 1724.16, 710.64, 86, 36
GROUPS = ["thread 0", "thread 1", "thread 2", "thread 3", "queues", "shared logic", "host port", "wiring and clock buffers", "program memory"]
def group(n):
    n = n.replace("\\", ""); m = re.match(r"core\.th\[(\d)\]\.(\w+)", n)
    if m: return int(m[1]) if m[2] == "u" else 4
    if n.startswith("core.mem.sram") and "_" not in n: return 8
    if n.startswith("core.host"): return 6
    if n.startswith("core.") or re.match(r"_\d+_", n): return 5
    return 7
grid = [[0.0] * 9 for _ in range(COLS * ROWS)]; count = collections.Counter(); area = collections.Counter(); inside = False
for l in open(dfile):
    if l.startswith("COMPONENTS"): inside = True; continue
    if l.startswith("END COMPONENTS"): break
    if not (inside and l.lstrip().startswith("- ")): continue
    n, t = l.split()[1:3]
    if n.startswith("FILLER"): continue
    x, y = (int(v) / 1000 for v in re.search(r"(?:PLACED|FIXED) \( (\d+) (\d+) \)", l).groups()); w, h = size[t]
    if re.search(r"\) (E|W|FE|FW) ", l): w, h = h, w
    g = group(n); count[g] += 1; area[g] += w * h
    cw, ch = W / COLS, H / ROWS                                # shared out over the squares it covers
    for i in range(int(x / cw), min(COLS - 1, int((x + w) / cw)) + 1):
        for j in range(int(y / ch), min(ROWS - 1, int((y + h) / ch)) + 1):
            a = max(0, min(x + w, (i + 1) * cw) - max(x, i * cw)) * max(0, min(y + h, (j + 1) * ch) - max(y, j * ch))
            grid[(ROWS - 1 - j) * COLS + i][g] += a / (cw * ch)
json.dump({"cols": COLS, "rows": ROWS, "mm": [round(W / 1000, 3), round(H / 1000, 3)], "groups": GROUPS, "cells": [count[g] for g in range(9)], "area": [round(area[g]) for g in range(9)],
           "fill": [[round(100 * c[g]) for c in grid] for g in range(9)]}, open(out, "w"), separators=(",", ":"))
print({GROUPS[g]: (count[g], round(area[g])) for g in range(9)}, sum(count.values()), "worst square", max(map(sum, grid)))
