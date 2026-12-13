import { it, expect, vi, afterEach } from "vitest";
import {
  community,
  fresh,
  parseLibrary,
  makeLayer,
  mix,
  gallery,
  blend,
  inside,
  minutes,
  timeline,
  calibrate,
  rgb,
} from "./scene";
import { synchronizeKeyboards } from "./keyboard/hid";
import { KEYS, type RgbColor } from "./keyboard/layout";
import { Player } from "./playback";
afterEach(() => vi.unstubAllGlobals());
it("round trips the full gallery and empty layers", () => {
  const data = [fresh(), ...gallery(), ...community()];
  expect(parseLibrary(JSON.stringify(data))).toEqual(data);
});
it("rejects extra directives, unsorted frames, invalid mask and capture consent", () => {
  const s = fresh();
  for (const data of [
    { ...s, script: "x" },
    { ...s, frames: [...s.frames].reverse() },
    { ...s, layers: [{ ...makeLayer("Paint"), mask: [61] }] },
    { ...s, base: { ...s.base, followDesktop: true } },
    { ...s, version: 2 },
  ]) {
    expect(() => parseLibrary(JSON.stringify(data))).toThrow();
  }
  expect(() => parseLibrary(" ".repeat(1500001))).toThrow();
});
it("blends masked layers and supports solo", () => {
  const s = fresh();
  s.layers = [
    makeLayer("Solid", "#ffffff"),
    { ...makeLayer("Paint"), paint: { 0: "#ff0000" }, mask: [0], alpha: 50 },
  ];
  const c: RgbColor[] = KEYS.map(() => [0, 0, 0]);
  mix(s, c, 1, 1, [], new Float32Array(14));
  expect(c[0]).toEqual([255, 127.5, 127.5]);
  expect(c[1]).toEqual([255, 255, 255]);
  mix(s, c, 1, 1, [], new Float32Array(14), 1);
  expect(c[1]).toEqual([0, 0, 0]);
});
it("keeps blend and correction bounded", () => {
  const s = fresh();
  s.trim[0] = 1.5;
  expect(calibrate(s, [-1, 270, 255], 0)).toEqual([0, 255, 255]);
  expect(blend([255, 0, 255], [0, 255, 255], 1, "Multiply")).toEqual([0, 0, 255]);
  expect(blend([255, 0, 255], [0, 255, 255], 1, "Screen")).toEqual([255, 255, 255]);
});
it("checks midnight and exact boundaries", () => {
  expect(inside(minutes("23:00"), 1320, 360)).toBe(true);
  expect(inside(360, 1320, 360)).toBe(false);
  expect(inside(250, 250, 250)).toBe(true);
  expect(inside(200, 200, 300)).toBe(true);
});
it("supports hold frames and non-looping endpoints", () => {
  const s = fresh();
  s.ease = "Step";
  s.loop = false;
  expect(timeline(s, 1.999)).toEqual(rgb(s.frames[0].color));
  expect(timeline(s, 2)).toEqual(rgb(s.frames[1].color));
  expect(timeline(s, 10)).toEqual(rgb(s.frames[2].color));
});
it("rejects noise and bounds generated music levels", () => {
  const p = new Player(),
    s = fresh();
  s.floor = 0.4;
  s.gain = 4;
  expect(p.analyze(s, new Float32Array(14).fill(0.2), 1, false).every((x) => x === 0)).toBe(true);
  expect(p.analyze(s, new Float32Array(14), 1, true).every((x) => x >= 0 && x <= 1)).toBe(true);
});
it("sends the same frame to two compatible keyboards and skips unrelated devices", async () => {
  const device = (id = 73) =>
    Object.assign(new EventTarget(), {
      vendorId: 0x258a,
      productId: id,
      opened: true,
      collections: [{ featureReports: [{ reportId: 8 }] }],
      close: vi.fn(),
      sendFeatureReport: vi.fn(async () => {}),
    });
  const a = device(),
    b = device(),
    other = device(1);
  const hid = Object.assign(new EventTarget(), { getDevices: async () => [a, b, a, other] });
  vi.stubGlobal("navigator", { hid });
  const kb = await synchronizeKeyboards();
  const frame = new Uint8Array(381);
  await kb.send(frame);
  expect(a.sendFeatureReport).toHaveBeenCalledExactlyOnceWith(8, frame);
  expect(b.sendFeatureReport).toHaveBeenCalledExactlyOnceWith(8, frame);
  expect(other.sendFeatureReport).not.toHaveBeenCalled();
  hid.dispatchEvent(Object.assign(new Event("disconnect"), { device: a }));
  expect(kb.name).toContain("1 ×");
  await kb.close();
  expect(b.close).toHaveBeenCalledOnce();
});
