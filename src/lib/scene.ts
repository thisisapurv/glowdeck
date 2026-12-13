import { z } from "zod";
import { EFFECTS, type KeyPress } from "./effects/presets";
import { KEYS, type RgbColor as RGB } from "./keyboard/layout";
import { DEFAULTS } from "./settings";

const n = (a: number, b: number) => z.number().min(a).max(b);
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const idx = z
  .number()
  .int()
  .min(0)
  .max(KEYS.length - 1);
const effect = z.string().refine((id) => EFFECTS.some((e) => e.id === id));
const colors = z.record(z.string().regex(/^(?:[0-9]|[1-5][0-9]|60)$/), hex);
const layer = z.strictObject({
  kind: z.union([z.enum(["Solid", "Gradient", "Paint", "Timeline", "Spectrum"]), effect]),
  mask: z.array(idx).max(61),
  a: hex,
  b: hex,
  alpha: n(0, 100),
  blend: z.enum(["Normal", "Screen", "Multiply", "Add"]),
  visible: z.boolean(),
  paint: colors,
});
export const sceneSchema = z
  .strictObject({
    version: z.literal(1),
    name: z
      .string()
      .trim()
      .min(1)
      .max(42)
      .regex(/^[^\x00-\x1f]+$/),
    favorite: z.boolean(),
    base: z.strictObject({
      mode: z.enum(["effects", "audio", "wallpaper"]),
      effectId: effect,
      brightness: n(5, 100),
      speed: n(0.25, 3),
      color1: hex,
      color2: hex,
      motion: z.enum(["drift", "still"]),
      vivid: n(1, 3),
      audioStyle: z.enum(["wave", "bars", "pulse"]),
      followDesktop: z.literal(false),
    }),
    layers: z.array(layer).max(12),
    frames: z
      .array(z.strictObject({ at: n(0, 1), color: hex }))
      .min(2)
      .max(32),
    seconds: n(1, 60),
    bpm: n(40, 220),
    ease: z.enum(["Linear", "Smooth", "Step"]),
    loop: z.boolean(),
    gain: n(0.1, 5),
    floor: n(0, 0.95),
    bands: z.array(hex).length(14),
    tint: z.boolean(),
    warmth: n(-1, 1),
    gamma: n(0.4, 3),
    trim: z.array(n(0, 1.5)).length(61),
    crop: n(0, 0.4),
    edge: z.boolean(),
    bars: z.boolean(),
    smooth: n(0, 0.95),
    start: n(0, 0.95),
    end: n(0.05, 1),
  })
  .refine((s) => s.start < s.end && s.frames.every((f, i) => !i || f.at >= s.frames[i - 1].at));
export type Scene = z.infer<typeof sceneSchema>;
export type Layer = Scene["layers"][number];
export const library = z.array(sceneSchema).max(48);
export function parseLibrary(text: string) {
  if (text.length > 1500000) throw Error("File too large");
  const data = JSON.parse(text);
  const value = Array.isArray(data) ? data : [data];
  if (
    value.length > 48 ||
    value.some(
      (x) =>
        !x || !Array.isArray(x.layers) || x.layers.length > 12 || !Array.isArray(x.frames) || x.frames.length > 32,
    )
  )
    throw Error("Invalid scene");
  return library.min(1).parse(value);
}
export function fresh(name = "My studio"): Scene {
  return {
    version: 1,
    name,
    favorite: false,
    base: { ...DEFAULTS, followDesktop: false },
    layers: [],
    frames: [
      { at: 0, color: "#9e77ff" },
      { at: 0.5, color: "#24eae0" },
      { at: 1, color: "#9e77ff" },
    ],
    seconds: 4,
    bpm: 120,
    ease: "Smooth",
    loop: true,
    gain: 1,
    floor: 0,
    tint: false,
    bands: Array.from(
      { length: 14 },
      (_, i) => ["#ff617e", "#ffe377", "#84ef6a", "#50d9ed", "#927bff"][Math.floor(i / 3)],
    ),
    warmth: 0,
    gamma: 1,
    trim: KEYS.map(() => 1),
    crop: 0,
    edge: false,
    bars: true,
    smooth: 0,
    start: 0,
    end: 1,
  };
}
export const makeLayer = (kind: string, a = "#75f6df", b = "#b07aff"): Layer => ({
  kind,
  a,
  b,
  visible: true,
  alpha: 100,
  blend: "Normal",
  mask: [],
  paint: {},
});
export const rgb = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const toHex = (c: RGB) =>
  "#" +
  c
    .map((v) =>
      Math.round(clamp(v / 255) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
export function blend(a: RGB, b: RGB, t: number, op: Layer["blend"] = "Normal"): RGB {
  function ch(i: number) {
    const x = a[i],
      y = b[i];
    const z =
      op === "Multiply"
        ? (x * y) / 255
        : op === "Add"
          ? Math.min(255, x + y)
          : op === "Screen"
            ? 255 - ((255 - x) * (255 - y)) / 255
            : y;
    return x + (z - x) * t;
  }
  return [ch(0), ch(1), ch(2)];
}
export function timeline(s: Scene, t: number) {
  const u = s.loop ? (t / s.seconds) % 1 : clamp(t / s.seconds);
  const b = s.frames.findIndex((f) => f.at >= u);
  if (b <= 0) return rgb(s.frames[b === 0 ? 0 : s.frames.length - 1].color);
  const l = s.frames[b - 1],
    r = s.frames[b],
    p = clamp((u - l.at) / Math.max(0.00001, r.at - l.at));
  return blend(
    rgb(l.color),
    rgb(r.color),
    s.ease === "Step" ? Number(p >= 1) : s.ease === "Smooth" ? p * p * (3 - 2 * p) : p,
  );
}
export function mix(
  s: Scene,
  out: RGB[],
  now: number,
  t: number,
  presses: KeyPress[],
  bands: Float32Array,
  solo = -1,
) {
  const clock = timeline(s, t);
  if (solo >= 0) out.fill([0, 0, 0]);
  s.layers.forEach((l, j) => {
    if (solo >= 0 ? solo !== j : !l.visible) return;
    const ctx = { t, now, presses, c1: rgb(l.a), c2: rgb(l.b) };
    const fx = EFFECTS.find((e) => e.id === l.kind);
    KEYS.forEach((k, i) => {
      if (l.mask.length && !l.mask.includes(i)) return;
      const band = Math.min(13, Math.floor(k.nx * 14));
      let c: RGB;
      if (fx) c = fx.render(k, ctx);
      else if (l.kind === "Paint") {
        if (!l.paint[i]) return;
        c = rgb(l.paint[i]);
      } else if (l.kind === "Timeline") c = clock;
      else if (l.kind === "Gradient")
        c = blend(ctx.c1, ctx.c2, clamp((k.nx - s.start) / Math.max(0.01, s.end - s.start)));
      else if (l.kind === "Spectrum") {
        if (bands[band] < (5 - k.row) / 5 - 0.1) return;
        c = rgb(s.bands[band]);
      } else c = ctx.c1;
      out[i] = blend(out[i], c, l.alpha / 100, l.blend);
    });
  });
}
export function calibrate(s: Scene, c: RGB, i: number): RGB {
  const v = (x: number, w: number) => 255 * clamp(Math.pow(clamp(x / 255), s.gamma) * s.trim[i] * w);
  return [v(c[0], 1 + Math.min(0, s.warmth) * 0.45), v(c[1], 1), v(c[2], 1 - Math.max(0, s.warmth) * 0.45)];
}
export const inside = (now: number, start: number, end: number) =>
  start < end ? now >= start && now < end : now >= start || now < end;
export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export function community() {
  const files = import.meta.glob("../../community/*.json", { eager: true, query: "?raw", import: "default" });
  return Object.values(files).flatMap((value) => parseLibrary(String(value)));
}
export function gallery() {
  return [
    ["Arcade dusk", "#ff388a", "#536bff"],
    ["Glacier", "#6cfeec", "#2853b8"],
    ["Citrus", "#fff17b", "#ff6736"],
    ["Ocean amber", "#0072b2", "#e69f00"],
  ].map(([name, a, b], i) => {
    const s = fresh(name);
    s.layers = [makeLayer("Gradient", a, b)];
    if (i === 0)
      s.layers.push({
        ...makeLayer("Solid", "#ffdf77"),
        mask: KEYS.flatMap((k, j) => (/^Key[WASD]$/.test(k.code) ? [j] : [])),
      });
    if (i === 1) s.layers.push({ ...makeLayer(EFFECTS.find((e) => e.reactive)!.id), blend: "Screen", alpha: 80 });
    return s;
  });
}
