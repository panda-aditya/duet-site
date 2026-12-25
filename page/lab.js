// One program run by three threads of the chip: A, B and a monitor. How each bus is set up, as in Duet's test/test.py.
const crc16 = (d) => { let r = 0xffff; for (const b of d) { r ^= b; for (let i = 0; i < 8; i++) r = r & 1 ? (r >> 1) ^ 0xa001 : r >> 1; } r ^= 0xffff; return [r & 255, r >> 8]; };
const last = (d) => d.map((b, i) => (i === d.length - 1 ? b | 256 : b)), codes = (t) => [...t].map((c) => c.charCodeAt(0));
export const BUSES = {
  uart: { name: "UART", file: "uart", lines: ["TX"], map: 0xfff0, d: [260, 261, 0], rate: "115,200 baud", per: 521, clocks: (n) => 5216 * n + 1500, a: codes, b: () => [], hear: (t) => ({ 1: codes(t), 2: codes(t) }) },
  spi: { name: "SPI", file: "spi", lines: ["SCK", "MOSI", "MISO", "CS"], map: 0x3210, d: [30, 0, 0], rate: "1 MHz", per: 60, clocks: (n) => 640 * n + 900, a: (t) => last(codes(t)), b: (t) => codes(t).reverse(),
    hear: (t) => { const x = codes(t), y = codes(t).reverse(); return { 0: y.map((v) => v | 256), 1: x, 2: x.flatMap((v, i) => [v, y[i] | 256]) }; } },
  i2c: { name: "I2C", file: "i2c", lines: ["SCL", "SDA"], map: 0xff10, d: [40, 80, 15], k: 0xa0, od: 3, rate: "333 kHz", per: 180, clocks: (n) => 1680 * (n + 1) + 1500, a: (t) => last([0xa0, ...codes(t)]), b: () => [], hear: (t) => ({ 1: [0xa0, ...codes(t)], 2: [0xa0, ...codes(t)] }) },
  usb: { name: "USB", file: "usb_line", lines: ["D\u2212", "D+"], map: 0xff10, d: [1, 40, 1], sink: 2, rate: "1.5 Mbit/s", per: 40, clocks: (n) => 330 * (n + 3) + 1900, a: (t) => last([0xc3, ...codes(t), ...crc16(codes(t))]), b: () => [],
    hear: (t) => { const p = [0xc3, ...codes(t), ...crc16(codes(t))]; p[0] |= 512; return { 1: p, 2: p }; } },
};
export function converse(chip, programs, key, text) {
  const bus = BUSES[key], prog = programs[bus.file].words, a = bus.a(text), b = bus.b(text), setup = [0, 1, 3].flatMap((role) => [role, bus.map, ...bus.d, bus.k && role === 1 ? bus.k : 0, bus.od ?? 0]);
  const put = (x) => { const p = chip._malloc(Math.max(2, x.length * 2)); chip.HEAPU16.set(x, p >> 1); return p; }, ps = [prog, setup, a, b].map(put);
  const n = chip._lab(ps[0], prog.length, ps[1], ps[2], a.length, ps[3], b.length, bus.sink ?? 0, bus.clocks(text.length)); ps.forEach((p) => chip._free(p));
  const u8 = (f) => chip.HEAPU8.slice(chip[`_lab_${f}`](), chip[`_lab_${f}`]() + chip[`_lab_${f}_n`]()), u16 = (f) => { const p = chip[`_lab_${f}`]() >> 1; return chip.HEAPU16.slice(p, p + chip[`_lab_${f}_n`]()); };
  const heard = [[], [], []]; for (const w of u16("heard")) heard[w >> 12].push(w & 1023);
  return { bus, n, pads: u8("pads"), level: u8("level"), pcs: u16("pcs"), drive: u16("drive"), status: [...u16("status")], heard };
}
