// One I2C conversation at the pins of the real chip: Duet's Verilog, compiled by Verilator, with a controller and a device
// around it. The two are ports of the reference models in Duet's test/models.py, step for step. The chip runs
// fw/i2c_understudy_b.duet, loaded through its host port like the real one would be.
#include "bench.h"
#include "program.h"
#ifdef __EMSCRIPTEN__
// Verilator's thread pool names these. There is one thread here, and it never calls them.
extern "C" { int sched_getcpu() { return 0; } int pthread_setaffinity_np(pthread_t, size_t, const cpu_set_t*) { return 0; } int pthread_getaffinity_np(pthread_t, size_t, cpu_set_t*) { return 0; } }
#endif
double sc_time_stamp() { return 0; }
namespace {
using Bytes = std::vector<uint8_t>;
constexpr int SCL = 0, SDA = 1, ADDR = 0x42;

struct Lines { uint8_t low = 0; void pull(int pin) { low |= 1 << pin; } };

// I2cTarget: a register file, the first byte written is the pointer
struct Target {
  enum { IDLE, ADR, PTR, RECV, SEND, NACKED } st = IDLE;
  uint8_t mem[256]; int ptr = 0, c = 1, d = 1, n = 0, sh = 0, rw = 0, out = 0; bool pulls = false; Bytes kept;
  Target() { for (int i = 0; i < 256; i++) mem[i] = i * 7; }
  void end() {
    pulls = false;
    if (st == ADR) { rw = sh & 1; if ((sh >> 1 & 127) != ADDR) { st = IDLE; return; } pulls = true; }
    else if (st == PTR) { ptr = sh & 255; pulls = true; }
    else if (st == RECV) { mem[ptr] = sh; kept.push_back(sh); ptr = (ptr + 1) & 255; pulls = true; }
  }
  void step(int pads, Lines& l) {
    int nc = pads >> SCL & 1, nd = pads >> SDA & 1;
    if (nc && c && d && !nd) { st = ADR; n = sh = 0; pulls = false; }
    else if (nc && c && !d && nd) { st = IDLE; pulls = false; }
    else if (nc && !c && st != IDLE) {
      if (n < 8) sh = (sh << 1 | nd) & 255; else if (st == SEND && nd) st = NACKED;
      n++;
    } else if (c && !nc && st != IDLE && st != NACKED) {
      if (n == 8) end();
      else if (n == 9) {
        n = sh = 0; pulls = false;
        if (st == ADR) st = rw ? SEND : PTR; else if (st == PTR) st = RECV;
        if (st == SEND) { out = mem[ptr]; ptr = (ptr + 1) & 255; }
      }
      if (st == SEND && n < 8) pulls = !(out >> (7 - n) & 1);
    } else if (c && !nc) pulls = false;
    c = nc; d = nd;
    if (pulls) l.pull(SDA);
  }
};

// I2cController: its script as a list of small steps
struct Controller {
  enum Op { WAIT, SETC, SETD, UP, SAMPLE, BYTE, ACK, GOT, DONE };
  struct S { Op op; int a, b; };
  std::vector<S> s; size_t at = 0; int cnt = 0, q, scl = 1, sda = 1, lc = 1, ld = 1, sh = 0; bool done = false; Bytes acks, got;
  explicit Controller(int quarter) : q(quarter) {}
  void rise() { s.push_back({SETC, 1, 1}); s.push_back({UP, 0, 0}); s.push_back({WAIT, q, 0}); }
  void bit(int v) { s.push_back({WAIT, q, 0}); s.push_back({SETD, v, 0}); s.push_back({WAIT, q, 0}); rise();
                    s.push_back({SAMPLE, 0, 0}); s.push_back({WAIT, q, 0}); s.push_back({SETC, 0, 0}); }
  void byte(int v, int ack) { for (int i = 7; i >= 0; i--) bit(v >> i & 1); s.push_back({BYTE, 0, 0}); bit(ack); }
  void message(int addr, const Bytes& w, int reads) {
    if (!s.empty()) { s.push_back({WAIT, q, 0}); s.push_back({SETD, 1, 0}); s.push_back({WAIT, q, 0}); rise(); }
    s.push_back({SETD, 0, 0}); s.push_back({WAIT, 2 * q, 0}); s.push_back({SETC, 0, 0});
    byte(addr, 1); size_t j = s.size(); s.push_back({ACK, 0, 0});
    if (addr & 1) for (int i = 0; i < reads; i++) { byte(0xFF, i == reads - 1); s.push_back({GOT, 0, 0}); }
    else for (int v : w) { byte(v, 1); s.push_back({ACK, 0, 0}); }
    s[j].a = int(s.size());                                 // nobody answers the address: on to the next message
  }
  void finish() { s.push_back({WAIT, q, 0}); s.push_back({SETD, 0, 0}); s.push_back({WAIT, q, 0}); rise();
                  s.push_back({SETD, 1, 0}); s.push_back({DONE, 0, 0}); }
  int latest = 1, held = 0;
  void run() {
    while (at < s.size()) {
      const S& o = s[at];
      switch (o.op) {
        case WAIT: if (cnt < o.a) { cnt++; return; } cnt = 0; break;
        case SETC: lc = o.a; if (o.b) { at++; return; } break;       // letting go of the clock takes a cycle
        case SETD: ld = o.a; break;
        case UP: if (!scl) return; break;
        case SAMPLE: latest = sda; sh = (sh << 1 | sda) & 255; break;
        case BYTE: held = sh; break;
        case ACK: acks.push_back(!latest); if (latest && o.a) { at = o.a; continue; } break;
        case GOT: got.push_back(held); break;
        case DONE: done = true; break;
      }
      at++;
    }
  }
  void step(int pads, Lines& l) { scl = pads >> SCL & 1; sda = pads >> SDA & 1; run(); if (!lc) l.pull(SCL); if (!ld) l.pull(SDA); }
};

struct Bench : Chip {
  long start = -1, dies = -1; Target* dev = nullptr; Controller* con = nullptr;
  std::vector<uint8_t> lines; std::vector<uint16_t> pcs;
  Bench() { each = [this] {
    if (!con) return;
    int p = pads(); Lines a, b;
    if (dies < 0 || n < start + dies) dev->step(p, a);
    if (n >= start) con->step(p, b);
    ext = a.low | b.low;
    int chip = t.uio_oe & ~t.uio_out;
    if (n >= start) {   // bits: SCL, SDA, then who pulls: controller SCL, SDA, device SDA, chip SDA, chip SCL
      lines.push_back((p & 3) | (b.low & 3) << 2 | (a.low >> SDA & 1) << 4 | (chip >> SDA & 1) << 5 | (chip & 1) << 6);
      pcs.push_back(t.rootp->tt_um_panda_aditya_duet__DOT__core__DOT__pcs & 1023);
    }
  }; }
};

struct Result { std::vector<uint8_t> lines, acks, got, kept, told; std::vector<uint16_t> pcs; int status = 0, done = 0, fight = 0; } R;
}  // namespace

int phase = -1;  // as in the test bench. The message starts this many clocks later: the chip gives each of its four threads every fourth clock
// read: the controller sets the register pointer and reads `len` bytes back. Otherwise it writes them.
// dies: the device loses power that many clocks after the start, or never (-1). understudy: is the chip there?
extern "C" EMSCRIPTEN_KEEPALIVE int run(const uint8_t* text, int len, int read, int dies, int understudy) {
  Bench b; Target dev; Bytes msg(text, text + len); R = {};
  if (read) for (int i = 0; i < len; i++) dev.mem[(0x20 + i) & 255] = msg[i];
  Bytes copy(dev.mem, dev.mem + 256);                       // what the understudy's host knows of the registers
  Controller con(45);
  if (read) { con.message(ADDR << 1, {0x20}, 0); con.message(ADDR << 1 | 1, {}, len); }
  else { Bytes w{0x20}; w.insert(w.end(), msg.begin(), msg.end()); con.message(ADDR << 1, w, 0); }
  con.finish();
  b.reset();
  if (understudy) {
    b.write(0, std::vector<uint16_t>(PROGRAM, PROGRAM + sizeof PROGRAM / 2));
    b.write(1, {0}, 0); b.write(1, {0, 0xFF10, 40, 80, 15, ADDR << 1}, 1); b.write(1, {3 << 4 | 1 << 1 | 1}, 0);
  } else b.clocks(200);
  b.start = b.n + 200 + phase; b.dies = dies; b.dev = &dev; b.con = &con;
  auto hear = [&] { for (uint16_t w : b.read(3, 4)) if (w >> 15) R.told.push_back(w & 255); };
  bool replied = !read; long limit = b.n + 400000;
  while (!con.done && b.n < limit) {
    if (!understudy) { b.clocks(50); continue; }
    hear();
    if (!replied && R.told.size() >= 2) {
      std::vector<uint16_t> m; for (int i = 0; i < len; i++) m.push_back(copy[(R.told[1] + i) & 255] | (i == len - 1) << 8);
      // the queue holds four words: the rest follows as the understudy uses them up
      size_t k = 0; replied = true;
      while (k < m.size() && !con.done) { int room = 4 - (b.read(4, 1)[0] >> 12); while (room-- > 0 && k < m.size()) b.write(2, {m[k++]}); if (k < m.size()) hear(); }
    }
  }
  b.clocks(300);
  if (understudy) { hear(); R.status = b.read(4, 1)[0]; }
  R.done = con.done; R.lines = b.lines; R.pcs = b.pcs; R.acks = con.acks; R.got = con.got; R.kept = dev.kept;
  return int(R.lines.size());
}
#define GET(name, field) extern "C" EMSCRIPTEN_KEEPALIVE const void* name() { return R.field.data(); } \
  extern "C" EMSCRIPTEN_KEEPALIVE int name##_n() { return int(R.field.size()); }
GET(lines, lines) GET(pcs, pcs) GET(acks, acks) GET(got, got) GET(kept, kept) GET(told, told)
extern "C" EMSCRIPTEN_KEEPALIVE int status() { return R.status; }
extern "C" EMSCRIPTEN_KEEPALIVE int finished() { return R.done; }
