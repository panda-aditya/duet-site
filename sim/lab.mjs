// Every bus with several texts: A, B and the monitor must each report exactly the bytes, with no FAULT, LATE or overflow
import fs from "node:fs"; import create from "../page/duet.js"; import { BUSES, converse } from "../page/lab.js";
const m = await create(), progs = JSON.parse(fs.readFileSync(new URL("../page/programs.json", import.meta.url))); let bad = 0, runs = 0;
for (const key of Object.keys(BUSES)) for (const t of ["Hi!", "Duet", "~", " z", "UU@", "\x7f~~", "0000"]) {
  const t0 = performance.now(), r = converse(m, progs, key, t), want = r.bus.hear(t), ok = [0, 1, 2].every((k) => JSON.stringify(r.heard[k]) === JSON.stringify(want[k] ?? [])) && r.status.every((s) => !(s & 0xe0)); runs++; bad += !ok;
  let end = r.n; while (end > 1 && r.pads[end - 1] === r.pads[r.n - 1]) end--;
  if (!ok || t === "Duet") console.log(ok ? "ok  " : "BAD ", key, JSON.stringify(t), `last change at ${end} of ${r.n}, ${(performance.now() - t0).toFixed(0)} ms`, r.status.map((s) => s.toString(16)).join(" "), ok ? "" : JSON.stringify(r.heard));
}
console.log(runs, "runs,", bad, "wrong"); process.exit(bad ? 1 : 0);
