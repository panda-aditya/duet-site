// Opens the page at each size, runs a message, pulls the plug and takes pictures. Usage: node qa/look.mjs [url]; PW = folder with playwright
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const { chromium } = createRequire(process.env.PW + "/x.js")("playwright"); const root = path.resolve(import.meta.dirname, "../page"), out = path.join(import.meta.dirname, "shots"); fs.mkdirSync(out, { recursive: true });
const type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": type[path.extname(f)] ?? "text/plain" }); r.end(e ? "" : d); }); }).listen(0);
const url = process.argv[2] ?? `http://localhost:${srv.address().port}/`, bad = []; const ok = (n, c, x = "") => { if (!c) bad.push(n); console.log(c ? "ok  " : "FAIL", n, x); };
const br = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu", ...(process.env.QA_RESOLVE ? [`--host-resolver-rules=MAP duet.adityapanda.dev ${process.env.QA_RESOLVE}`] : [])] });
const size = async ([name, w, h, touch]) => {
  const c = await br.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch && w < 1000, deviceScaleFactor: touch ? 2 : 1 }), p = await c.newPage(), errs = [];
  p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" || /not available/.test(m.text())) errs.push(m.text()); });
  await p.goto(url); await p.waitForFunction(() => window.duet && !document.getElementById("load"), null, { timeout: 30000 }); await p.waitForTimeout(2600);
  await p.evaluate(() => { duet.view.speed = 4; }); const text = (i) => p.locator("#" + i).textContent(), hit = (s) => (touch ? p.tap(s) : p.click(s)); await p.screenshot({ path: `${out}/${name}-1.png` });
  ok(name + " opens on the rescued message", (await text("cgot")) === "21.5 C", await text("verdict"));
  await hit("#go"); await p.waitForFunction(() => duet.view.t > duet.run.n * .55); await hit("#go"); await p.waitForTimeout(350);
  if (w === 1440 || w === 375) { await p.locator("#field").scrollIntoViewIfNeeded(); await p.screenshot({ path: `${out}/${name}-2.png` }); }
  const end = () => p.waitForFunction(() => duet.view.t >= duet.run.n - 1, null, { timeout: 20000 });
  await end(); ok(name + " pulled by hand, read whole", (await text("cgot")) === "21.5 C" && (await p.evaluate(() => duet.S.dies > 0)), await text("dnote"));
  await hit("#off"); await end(); await p.waitForTimeout(500); ok(name + " alone reads garbage", (await text("cgot")) !== "21.5 C", (await text("cgot")) + " | " + (await text("verdict")));
  if (w === 1440) await p.screenshot({ path: `${out}/${name}-3.png` });
  await hit("#wr"); await p.waitForTimeout(700); ok(name + " display alone is refused", /refused/.test(await text("verdict")), await text("cnote"));
  await hit("#on"); await end(); await p.waitForTimeout(500); ok(name + " display rescued", (await text("ugot")) === "HELLO", (await text("dgot")) + " | " + (await text("verdict")));
  if (w === 1440 || w === 768) await p.screenshot({ path: `${out}/${name}-4.png`, fullPage: true });
  { const d = await p.evaluate(() => duet.S.dies); await hit("#rt"); const t0 = Date.now(); await end(); const ms = Date.now() - t0; await p.waitForTimeout(300); ok(name + " real time", ms < 400 && /took \d+ microseconds/.test(await text("verdict")) && (await p.evaluate(() => duet.S.dies)) === d, `${ms} ms, ${await text("verdict")}`); if (w === 1440 || w === 375) await p.locator("#plug").screenshot({ path: `${out}/${name}-real.png` }); await hit("#go"); await end(); await hit("#slo"); await p.waitForTimeout(200); ok(name + " slowed down again", (await text("pace")).includes("slowed down") && (await p.evaluate(() => duet.view.t < duet.run.n - 1))); await end(); }
  if (w === 1440) ok("every death keeps all its rows", !(await p.evaluate(() => duet.broken())).length);
  const cut = () => p.evaluate(() => [...document.querySelectorAll(".pin-label.on")].map((e) => [e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.left < 0 || r.right > innerWidth).map(([t]) => t));
  await p.evaluate(() => scrollTo(0, 0)); const lab = await cut(); await hit("#rd"); await p.waitForTimeout(900); lab.push(...await cut()); ok(name + " no label cut off", !lab.length, lab.join(", "));
  if (w === 375 || w === 1024) await p.locator("#field").screenshot({ path: `${out}/${name}-5.png` });
  const o = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(name + " no sideways overflow", o[0] <= o[1], o.join("/")); ok(name + " no errors", !errs.length, errs.slice(0, 3).join(" | ")); await c.close();
};
const S = [["pc", 1440, 900, false], ["tablet", 768, 1024, true], ["tablet-wide", 1024, 768, true], ["phone", 375, 812, true]];
await Promise.all([[0, 1], [2, 3]].map(async (q) => { for (const i of q) await size(S[i]); }));
await br.close(); srv.close(); console.log(bad.length ? "FAILED: " + bad.join(", ") : "all passed"); process.exit(bad.length ? 1 : 0);
