# duet-site

The interactive report on [Duet](https://github.com/panda-aditya/duet), a protocol emulator chip design: https://duet.adityapanda.dev

The chip on the page is Duet's own Verilog, compiled to WebAssembly. The controller and the device around it are small models.

`page/` is published as it is, by `.github/workflows/pages.yaml`, on every push to main.

- `sim/`: the chip in the browser. `sim/build.sh ../duet` turns the Verilog into C++ (needs Verilator), `sim/wasm.sh` that into `page/duet.js` (needs
  Emscripten). `python3 sim/program.py ../duet page` makes the listings. `node sim/check.mjs` and `node sim/lab.mjs` check the result.
- `data/`: `layout.py` makes the map of the layout from the final DEF and the LEFs. `deaths.sh JOBS data/deaths.txt` kills the device at every clock
  of both messages (a few minutes on 10 cores), `deaths.py page/deaths.json` packs the result.
- `qa/`: the page in a browser at PC, tablet and phone sizes. `PW=<node_modules with playwright> node qa/look.mjs`, `node qa/report.mjs`.

Apache 2.0, as Duet.
