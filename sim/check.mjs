// The browser build against the native one: the same scenes must give the same bytes. Usage: node sim/check.mjs
import createDuet from "../page/duet.js";
const m = await createDuet(), get = (n) => Buffer.from(m.HEAPU8.slice(m["_" + n](), m["_" + n]() + m[`_${n}_n`]()));
const scene = (text, read, dies, duet) => { const b = Buffer.from(text), p = m._malloc(b.length); m.HEAPU8.set(b, p); const n = m._run(p, b.length, read, dies, duet); m._free(p);
  return { n, got: get("got").toString("latin1"), acks: [...get("acks")].join(""), told: get("told").toString("latin1"), kept: get("kept").toString(), status: m._status(), done: m._finished() }; };
const T = "21.5 C", W = "HELLO"; let bad = 0, t0 = performance.now(), runs = 0;
for (let d = 200; d < 15000; d += 97) { const r = scene(T, 1, d, 1); runs++; if (r.got !== T || r.acks !== "111" || !r.done || r.status & 192) { bad++; console.log("read", d, r); } }
for (let d = 200; d < 11600; d += 97) { const r = scene(W, 0, d, 1); runs++; if (r.acks !== "1111111" || r.told.slice(2) !== W || !r.done || r.status & 192) { bad++; console.log("write", d, r); } }
console.log(runs, "deaths,", bad, "noticed;", ((performance.now() - t0) / runs).toFixed(1), "ms each");
console.log("alone:", JSON.stringify(scene(T, 1, 7000, 0)), JSON.stringify(scene(W, 0, 6000, 0)));
process.exit(bad ? 1 : 0);
