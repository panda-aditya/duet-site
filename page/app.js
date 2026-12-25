// The page around the simulation. duet.js is the chip (built by sim/), pins.js the 3D field.
import createDuet from "./duet.js";
const $ = (id) => document.getElementById(id);
const lines = await fetch("listing.json").then((r) => r.json()).catch(() => []);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const chip = await createDuet();
const SECONDS = 13, HZ = 60e6;

const bytes = (name) => chip.HEAPU8.slice(chip["_" + name](), chip["_" + name]() + chip[`_${name}_n`]());
function simulate({ read, text, dies, duet }) {
  const p = chip._malloc(text.length); chip.HEAPU8.set([...text].map((c) => c.charCodeAt(0)), p);
  const n = chip._run(p, text.length, read ? 1 : 0, dies, duet ? 1 : 0); chip._free(p);
  const at = chip._pcs() >> 1, r = { n, wire: bytes("lines"), pcs: chip.HEAPU16.slice(at, at + n), acks: bytes("acks"), got: bytes("got"), kept: bytes("kept"), told: bytes("told"), status: chip._status() };
  // Cut the wire into bits: from one fall of the clock to the next, nine to a byte. Starts and stops are the
  // controller's own: a device that dies while the clock is high lets the line rise too, and that is no stop.
  const bits = []; let c = 1, d = 1, on = false, start = false, byte = -1, bit = 0, from = 0, end = n, seen = 1;
  for (let i = 0; i < n; i++) {
    const nc = r.wire[i] & 1, nd = 1 - (r.wire[i] >> 3 & 1);
    if (nc && !c) seen = r.wire[Math.min(n - 1, i + 45)] >> 1 & 1;         // the controller samples a quarter bit after the rise
    if (nc && c && d && !nd) start = true;
    else if (nc && c && !d && nd) { on = false; end = Math.min(n, i + 200); }
    else if (c && !nc) {
      if (start) { if (!on || bit) byte++; on = true; start = false; bit = 0; }
      else if (on) { bits.push({ byte, bit, from, to: i, v: seen }); if (++bit === 9) { bit = 0; byte++; } }
      from = i;
    }
    c = nc; d = nd;
  }
  r.bits = bits; r.n = end; r.rows = bits.at(-1).byte + 1;
  r.bytes = Array.from({ length: r.rows }, (_, k) => { const b = bits.filter((x) => x.byte === k); return { v: b.slice(0, 8).reduce((s, x) => s << 1 | x.v, 0), ack: b[8] && !b[8].v, from: b[0].from, end: b[7]?.to ?? n, to: b.at(-1).to }; });
  return r;
}

/* ---------- state ---------- */
const S = { read: true, text: "21.5 C", dies: -1, duet: true }, view = { t: 0, playing: false, live: false, speed: 1, real: false };
let run, field = null, flat = null, shown = -1;
const first = () => (S.read ? 3 : 2);                                    // the first byte of the text
const again = () => { run = simulate(S); shown = -1; };
const dead = () => S.dies >= 0 && view.t >= S.dies;
const glyph = (v) => (v > 31 && v < 127 ? String.fromCharCode(v) : "\u25af");
const rowName = (k) => { if (S.read ? k === 0 || k === 2 : k === 0) return S.read && k === 2 && innerWidth >= 760 ? "address, read" : "address"; if (k === 1) return "register"; const c = S.text[k - first()]; return c === " " ? "space" : `\u201c${c}\u201d`; };
const bitAt = (t) => run.bits.find((b) => t < b.to) ?? run.bits.at(-1);
const bitName = (b) => (b.bit === 8 ? "the acknowledge" : `bit ${b.bit + 1} of 8`);

/* ---------- the field: a row of the message is a byte, with a lane for each party ---------- */
const CON = [0.42, 0.45, 0.42], DEV = [0.84, 0.81, 0.75];
function shape() {
  const per = innerWidth < 760 ? 5 : 8, cols = 9 * per + 2, rows = run.rows * 4 - 1, N = cols * rows;
  const height = new Float32Array(N), color = new Float32Array(N * 3).fill(-1), mask = new Float32Array(N), T = view.t;
  for (const b of run.bits) {
    if (b.from >= T) break;
    for (let k = 0; k < per; k++) {
      const a = b.from + (b.to - b.from) * k / per, z = b.from + (b.to - b.from) * (k + 1) / per; if (a >= T) break;
      const w = run.wire[Math.floor((a + z) / 2)], i = b.bit * per + k + (b.bit === 8 ? 2 : 0);
      [w >> 3 & 1, w >> 4 & 1, w >> 5 & 1].forEach((pull, lane) => {
        const id = (b.byte * 4 + lane) * cols + i; if (!pull) return;
        height[id] = lane === 2 ? 2.9 : 2.3; if (lane < 2) color.set(lane ? DEV : CON, id * 3); else mask[id] = S.dies >= 0 && a >= S.dies ? 1 : 0.42;
      });
    }
  }
  const labels = Array.from({ length: run.rows }, (_, k) => ({ text: rowName(k), i: -1.2, j: k * 4 + 1, y: 0.2, minor: true }));
  { const b = bitAt(Math.max(0, S.dies)), x = dead(); labels.push({ text: "unplugged here", i: x ? b.bit * per + per / 2 : -999, j: b.byte * 4 + 1, y: 3.4, accent: true }); }
  return { cols, rows, height, color, mask, solid: true, labels, quick: true, light: 2,
    view: innerWidth < 760 ? { azimuth: -0.12, elevation: 1.02, turn: 1, height: 3, lookY: 0.2, fit: 1, left: 76 / innerWidth } : { azimuth: innerWidth < 1100 ? -0.2 : -0.3, elevation: innerWidth < 1100 ? 0.85 : 0.72, turn: 1, height: 3, lookY: 0.2, fit: 1.08, left: innerWidth < 1100 ? 124 / innerWidth : 0 },
    read: (i, j) => {
      const lane = j % 4, k = Math.floor(j / 4), x = i >= 8 * per + 2 ? 8 : Math.floor(i / per); if (lane === 3 || x > 8 || k >= run.rows) return null;
      const b = run.bits.find((q) => q.byte === k && q.bit === x); if (!b) return null;
      const w = run.wire[Math.floor((b.from + b.to) / 2)], who = ["Controller", "Device", "Understudy"][lane], v = w >> (3 + lane) & 1;
      return `${rowName(k)}, ${bitName(b)} \u00b7 ${who} ${v ? "holds the line at 0" : lane === 1 && S.dies >= 0 && b.from >= S.dies ? "is dead" : "lets go"}`;
    } };
}
function drawFlat() {
  const s = shape(), c = $("flat"), r = Math.min(devicePixelRatio, 2), W = c.clientWidth, H = c.clientHeight, g = c.getContext("2d"), L = 110;
  c.width = W * r; c.height = H * r; g.scale(r, r); g.font = '13px "Geist Mono",monospace'; g.textBaseline = "middle";
  const w = (W - L - 24) / s.cols, h = (H - 50) / s.rows;
  for (let j = 0; j < s.rows; j++) { if (j % 4 === 1) { g.fillStyle = "#a9a59c"; g.textAlign = "right"; g.fillText(rowName((j - 1) / 4), L - 10, 34 + (j + .5) * h); }
    if (j % 4 !== 3) for (let i = 0; i < s.cols; i++) { const id = j * s.cols + i; g.fillStyle = s.height[id] ? s.mask[id] ? s.mask[id] > .9 ? "#ff5a24" : "#7d3520" : j % 4 ? "#ece7dc" : "#8a9086" : "#171a18"; g.fillRect(L + i * w, 34 + j * h, w - 1, h - 1); } }
}

/* ---------- the wire around the playhead ---------- */
function drawScope() {
  const c = $("scope"), r = Math.min(devicePixelRatio, 2), W = c.clientWidth, H = c.clientHeight, g = c.getContext("2d"); if (!W) return;
  if (c.width !== Math.round(W * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); } g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
  const span = Math.max(900, W * 2.6), T = Math.round(view.t), from = T - span * .72, L = 46, X = (t) => L + (t - from) / span * (W - L);
  g.font = '13px "Geist Mono",monospace'; g.fillStyle = "#a9a59c"; g.textBaseline = "middle"; g.fillText("SCL", 0, 24); g.fillText("SDA", 0, 68);
  g.lineWidth = 2; const at = (t) => (t < 0 || t >= run.wire.length ? 3 : run.wire[t]);
  const step = Math.max(1, Math.floor(span / W / 1.5)); let last = [null, null];
  const colour = (w) => (w >> 1 & 1 ? "rgba(236,231,220,.42)" : w >> 4 & 1 ? "#ece7dc" : w >> 5 & 1 ? "#ff5a24" : "#8a9086");
  for (let t = Math.ceil(from / step) * step; t < T; t += step) {
    const w = at(t), x = X(t), x2 = X(Math.min(T, t + step)) + .5, y0 = w & 1 ? 12 : 36, y1 = w >> 1 & 1 ? 56 : 80;
    g.strokeStyle = "rgba(236,231,220,.42)"; g.beginPath(); if (last[0] !== null && last[0] !== y0) g.moveTo(x, last[0]), g.lineTo(x, y0); g.moveTo(x, y0); g.lineTo(x2, y0); g.stroke();
    g.strokeStyle = colour(w); g.beginPath(); if (last[1] !== null && last[1] !== y1) g.moveTo(x, last[1]), g.lineTo(x, y1); g.moveTo(x, y1); g.lineTo(x2, y1); g.stroke(); last = [y0, y1];
  }
  if (S.dies >= 0 && S.dies > from && S.dies <= T) { const x = X(S.dies); g.strokeStyle = "#ff5a24"; g.lineWidth = 1; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.setLineDash([]); }
  g.fillStyle = "#ece7dc"; g.fillRect(X(T), 4, 1.5, H - 8);
}

/* ---------- words ---------- */
const chars = (list) => { const f = document.createDocumentFragment(); for (const [t, k] of list) { const s = document.createElement("span"); s.textContent = t; if (k) s.className = k; f.append(s); } return f; };
function words() {
  const T = view.t, over = T >= run.n - 1, f = first(), gone = dead(), done = run.bytes.map((b, k) => [b, k]).filter(([b, k]) => k >= f && T >= b.end);
  const b = bitAt(T), cut = S.dies >= 0 ? bitAt(S.dies) : null, right = (x, k) => x.v === S.text.charCodeAt(k - f);
  const saved = (x) => S.dies >= 0 && x.end > S.dies;
  $("where").textContent = over ? "End of the message" : `${rowName(b.byte)}, ${bitName(b)}`;
  if (S.read) {
    $("cgot").replaceChildren(chars(done.map(([x, k]) => [glyph(x.v), right(x, k) ? saved(x) ? "u" : "" : "x"])));
    $("cnote").textContent = over ? run.got.length ? "What it read. It was given no error." : "Refused. It gave up." : "Reading the text, one bit at a time.";
    $("dgot").replaceChildren(chars([[gone ? "Unplugged" : S.text, gone ? "gone" : ""]]));
    $("dnote").textContent = gone ? `Unplugged in ${rowName(cut.byte)}, ${bitName(cut)}.` : "Plugged in, and answering.";
  } else {
    const nacks = run.bytes.filter((x) => T >= x.to && !x.ack).length;
    $("cgot").replaceChildren(chars(done.map(([x]) => [glyph(x.v), T >= x.to && !x.ack ? "x" : saved(x) ? "u" : ""])));
    $("cnote").textContent = nacks ? `${nacks} ${nacks === 1 ? "byte was" : "bytes were"} refused.` : "Every byte so far was acknowledged.";
    $("dgot").replaceChildren(chars(done.filter(([x]) => S.dies < 0 || x.end < S.dies).map(([x]) => [glyph(x.v), ""])));
    $("dnote").textContent = gone ? `Unplugged in ${rowName(cut.byte)}, ${bitName(cut)}. This is all it heard.` : "Plugged in, and storing the text.";
  }
  if (!S.duet) { $("ugot").textContent = ""; $("unote").textContent = "Switched off. The device is on its own."; $("uline").textContent = ""; }
  else {
    $("ugot").replaceChildren(chars(S.read ? [[gone ? "Speaking alone" : "Shadowing", gone ? "u" : ""]] : done.map(([x]) => [glyph(x.v), saved(x) ? "u" : ""])));
    $("ugot").style.whiteSpace = S.read ? "normal" : "";
    $("unote").textContent = over && run.status & 32 ? "It told its own host that the device had gone." : S.read ? gone ? "It sends the rest from its host's copy of the text." : "It says each 0 just after the device does." : gone ? "It acknowledges for the device, and passes on every byte." : "It acknowledges just after the device, and hears every byte.";
    $("uline").textContent = over ? "" : "Now running: " + (lines[run.pcs[Math.min(run.pcs.length - 1, Math.floor(T))]] ?? "").replace(/\s+/g, " ");
  }
  const v = $("verdict"); let say;
  if (!over) say = S.dies < 0 ? "The device is alive. Pull the plug whenever you like." : gone ? S.duet ? "The device is gone. The understudy carries on." : "The device is gone, and nobody takes over." : "";
  else if (S.dies < 0) say = "The device lived, and the message arrived. Start again and pull the plug.";
  else { const got = String.fromCharCode(...run.got), ok = S.read ? got === S.text : run.bytes.every((x) => x.ack), kept = String.fromCharCode(...run.told).slice(2);
    say = ok ? S.duet ? S.read ? "The device died. The controller read every letter and noticed nothing." : `The device died. The controller noticed nothing, and the understudy's host holds \u201c${kept}\u201d.` : "The device died after its last word, so nothing was lost."
      : S.read ? run.got.length ? "The device died, and the controller read garbage. Nothing told it so." : "The device died, and the controller was refused. It read nothing." : "The device died, and the rest of the message was refused."; }
  if (over && view.real && view.live) say += " " + view.brag;
  if (v.textContent !== say) v.textContent = say;
  const go = $("go"), alive = view.live && !over && S.dies < 0; go.textContent = view.real ? "Send it again" : alive ? "Pull the plug" : over || S.dies >= 0 ? "Start a new message" : "Start a message"; go.classList.toggle("pull", alive);
  const at = $("at"); at.value = Math.round(T / (run.n - 1) * 1000); at.style.setProperty("--p", at.value / 10 + "%"); at.setAttribute("aria-valuetext", $("where").textContent);
}

function draw(force) {
  const step = Math.floor(view.t / (run.bits[0].to - run.bits[0].from) * 4);
  if (force || step !== shown) { shown = step; if (field) field.set(shape()); else if (flat) drawFlat(); words(); }
  drawScope();
}
let last = 0;
function tick(now) {
  if (!view.playing) { last = 0; return; }
  const dt = last ? Math.min(.1, (now - last) / 1000) : 0; last = now;
  view.t = Math.min(run.n - 1, view.t + dt * (view.real ? HZ : view.speed * run.n / SECONDS));
  const over = view.t >= run.n - 1; if (over) view.playing = false;
  draw(over); requestAnimationFrame(tick);
}
const play = () => { if (!view.playing) { view.playing = true; last = 0; requestAnimationFrame(tick); } };
function restart() { S.dies = -1; again(); view.t = 0; view.live = true; facts(); draw(true); play(); }
function facts() { const s = run.n / HZ; const us = Math.round(s * 1e6), many = (Math.floor(1 / s / 100) * 100).toLocaleString("en");
  $("pace").textContent = view.real ? `This is its true speed: at 60 MHz the whole message takes ${us} microseconds.` : `It is slowed down ${(Math.round(SECONDS / s / 1000) * 1000).toLocaleString("en")} times: at 60 MHz the whole message takes ${us} microseconds.`;
  view.brag = `Real time: all of that took ${us} microseconds, less than one frame of your screen. Back to back, the chip would get through ${many} such messages a second.`; }

// in real time nobody could pull the plug by hand, so the device dies (or lives) as in the message before
const flash = () => { again(); facts(); view.live = true; view.t = 0; draw(true); play(); };
const pace = (real) => { view.real = real; press(real ? "rt" : "slo", real ? "slo" : "rt"); if (real) flash(); else replay(); };
$("slo").onclick = () => pace(false); $("rt").onclick = () => pace(true);
$("go").onclick = () => { if (view.real) flash(); else if (view.live && view.t < run.n - 1 && S.dies < 0) { S.dies = Math.floor(view.t); again(); draw(true); play(); } else restart(); };
$("at").oninput = (e) => { view.playing = false; view.live = true; view.t = e.target.value / 1000 * (run.n - 1); draw(true); };
$("at").onchange = () => { if (view.t < run.n - 1) play(); };
const press = (a, b) => { $(a).setAttribute("aria-pressed", "true"); $(b).setAttribute("aria-pressed", "false"); };
// the same death again, seen from the start of its byte
const replay = () => { if (view.real) return flash(); again(); facts(); if (S.dies >= 0) { view.t = Math.max(0, run.bytes[bitAt(S.dies).byte].from - 200); view.live = true; draw(true); play(); } else draw(true); };
$("on").onclick = () => { S.duet = true; press("on", "off"); replay(); };
$("off").onclick = () => { S.duet = false; press("off", "on"); replay(); };
const kind = (read, text) => { S.read = read; $("text").value = S.text = text; $("err").textContent = ""; $("saylab").textContent = read ? "The sensor says" : "The controller writes"; example(); };
$("rd").onclick = () => { press("rd", "wr"); kind(true, "21.5 C"); };
$("wr").onclick = () => { press("wr", "rd"); kind(false, "HELLO"); };
$("text").onchange = (e) => {
  const v = e.target.value; const ok = v.length > 0 && [...v].every((c) => c >= " " && c <= "~");
  $("err").textContent = ok ? "" : "Use 1 to 8 plain letters, digits or signs: the wire carries one byte for each."; if (!ok) return; S.text = v; if (view.real) { S.dies = -1; flash(); } else restart(); };
$("text").onkeydown = (e) => { if (e.key === "Enter") e.target.blur(); };

// the page opens on a finished message whose device died in the middle of a letter
function example() { S.dies = -1; again(); const b = run.bytes[first() + Math.min(2, S.text.length - 1)]; S.dies = Math.floor(b.from + (b.to - b.from) * .4); again(); view.playing = view.live = false; view.t = run.n - 1; facts(); draw(true); }
example();
try {
  const t = document.createElement("canvas"); if (!(t.getContext("webgl2") || t.getContext("webgl"))) throw 0;
  const { startPins } = await import("./pins.js");
  field = startPins(shape(), { canvas: $("pins"), labels: $("labels"), onRead: (x) => { $("read").textContent = x ?? (matchMedia("(pointer: fine)").matches ? "Hover to read, drag to turn" : "Tap to read, drag sideways to turn"); },
    onFail: () => { field?.stop(); field = null; useFlat(); }, reduceMotion: calm, bloom: innerWidth > 760 });
  $("read").textContent = matchMedia("(pointer: fine)").matches ? "Hover to read, drag to turn" : "Tap to read, drag sideways to turn";
} catch (e) { console.warn("3D view not available:", e); useFlat(); }
function useFlat() { flat = true; $("pins").hidden = true; $("labels").hidden = true; $("flat").hidden = false; drawFlat(); }
$("load").remove(); draw(true);
let narrow = innerWidth < 760; addEventListener("resize", () => { const n = innerWidth < 760; if (flat || n !== narrow) { narrow = n; draw(true); } else drawScope(); });
// for qa/look.mjs: deaths all through both messages, with and without the understudy, whose rows differ from the bytes and
// acknowledges the controller counted, or whose text the understudy lost
const broken = () => { const bad = []; for (const read of [true, false]) for (const duet of [true, false]) { const text = read ? "21.5 C" : "HELLO"; for (let dies = 150; dies < 15000; dies += 211) { const r = simulate({ read, text, dies, duet }); if (r.rows !== r.acks.length + r.got.length || r.bytes.some((b, k) => k < r.acks.length && b.ack !== !!r.acks[k]) || (duet && String.fromCharCode(...(read ? r.got : r.told.slice(2))) !== text)) bad.push([read, duet, dies, r.rows]); } } return bad; };
// for the report: a death there, replayed here
export function showDeath(read, clock, duet) { S.read = read; S.duet = duet; press(read ? "rd" : "wr", read ? "wr" : "rd"); press(duet ? "on" : "off", duet ? "off" : "on"); $("text").value = S.text = read ? "21.5 C" : "HELLO"; $("err").textContent = ""; $("saylab").textContent = read ? "The sensor says" : "The controller writes"; if (view.real) { view.real = false; press("slo", "rt"); } S.dies = clock; $("plug").scrollIntoView({ behavior: calm ? "auto" : "smooth" }); replay(); }
export { chip, simulate, calm };
window.duet = { S, view, get run() { return run; }, draw, broken };
