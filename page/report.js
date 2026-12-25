// The report under the simulation. Its figures start when they come near the screen.
import { chip, showDeath, simulate, calm } from "./app.js";
import { BUSES, converse } from "./lab.js";
const $ = (id) => document.getElementById(id), json = (f) => fetch(f).then((r) => r.json()), num = (n) => n.toLocaleString("en"), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const fine = matchMedia("(pointer: fine)").matches, narrow = () => innerWidth < 760, HINT = fine ? "Hover to read, drag to turn" : "Tap to read, drag sideways to turn", REPO = "https://github.com/panda-aditya/duet/blob/main/";
const A = [0.42, 0.45, 0.42], B = [0.72, 0.69, 0.63], near = (id, go) => { const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { o.disconnect(); go(); } }, { rootMargin: "500px" }); o.observe($(id)); };

/* a field of pins with a flat picture behind it for browsers without 3D */
async function field(id, shape, onPick, hint = HINT) {
  const canvas = $(id + "pins"), flat = $(id + "flat"), read = $(id + "read"); let f = null, now = shape;
  const paint = () => {
    const s = now, r = Math.min(devicePixelRatio, 2), W = flat.clientWidth, H = flat.clientHeight, g = flat.getContext("2d"), L = s.labels.some((l) => l.minor) ? 124 : 12, top = 34; flat.width = W * r; flat.height = H * r; g.scale(r, r);
    const w = (W - L - 12) / s.cols, h = (H - top - 40) / s.rows, m = s.view.height;
    for (let j = 0; j < s.rows; j++) for (let i = 0; i < s.cols; i++) { const k = j * s.cols + i, q = Math.min(1, s.height[k] / m), c = s.color[k * 3] < 0 ? [.54, .56, .52] : [...s.color.slice(k * 3, k * 3 + 3)], x = s.mask[k], a = .1 + .9 * q; g.fillStyle = `rgb(${c.map((v, n) => Math.round(255 * (v * a * (1 - x) + [1, .35, .14][n] * x))).join()})`; g.fillRect(L + i * w, top + j * h, Math.max(1, w - .6), Math.max(1, h - .6)); }
    g.font = '13px "Geist Mono",monospace'; g.textBaseline = "middle"; g.fillStyle = "#ece7dc"; for (const l of s.labels) { g.textAlign = l.minor ? "right" : "left"; g.fillText(l.text, l.minor ? L - 10 : L + l.i * w, top + (l.j + .5) * h); }
  };
  const useFlat = () => { f = null; canvas.hidden = true; $(id + "labels").hidden = true; flat.hidden = false; read.textContent = ""; paint(); addEventListener("resize", paint); };
  read.textContent = hint;
  try { const t = document.createElement("canvas"); if (!(t.getContext("webgl2") || t.getContext("webgl"))) throw 0; const { startPins } = await import("./pins.js");
    f = startPins(now, { canvas, labels: $(id + "labels"), onRead: (x) => { read.textContent = x ?? hint; }, onPick, onFail: () => { f?.stop(); useFlat(); }, reduceMotion: calm, bloom: innerWidth > 760 }); } catch { useFlat(); }
  return { set(s) { now = s; if (f) f.set(s); else paint(); } };
}

/* ---------- one program, every side ---------- */
near("program", async () => {
  const progs = await json("programs.json"), st = { key: "i2c", text: "Duet", t: 0, playing: false }; let r, f, rows, last = 0;
  const pin = (t, l) => r.pads[t] >> l & 1, holds = (t, th, l) => r.drive[t * 3 + th] >> (4 + l) & 1, who = (t, l) => (holds(t, 0, l) ? 1 : holds(t, 1, l) ? 2 : 0), SECONDS = () => Math.max(9, r.end / r.bus.per / 4);
  const shape = () => {
    const cols = narrow() ? 40 : 76, n = r.bus.lines.length, deep = n > 2 ? 3 : n > 1 ? 6 : 9, rows = n * (deep + 1) - 1, N = cols * rows, height = new Float32Array(N), color = new Float32Array(N * 3).fill(-1), mask = new Float32Array(N), per = r.bus.per / 7, from = Math.max(0, st.t - cols * per * .97);
    for (let i = 0; i < cols; i++) { const t = Math.floor(from + i * per); if (t > st.t || t >= r.n) break; for (let l = 0; l < n; l++) { const w = who(t, l), y = pin(t, l) ? 2.3 : .35; for (let d = 0; d < deep; d++) { const k = (l * (deep + 1) + d) * cols + i; height[k] = y; if (w) color.set(w === 1 ? A : B, k * 3); } } }
    const small = narrow(); return { cols, rows, height, color, mask, solid: true, quick: true, labels: r.bus.lines.map((x, l) => ({ text: x, i: -1.2, j: l * (deep + 1) + deep / 2 - .5, y: .2, minor: true })),
      view: { azimuth: small ? -.08 : -.14, elevation: small ? .95 : .85, height: 2.6, lookY: .2, fit: 1, left: small ? .15 : .07 },
      read: (i, j) => { const l = Math.floor(j / (deep + 1)), t = Math.floor(from + i * per); if (l >= n || t > st.t || t >= r.n) return null; const w = who(t, l); return `${r.bus.lines[l]} is ${pin(t, l)}, ${w ? `${w === 1 ? "A" : "B"} drives it` : "nobody drives it"}`; } };
  };
  const list = () => { const p = progs[r.bus.file]; $("lcap").textContent = `${r.bus.name}, ${p.words.length} words`; rows = p.rows.map(([label, op, note]) => { const li = el("li"), m = el("span", "m"); if (label) li.append(el("span", "lab", label + ":")); m.append(el("i", "c"), el("i", "d"), el("i", "u")); li.append(m, el("span", "", op)); if (note) li.title = note; return li; }); $("listing").replaceChildren(...rows); };
  const glyph = (v) => (v > 32 && v < 127 ? String.fromCharCode(v) : v === 32 ? "\u2423" : v.toString(16).padStart(2, "0")), heard = (k, t) => {
    const w = r.heard[k].slice(0, r.level[t * 3 + k]), ch = (x) => x.map((v) => glyph(v & 255)).join(""), out = []; const note = (x) => el("small", "", x);
    if (k === 0) return st.key === "spi" ? w.length ? [ch(w)] : [note("Listening")] : [note("Nothing. It did the talking.")]; if (!w.length) return [note("Listening")];
    if (st.key === "spi" && k === 2) return [ch(w.filter((v) => !(v & 256))), note(" from A, "), ch(w.filter((v) => v & 256)), note(" from B")];
    if (st.key === "i2c") return [note("to device 50: "), ch(w.slice(1))];
    if (st.key === "usb") { const n = st.text.length + 1; return [note("DATA0: "), ch(w.slice(1, n)), ...(w.length > n ? [note(` check ${w.slice(n).map((v) => (v & 255).toString(16).padStart(2, "0")).join(" ")}`)] : [])]; }
    return [ch(w)]; };
  let on = [], stamp = -1;
  const draw = (force) => {
    const t = Math.min(r.n - 1, Math.floor(st.t)), q = Math.floor(st.t / r.bus.per * 8); if (!force && q === stamp) return; stamp = q; f?.set(shape());
    on.forEach((x) => { x.className = ""; [...x.querySelector(".m").children].forEach((i) => i.classList.remove("on")); }); on = [];
    [0, 1, 2].forEach((k) => { const li = rows[r.pcs[t * 3 + k]]; if (!li) return; li.className = "on"; li.querySelector(".m").children[k].classList.add("on"); on.push(li); $("h" + k).replaceChildren(...heard(k, t)); });
    const box = $("listing"), li = on[0]; if (li) { const y = li.offsetTop - box.offsetTop; if (y < box.scrollTop + 24 || y > box.scrollTop + box.clientHeight - 60) box.scrollTop = y - box.clientHeight * .35; }
    const at = $("lat"); at.value = Math.round(t / r.end * 1000); at.style.setProperty("--p", at.value / 10 + "%"); at.setAttribute("aria-valuetext", `${Math.round(t / 60)} of ${Math.round(r.end / 60)} microseconds`);
    $("lgo").textContent = st.playing ? "Pause" : st.t >= r.end ? "Play again" : "Play"; $("lgo").setAttribute("aria-pressed", st.playing);
  };
  const talk = () => {
    r = converse(chip, progs, st.key, st.text); const rest = r.pads[r.n - 1]; let e = r.n; while (e > 1 && r.pads[e - 1] === rest) e--; r.end = Math.min(r.n - 1, e + r.bus.per * 2);
    const want = r.bus.hear(st.text), right = [0, 1, 2].every((k) => JSON.stringify(r.heard[k]) === JSON.stringify(want[k] ?? [])); window.duet.lab = { st, right, get r() { return r; } };
    $("lnote").textContent = `${r.bus.name} at ${r.bus.rate}. The chip needs ${num(Math.round(r.end / 60))} microseconds for this conversation. ` + { uart: "One wire, one speaker.", spi: "Data goes both ways at once: B answers with A's text backwards.", i2c: "Two wires that anyone may pull down. A speaks first, and B acknowledges every byte.", usb: "These are bare packets with their checksum, as an analyser sees them. The full USB program, with a host and a device, is 38 words." }[st.key]; list();
  };
  const step = (now) => { if (!st.playing) { last = 0; return; } const dt = last ? Math.min(.1, (now - last) / 1000) : 0; last = now; st.t = Math.min(r.end, st.t + dt * r.end / SECONDS()); if (st.t >= r.end) st.playing = false; draw(!st.playing); requestAnimationFrame(step); };
  const play = () => { if (st.playing) { st.playing = false; draw(true); return; } if (st.t >= r.end) st.t = 0; st.playing = true; last = 0; draw(true); requestAnimationFrame(step); };
  for (const [k, b] of Object.entries(BUSES)) { const x = el("button", "", b.name); x.setAttribute("aria-pressed", k === st.key); x.onclick = () => { st.key = k; [...$("buses").children].forEach((y) => y.setAttribute("aria-pressed", y === x)); st.playing = false; talk(); st.t = r.end * .42; draw(true); }; $("buses").append(x); }
  $("lgo").onclick = play; $("lat").oninput = (e) => { st.playing = false; st.t = e.target.value / 1000 * r.end; draw(true); };
  $("lstep").onclick = () => { st.playing = false; let t = Math.floor(st.t); if (t >= r.end) t = 0; const pc = r.pcs[t * 3]; while (t < r.end && r.pcs[t * 3] === pc) t++; st.t = Math.min(r.end, t + 4); draw(true); };
  $("ltext").onchange = (e) => { const v = e.target.value, ok = v.length > 0 && [...v].every((c) => c >= " " && c <= "~"); $("lerr").textContent = ok ? "" : "Use 1 to 4 plain letters, digits or signs."; if (!ok) return; st.text = v; st.playing = false; talk(); st.t = 0; play(); };
  $("ltext").onkeydown = (e) => { if (e.key === "Enter") e.target.blur(); };
  talk(); st.t = r.end * .42; f = await field("l", shape()); draw(true); let small = narrow(); addEventListener("resize", () => { if (narrow() !== small) { small = narrow(); draw(true); } });
});

/* ---------- a death at every clock ---------- */
near("understudy", async () => {
  const D = await json("deaths.json"), st = { read: true, at: 0 }; let f, m, bits, first, text;
  const lost = (list, a, z) => { let worst = 0; for (let k = 0; k < list.length; k++) { const end = list[k + 1]?.[0] ?? Infinity; if (list[k][0] < z && end > a) worst = Math.max(worst, list[k][1]); } return worst; };
  const name = (k) => (k >= first ? `\u201c${text[k - first]}\u201d` : k === 1 ? "register" : "address"), span = (b, k, per) => [b.from + (b.to - b.from) * k / per, b.from + (b.to - b.from) * (k + 1) / per].map(Math.floor);
  const shape = () => {
    const per = narrow() ? 4 : 8, count = bits.at(-1).byte + 1, cols = 9 * per + 2, rows = count * 3 - 1, N = cols * rows, height = new Float32Array(N), color = new Float32Array(N * 3).fill(-1), mask = new Float32Array(N), small = narrow();
    const cell = (i) => (i >= 8 * per + 2 ? [8, i - 8 * per - 2] : [Math.floor(i / per), i % per]);
    for (const b of bits) for (let k = 0; k < per; k++) { const [a, z] = span(b, k, per), i = b.bit * per + k + (b.bit === 8 ? 2 : 0), one = b.byte * 3 * cols + i, two = one + cols; height[one] = .12 + lost(m.alone, a, z) * .4; color.set(A, one * 3); height[two] = .12 + lost(m.duet, a, z) * .4; mask[two] = .9; }
    const at = (i, j) => { const [bit, k] = cell(i), b = bits.find((q) => q.byte === Math.floor(j / 3) && q.bit === bit); return b && bit < 9 ? [b, ...span(b, k, per)] : null; };
    return { cols, rows, height, color, mask, solid: true, labels: Array.from({ length: count }, (_, k) => ({ text: name(k), i: -1.2, j: k * 3 + .5, y: .2, minor: true })), at,
      view: { azimuth: small ? -.1 : -.22, elevation: small ? 1.08 : .98, height: 2.6, lookY: .2, fit: 1.03, left: small ? .2 : .07 },
      read: (i, j) => { const c = at(i, j); if (!c) return null; const n = lost(j % 3 ? m.duet : m.alone, c[1], c[2]); return `Dies in ${name(c[0].byte)}, ${c[0].bit === 8 ? "acknowledge" : `bit ${c[0].bit + 1}`} \u00b7 ${j % 3 ? "with" : "without"} the understudy: ${n ? `${n} ${n === 1 ? "letter" : "letters"} lost` : "nothing lost"}`; } };
  };
  let cur; const load = (read) => {
    st.read = read; m = D[read ? "read" : "write"]; text = read ? "21.5 C" : "HELLO"; first = read ? 3 : 2; bits = simulate({ read, text, dies: -1, duet: true }).bits; cur = shape(); f?.set(cur);
    $("drd").setAttribute("aria-pressed", read); $("dwr").setAttribute("aria-pressed", !read); $("dcap").textContent = `Killed at each of the ${num(m.moments)} clocks of one message`;
    $("dsum").textContent = `Height is the number of letters lost. Without the understudy, ${num(m.alone_lost)} of the ${num(m.moments)} deaths cost at least one. With it, ${m.duet_lost ? num(m.duet_lost) + " did" : "none did"}.`; st.at = bits[Math.floor(bits.length * .6)].from + 90; };
  load(true); f = await field("d", cur, (i, j) => { const c = cur.at(i, j); if (c) showDeath(st.read, Math.floor((c[1] + c[2]) / 2), j % 3 > 0); }, fine ? "Click a pin to replay that death" : "Tap a pin to replay that death");
  $("drd").onclick = () => load(true); $("dwr").onclick = () => load(false); $("dplay").onclick = () => showDeath(st.read, st.at, true); let small = narrow(); addEventListener("resize", () => { if (narrow() !== small) { small = narrow(); cur = shape(); f.set(cur); } });
});

/* ---------- the layout ---------- */
near("chip", async () => {
  const L = await json("layout.json"), N = L.cols * L.rows, die = L.mm[0] * L.mm[1] * 1e6, title = (g) => L.groups[g][0].toUpperCase() + L.groups[g].slice(1), total = new Float32Array(N), TINT = [B, [0.52, 0.45, 0.34], null, [0.45, 0.2, 0.1]]; let lit = -1, f;
  for (const g of L.fill) g.forEach((v, k) => { total[k] += v / 100; });
  const centre = (g) => { let x = 0, y = 0, s = 0; L.fill[g].forEach((v, k) => { const w = v * v; x += w * (k % L.cols); y += w * Math.floor(k / L.cols); s += w; }); return [x / s, y / s]; };
  const shape = () => {
    const height = new Float32Array(N), color = new Float32Array(N * 3).fill(-1), mask = new Float32Array(N), small = narrow();
    for (let k = 0; k < N; k++) { height[k] = total[k] * 2.6; if (lit < 0) { let g = 0; for (let q = 1; q < 4; q++) if (L.fill[q][k] > L.fill[g][k]) g = q; if (L.fill[g][k] > 22) { if (TINT[g]) color.set(TINT[g], k * 3); else mask[k] = .8; } } else { const s = total[k] ? L.fill[lit][k] / 100 / total[k] : 0; mask[k] = Math.min(1, s * 1.25); height[k] *= .45 + .75 * s; } }
    const label = (g) => { const [i, j] = centre(g); return { text: title(g), i, j, y: 3, accent: g === lit }; };
    return { cols: L.cols, rows: L.rows, height, color, mask, solid: true, labels: lit < 0 ? [0, 1, 2, 3, 8].map(label) : lit > 3 && lit < 8 ? [] : [label(lit)], view: { azimuth: small ? -.1 : -.32, elevation: small ? 1.05 : .82, height: 2.8, lookY: .2, fit: 1.05 },
      read: (i, j) => { const k = j * L.cols + i, top = L.fill.map((g, n) => [g[k], n]).sort((a, b) => b[0] - a[0])[0]; return top[0] ? `${Math.round(total[k] * 100)}% full, mostly ${L.groups[top[1]]}` : "Empty but for filler"; } };
  };
  const parts = [[-1, "The four threads", "each in its own tone"], ...L.groups.map((_, g) => [g, title(g), g === 8 ? `one block, ${(L.area[g] / die * 100).toFixed(1)}%` : `${num(L.cells[g])} cells, ${(L.area[g] / die * 100).toFixed(1)}%`])].map(([g, t, n]) => { const b = el("button", "", t); b.append(el("span", "", n)); b.setAttribute("aria-pressed", g === lit); b.onclick = () => { lit = g; parts.forEach((x) => x.setAttribute("aria-pressed", x === b)); f?.set(shape()); }; return b; });
  $("parts").append(...parts); f = await field("c", shape());
});

/* ---------- tables ---------- */
const SPEAKS = [["UART", "Consoles, GPS modules", ["uart"], "senders and a listener 3% off speed"], ["SPI", "Memory chips, displays", ["spi", "spi_fast"], "a device at 10 MHz and a controller at 7.5 MHz, in all four modes"], ["I2C", "Sensors, laptops, phones", ["i2c"], "a controller and a device that pause, refuse and start again"], ["I2C understudies", "Duet itself", ["i2c_understudy_b", "i2c_understudy_a"], "devices and controllers that lose power at many moments"], ["Modbus", "Factories, energy meters", ["modbus"], "a controller and a device, one of which falls silent in its reply"], ["CAN", "Cars", ["can"], "a node 0.1% off speed, at 125 and 250 kbit/s"], ["USB", "Keyboards, almost everything", ["usb", "usb_line"], "a host and a device, at 1.5 and 12 Mbit/s"], ["1-Wire", "Thermometers, ID tags", ["onewire"], "a controller and an ID chip"], ["PS/2", "Older keyboards", ["ps2"], "a keyboard and a computer"], ["JTAG", "Chip testing", ["jtag"], "a test port and a controller"], ["SWD", "Chip debugging", ["swd"], "a debug port and a debugger, up to 500 kHz"], ["HDLC", "Telecoms", ["hdlc"], "a node with shared flags, stuffing and aborted frames"], ["WS2812", "LED strips", ["ws2812"], "a strip, and controllers at both ends of the tolerance", 1], ["DALI", "Building lighting", ["dali"], "a node at 1,200 bit/s, and 10% off speed", 1], ["Any word length", "Shift registers", ["bits"], "a shift register, words of 1 to 8 bits at 7.5 MHz"]];
json("sizes.json").then((size) => { $("nprog").textContent = Object.keys(size).length; $("ptable").tBodies[0].append(...SPEAKS.map(([n, where, files, how, late]) => { const r = el("tr"), h = el("th", "", n), w = el("td", "num"); h.scope = "row"; if (late) h.append(el("span", "new", "written later")); files.forEach((x, k) => { const a = el("a", "", size[x]); a.href = `${REPO}fw/${x}.duet`; a.setAttribute("aria-label", `${size[x]} words: source of ${x}`); if (k) w.append(", "); w.append(a); }); r.append(h, el("td", "", where), w, el("td", "", how)); return r; })); });
const SWEEP = [["A device dies in normal use", 3843, 0, 0, "In reads, writes, on a slow bus and while it holds the clock. The controller noticed none."], ["A controller dies", 2014, 0, 64, "The bus was free again every time. In 64 the understudy flagged itself as late, where the controller died just after a clock edge."], ["A Modbus device dies in its reply", 1230, 0, 0, "The controller noticed none."], ["The device is slow to acknowledge, or refuses", 863, 0, 41, "The controller sees no error, even where it should have. In 41 the understudy reported a death that hadn't happened."], ["The device dies in a read, and nobody gave the understudy the text", 380, 161, 0, "The controller got wrong data or a refusal, as it would have without an understudy. The next message worked."], ["The device dies in a read and restarts before it ends", 380, 31, 0, "It comes back without knowing where it was, and talks over the understudy."], ["A device dies on a bus at 390 kHz", 345, 0, 125, "The controller noticed none, but the understudy flagged itself as late in 125. That is the edge of its speed."], ["A living controller pauses briefly", 162, 0, 0, "The understudy stayed out, as it should."], ["A living controller pauses for too long", 81, 18, 0, "The understudy took it for dead at 18 moments, and 3 messages were lost."], ["A living controller breaks off its message", 81, 3, 0, "The understudy stepped in at 3 moments, all in an acknowledge."]];
$("sweep").append(...SWEEP.map(([t, n, bad, flag, say]) => { const li = el("li"), l = el("div"), bar = el("div", "share"); l.append(el("b", "", t), el("span", "n", `${num(n)} moments${bad ? `, ${bad} went wrong` : ""}${flag ? `, ${flag} flagged` : ""}`)); bar.setAttribute("aria-hidden", "true"); for (const [v, c] of [[bad, ""], [flag, "flag"]]) if (v) { const i = el("i", c); i.style.width = v / n * 100 + "%"; bar.append(i); } l.append(bar); li.append(l, el("p", "", say)); return li; }));

/* the section on screen, in the header */
const links = [...document.querySelectorAll(".pills a")], seen = () => { let now = null; for (const a of links) if (document.querySelector(a.hash).getBoundingClientRect().top < innerHeight * .35) now = a; for (const a of links) if (a === now) { if (!a.hasAttribute("aria-current")) { a.setAttribute("aria-current", "true"); const p = a.parentElement; p.scrollLeft = a.offsetLeft - p.offsetLeft - 60; } } else a.removeAttribute("aria-current"); };
let due = 0; addEventListener("scroll", () => { if (!due) due = requestAnimationFrame(() => { due = 0; seen(); }); }, { passive: true }); seen();
window.duet.sweep = SWEEP;
