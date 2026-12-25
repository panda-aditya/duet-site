// One program, three parties: threads 0 (A), 1 (B) and 2 (a monitor) of the real chip run the same words on the same lines,
// with nothing else around. Set up over the host port, the way Duet's test/test.py does it in its *_all_roles tests.
#include "bench.h"
struct Lab { std::vector<uint8_t> pads; std::vector<uint16_t> pcs, drive, heard; std::vector<uint8_t> level; uint16_t status[3]; } L;
// setup: for each thread role, line map, d1, d2, d3, k, od. sink: lines with a resistor to ground instead of to 3.3 V
extern "C" EMSCRIPTEN_KEEPALIVE int lab(const uint16_t* prog, int words, const uint16_t* setup, const uint16_t* a, int na, const uint16_t* b, int nb, int sink, int clocks) {
  Chip c; L = {}; c.sink = sink; c.reset();
  c.write(0, std::vector<uint16_t>(prog, prog + words));
  for (int t : {1, 2, 0}) {
    const uint16_t* s = setup + 7 * t; int th = t << 10;
    c.write(1, {0}, th); c.write(1, {0, s[1], s[2], s[3], s[4], s[5]}, th | 1); c.write(1, {uint16_t(s[6] << 4 | s[0] << 1 | 1)}, th);
  }
  if (nb) c.write(2, std::vector<uint16_t>(b, b + nb), 1 << 10);
  auto& r = *c.t.rootp; int left = clocks;
  c.each = [&] {
    if (left-- <= 0) return;
    L.pads.push_back(c.pads()); uint64_t pc = r.tt_um_panda_aditya_duet__DOT__core__DOT__pcs; uint64_t st = r.tt_um_panda_aditya_duet__DOT__core__DOT__st_rds;
    for (int t = 0; t < 3; t++) {
      L.pcs.push_back(pc >> 10 * t & 1023); L.level.push_back(st >> (16 * t + 8) & 15);
      L.drive.push_back((r.tt_um_panda_aditya_duet__DOT__core__DOT__oe_f >> 4 * t & 15) << 4 | (r.tt_um_panda_aditya_duet__DOT__core__DOT__val_f >> 4 * t & 15));
    }
  };
  c.write(2, std::vector<uint16_t>(a, a + na), 0);
  while (left > 0) c.clock();
  c.each = nullptr;
  for (int t = 0; t < 3; t++) { L.status[t] = c.read(4, 1, t)[0]; for (uint16_t w : c.read(3, 16, t)) if (w >> 15) L.heard.push_back(t << 12 | (w & 1023)); }
  return int(L.pads.size());
}
#define GET(name, field, size) extern "C" EMSCRIPTEN_KEEPALIVE const void* name() { return L.field; } extern "C" EMSCRIPTEN_KEEPALIVE int name##_n() { return int(size); }
GET(lab_pads, pads.data(), L.pads.size()) GET(lab_pcs, pcs.data(), L.pcs.size()) GET(lab_drive, drive.data(), L.drive.size())
GET(lab_level, level.data(), L.level.size()) GET(lab_heard, heard.data(), L.heard.size()) GET(lab_status, status, 3)
