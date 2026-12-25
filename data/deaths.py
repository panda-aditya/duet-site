"""data/deaths.txt as runs: from this clock on, a device that dies costs this many letters. usage: deaths.py OUT.json"""
import json, sys, pathlib
rows = sorted(tuple(map(int, l.split())) for l in open(pathlib.Path(__file__).parent / "deaths.txt")); out = {}
for read, name in ((1, "read"), (0, "write")):
    m = {}
    for duet, who in ((0, "alone"), (1, "duet")):
        s = [r[2:4] for r in rows if r[:2] == (read, duet)]; assert [c for c, _ in s] == list(range(len(s)))
        m[who] = [x for k, x in enumerate(s) if not k or s[k - 1][1] != x[1]]; m[who + "_lost"] = sum(x[1] > 0 for x in s); m["moments"] = len(s)
    out[name] = m
json.dump(out, open(sys.argv[1], "w"), separators=(",", ":")); print({k: {a: b if isinstance(b, int) else len(b) for a, b in v.items()} for k, v in out.items()})
