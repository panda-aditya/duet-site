"""The understudy's program for the simulation: its words for the chip, and the source line of every word for the page."""
import json, pathlib, re, sys
duet, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
sys.path.insert(0, str(duet / "tools"))
import duetasm
src = (duet / "fw/i2c_understudy_b.duet").read_text(encoding="utf-8")
r = duetasm.assemble(src, 0, {})
(pathlib.Path(__file__).parent / "program.h").write_text("static const unsigned short PROGRAM[] = {" + ",".join(map(str, r[0])) + "};\n")
(out / "listing.json").write_text(json.dumps([re.split(r"\s*;", x[11:])[0].split(":")[-1].strip() for x in r[2]]))
print(len(r[0]), "words")
# and the programs for sim/lab.cpp: words, and a line of listing for each
progs = {}
for n in ("uart", "spi", "i2c", "usb_line"):
    words, _, rows = duetasm.assemble((duet / f"fw/{n}.duet").read_text(encoding="utf-8"), 0, {}); out_rows = []
    for x in rows:
        code, _, note = x[11:].partition(";"); label, sep, op = code.rpartition(":")
        out_rows.append([label.strip(), re.sub(r"\s+", " ", op.strip()), note.strip()])
    progs[n] = {"words": words, "rows": out_rows}
(out / "programs.json").write_text(json.dumps(progs, separators=(",", ":")))
# every program's size, for the table of protocols
sizes = {p.stem: len(duetasm.assemble(p.read_text(encoding="utf-8"), 0, {})[0]) for p in sorted((duet / "fw").glob("*.duet"))}
(out / "sizes.json").write_text(json.dumps(sizes)); print(sizes)
