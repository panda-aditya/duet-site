// The real chip, Duet's Verilog compiled by Verilator, with its pads and its SPI host port.
#pragma once
#include "Vduet.h"
#include "Vduet___024root.h"
#include "verilated.h"
#include <cstdint>
#include <cstdlib>
#include <functional>
#include <vector>
#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#include <pthread.h>
#include <sched.h>
#else
#define EMSCRIPTEN_KEEPALIVE
#endif
struct Chip {
  VerilatedContext ctx; Vduet t{&ctx}; long n = 0; uint8_t ext = 0, sink = 0; int ui = 2; std::function<void()> each;
  int pads() { return ~((t.uio_oe & ~t.uio_out) | ext | (sink & ~(t.uio_oe & t.uio_out))) & 255; }
  void reset() { t.ena = 1; t.rst_n = 0; t.uio_in = 255; t.ui_in = 2; t.clk = 0; t.eval(); clocks(5); t.rst_n = 1; clocks(5); }
  void clock() { t.clk = 1; t.eval(); t.clk = 0; t.eval(); n++; if (each) each(); t.uio_in = pads(); t.ui_in = ui; t.eval(); }
  void clocks(int k) { while (k--) clock(); }
  void pins(int v) { ui = v; t.ui_in = v; t.eval(); }
  std::vector<uint16_t> xfer(const std::vector<uint16_t>& w) {
    std::vector<uint16_t> r; pins(0); clocks(4);
    for (uint16_t x : w) {
      uint16_t v = 0;
      for (int i = 15; i >= 0; i--) { int m = (x >> i & 1) << 2; pins(m); clocks(4); v = v << 1 | (t.uo_out & 1); pins(m | 1); clocks(4); }
      r.push_back(v);
    }
    pins(0); clocks(4); pins(2); clocks(6); return r;
  }
  void write(int space, std::vector<uint16_t> w, int addr = 0) { w.insert(w.begin(), 1 << 15 | space << 12 | addr); xfer(w); }
  std::vector<uint16_t> read(int space, int k, int thread = 0) {
    std::vector<uint16_t> w(k + 2, 0); w[0] = space << 12 | thread << 10; auto r = xfer(w); return {r.begin() + 2, r.end()}; }
};
