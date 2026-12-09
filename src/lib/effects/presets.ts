import type { FizzKey, RgbColor } from "../keyboard/layout";

export interface KeyPress {
  readonly nx: number;
  readonly ny: number;
  readonly at: number;
}

export interface EffectContext {
  readonly t: number;
  readonly now: number;
  readonly c1: RgbColor;
  readonly c2: RgbColor;
  readonly presses: readonly KeyPress[];
}

export interface LightingEffect {
  readonly id: string;
  readonly name: string;
  readonly colors: boolean;
  readonly reactive?: boolean;
  readonly factory?: boolean;
  readonly render: (key: FizzKey, ctx: EffectContext) => RgbColor;
}

const TAU = Math.PI * 2;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const fract = (v: number): number => v - Math.floor(v);
const hash = (a: number, b = 0): number => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
const smooth = (v: number): number => v * v * (3 - 2 * v);

function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = smooth(x - xi);
  const yf = smooth(y - yi);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}

function hsv(h: number, s: number, v: number): RgbColor {
  const f = (n: number) => {
    const k = (n + fract(h) * 6) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}

const mix = (a: RgbColor, b: RgbColor, t: number): RgbColor => {
  const u = clamp01(t);
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
};

const scale = (c: RgbColor, v: number): RgbColor => [c[0] * v, c[1] * v, c[2] * v];
const add = (a: RgbColor, b: RgbColor): RgbColor => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

const BLACK: RgbColor = [0, 0, 0];
const WHITE: RgbColor = [255, 255, 255];

const ramp = (stops: readonly RgbColor[], t: number): RgbColor => {
  const u = clamp01(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(u));
  return mix(stops[i] ?? BLACK, stops[i + 1] ?? BLACK, u - i);
};

const dist = (k: FizzKey, cx: number, cy: number): number => Math.hypot((k.nx - cx) * 3, k.ny - cy);
const col = (k: FizzKey): number => Math.min(14, Math.floor(k.nx * 15));
const angle = (k: FizzKey): number => Math.atan2(k.ny - 0.5, (k.nx - 0.5) * 3) / TAU;

const pressedHere = (k: FizzKey, presses: readonly KeyPress[], now: number, fade: number): number => {
  let v = 0;
  for (const p of presses) {
    if (Math.abs(p.nx - k.nx) < 0.001 && Math.abs(p.ny - k.ny) < 0.001) {
      v = Math.max(v, 1 - (now - p.at) / fade);
    }
  }
  return clamp01(v);
};

/** 26 custom Glowdeck shaders crafted for the 60% Fizz matrix. */
export const GLOWDECK_EFFECTS: readonly LightingEffect[] = [
  {
    id: "aurora",
    name: "Aurora",
    colors: true,
    render: (k, { t, c1, c2 }) =>
      scale(
        mix(c1, c2, noise(k.nx * 4 + t * 0.35, k.ny * 2 - t * 0.2)),
        0.25 + 0.75 * noise(k.nx * 3 - t * 0.25, k.ny * 3 + t * 0.4),
      ),
  },
  {
    id: "plasma",
    name: "Plasma",
    colors: false,
    render: (k, { t }) =>
      hsv((Math.sin(k.nx * 9 + t) + Math.sin(k.ny * 5 - t * 0.7) + Math.sin((k.nx + k.ny) * 6 + t * 0.5)) / 6 + t * 0.05, 1, 1),
  },
  {
    id: "fire",
    name: "Bonfire",
    colors: false,
    render: (k, { t }) => {
      const heat = noise(k.nx * 9, k.ny * 3 + t * 2.2) * 1.5 - (1 - k.ny) * 0.95;
      return ramp([BLACK, [200, 0, 0], [255, 110, 0], [255, 230, 90]], heat);
    },
  },
  {
    id: "matrix",
    name: "Code Rain",
    colors: false,
    render: (k, { t }) => {
      const c = col(k);
      const d = fract(t * (0.25 + hash(c) * 0.45) + hash(c, 7)) * 1.8 - k.ny;
      if (d < 0 || d > 0.7) return [0, 6, 0];
      return d < 0.12 ? [170, 255, 190] : [0, 255 * (1 - d / 0.7), 20];
    },
  },
  {
    id: "ocean",
    name: "Deep Ocean",
    colors: false,
    render: (k, { t }) =>
      ramp(
        [
          [0, 10, 70],
          [0, 110, 200],
          [120, 255, 230],
        ],
        0.5 + 0.5 * Math.sin(k.nx * 8 + t * 1.2 + Math.sin(k.ny * 5 + t * 0.8) * 1.5),
      ),
  },
  {
    id: "spiral",
    name: "Rainbow Spiral",
    colors: false,
    render: (k, { t }) => hsv(Math.atan2(k.ny - 0.5, (k.nx - 0.5) * 3) / TAU + dist(k, 0.5, 0.5) * 0.5 - t * 0.25, 1, 1),
  },
  {
    id: "lava",
    name: "Lava Lamp",
    colors: false,
    render: (k, { t }) =>
      ramp(
        [
          [40, 0, 0],
          [220, 20, 0],
          [255, 150, 0],
        ],
        noise(k.nx * 3 + t * 0.15, k.ny * 2.5 - t * 0.3) * 1.3 - 0.1,
      ),
  },
  {
    id: "stars",
    name: "Starfield",
    colors: false,
    render: (k, { t }) =>
      add([4, 6, 40], scale(WHITE, Math.pow(0.5 + 0.5 * Math.sin(t * (0.8 + hash(k.matrix) * 2) + hash(k.matrix, 3) * TAU), 10))),
  },
  {
    id: "comet",
    name: "Comet",
    colors: true,
    render: (k, { t, c1, c2 }) => {
      const lap = Math.floor(t * 0.5);
      const head = fract(t * 0.5) * 1.5 - 0.1;
      const rowY = (Math.floor(hash(lap) * 5) + 0.5) / 5;
      const d = head - k.nx;
      const near = Math.max(0, 1 - Math.abs(k.ny - rowY) * 4);
      if (d < 0 || d > 0.5) return scale(c2, 0.06);
      return add(scale(c2, 0.06), scale(mix(WHITE, c1, d * 6), (1 - d / 0.5) * near));
    },
  },
  {
    id: "heartbeat",
    name: "Heartbeat",
    colors: true,
    render: (k, { t, c1 }) => {
      const p = fract(t * 0.9);
      return scale(c1, clamp01(0.05 + (Math.exp(-p * 9) + Math.exp(-Math.abs(p - 0.28) * 14) * 0.7) * (1.25 - dist(k, 0.5, 0.5) * 0.7)));
    },
  },
  {
    id: "police",
    name: "Patrol",
    colors: false,
    render: (k, { t }) => {
      const step = Math.floor(t * 6) % 8;
      const left = k.nx < 0.5;
      const active = left ? step === 0 || step === 2 : step === 4 || step === 6;
      return active ? (left ? [255, 0, 0] : [0, 40, 255]) : BLACK;
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    colors: false,
    render: (k, { t }) =>
      ramp(
        [
          [60, 0, 130],
          [230, 0, 110],
          [255, 90, 0],
          [255, 200, 40],
        ],
        k.ny * 0.8 + 0.15 + 0.15 * Math.sin(k.nx * 5 + t * 0.6),
      ),
  },
  {
    id: "radar",
    name: "Radar Sweep",
    colors: true,
    reactive: true,
    render: (k, { t, now, c1, c2, presses }) => {
      const a = Math.atan2(k.ny - 0.5, (k.nx - 0.5) * 3) / TAU + 0.5;
      const trail = fract(t * 0.35 - a);
      let blip = 0;
      for (const p of presses) {
        if (Math.abs(p.nx - k.nx) > 0.001 || Math.abs(p.ny - k.ny) > 0.001) continue;
        const age = now - p.at;
        const life = clamp01(1 - age / 6);
        blip = Math.max(blip, life * Math.max(clamp01(1 - age / 0.6), Math.pow(1 - trail, 2)));
      }
      return add(scale(c1, (0.04 + Math.pow(1 - trail, 4)) * (1 - blip)), scale(c2, blip));
    },
  },
  {
    id: "ripple",
    name: "Typing Ripples",
    colors: true,
    reactive: true,
    render: (k, { now, c1, c2, presses }) => {
      let v = 0;
      for (const p of presses) {
        const age = now - p.at;
        const ring = Math.abs(dist(k, p.nx, p.ny) - age * 2.2);
        v += Math.max(0, 1 - ring * 4) * Math.max(0, 1 - age / 1.4);
      }
      return add(scale(c2, 0.1), scale(c1, clamp01(v)));
    },
  },
  {
    id: "sparks",
    name: "Typing Sparks",
    colors: true,
    reactive: true,
    render: (k, { now, c1, c2, presses }) => {
      let v = 0;
      for (const p of presses) {
        const age = now - p.at;
        v += Math.max(0, 1 - dist(k, p.nx, p.ny) * 5) * Math.max(0, 1 - age / 1.2);
      }
      return mix(scale(c2, 0.1), mix(c1, WHITE, v - 0.8), clamp01(v));
    },
  },
  {
    id: "storm",
    name: "Thunderstorm",
    colors: false,
    render: (k, { t }) => {
      const tick = Math.floor(t * 4);
      const strike = hash(tick, 5) > 0.72;
      const boltCol = Math.floor(hash(tick, 9) * 15);
      const cloud = noise(k.nx * 4 + t * 0.4, k.ny * 2) * 0.25;
      const base: RgbColor = [10 + cloud * 40, 14 + cloud * 50, 50 + cloud * 120];
      if (!strike) return base;
      const near = Math.max(0, 1 - Math.abs(col(k) - boltCol) / 2);
      return add(scale(base, 2), scale([220, 230, 255], near * (1 - fract(t * 4))));
    },
  },
  {
    id: "breathe",
    name: "Breathing Blend",
    colors: true,
    render: (k, { t, c1, c2 }) => scale(mix(c1, c2, k.nx), 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(t * 1.4))),
  },
  {
    id: "stripes",
    name: "Candy Stripes",
    colors: true,
    render: (k, { t, c1, c2 }) => (fract(k.nx * 4 + k.ny * 0.9 - t * 0.5) < 0.5 ? c1 : c2),
  },
  {
    id: "helix",
    name: "Helix",
    colors: true,
    render: (k, { t, c1, c2 }) => {
      const a = 0.5 + 0.4 * Math.sin(k.nx * 9 + t * 1.5);
      const b = 0.5 - 0.4 * Math.sin(k.nx * 9 + t * 1.5);
      return add(scale(c1, Math.max(0, 1 - Math.abs(k.ny - a) * 4.5)), scale(c2, Math.max(0, 1 - Math.abs(k.ny - b) * 4.5)));
    },
  },
  {
    id: "ball",
    name: "Bouncing Orb",
    colors: true,
    render: (k, { t, c1, c2 }) => {
      const tri = (v: number) => Math.abs(fract(v) * 2 - 1);
      const d = dist(k, 0.05 + tri(t * 0.23) * 0.9, 0.1 + tri(t * 0.37) * 0.8);
      return add(scale(c2, 0.07), scale(c1, Math.max(0, 1 - d * 1.6)));
    },
  },
  {
    id: "rain",
    name: "Rainfall",
    colors: false,
    render: (k, { t }) => {
      const c = col(k);
      const d = fract(t * (0.5 + hash(c, 2) * 0.5) + hash(c, 4)) * 2.6 - k.ny;
      return d >= 0 && d < 0.3 ? [90, 170, 255] : [0, 6, 30];
    },
  },
  {
    id: "vapor",
    name: "Vaporwave",
    colors: false,
    render: (k, { t }) => {
      const base = mix([255, 40, 190], [0, 230, 255], 0.5 + 0.5 * Math.sin(k.nx * 4 - t * 0.7 + k.ny * 2));
      const scan = Math.max(0, 1 - Math.abs(fract(t * 0.25) * 1.4 - 0.2 - k.ny) * 5);
      return add(scale(base, 0.75), scale(WHITE, scan * 0.5));
    },
  },
  {
    id: "confetti",
    name: "Confetti",
    colors: false,
    render: (k, { t }) => {
      const beat = Math.floor(t * (1 + hash(k.matrix, 1) * 2) + hash(k.matrix, 2) * 10);
      return hsv(hash(k.matrix, beat), 0.9, 1);
    },
  },
  {
    id: "tide",
    name: "Tide",
    colors: true,
    render: (k, { t, c1, c2 }) => {
      const level = 0.5 + 0.35 * Math.sin(t * 0.6) + 0.08 * Math.sin(k.nx * 10 + t * 2);
      return mix(scale(c2, 0.5), c1, (k.ny - (1 - level)) * 6 + 0.5);
    },
  },
  {
    id: "pinwheel",
    name: "Pinwheel",
    colors: true,
    render: (k, { t, c1, c2 }) => (fract((Math.atan2(k.ny - 0.5, (k.nx - 0.5) * 3) / TAU) * 3 + t * 0.3) < 0.5 ? c1 : c2),
  },
  {
    id: "duo",
    name: "Still Gradient",
    colors: true,
    render: (k, { c1, c2 }) => mix(c1, c2, k.nx * 0.8 + k.ny * 0.2),
  },
];

/** 20 classic Redragon Fizz K616 factory lighting presets reproduced in live mode. */
export const FACTORY_EFFECTS: readonly LightingEffect[] = (
  [
    { id: "f-fixed", name: "Fixed On", colors: true, render: (_k, { c1 }) => c1 },
    {
      id: "f-respire",
      name: "Respire",
      colors: true,
      render: (_k, { t, c1 }) => scale(c1, 0.04 + 0.96 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.6), 2)),
    },
    { id: "f-rainbow", name: "Rainbow", colors: false, render: (k, { t }) => hsv(k.nx * 0.9 - t * 0.3, 1, 1) },
    {
      id: "f-flash-away",
      name: "Flash Away",
      colors: true,
      reactive: true,
      render: (k, { now, c1, presses }) => scale(c1, pressedHere(k, presses, now, 0.9)),
    },
    {
      id: "f-raindrops",
      name: "Raindrops",
      colors: false,
      render: (k, { t }) => {
        const beat = t * 0.9 + hash(k.matrix, 11) * 20;
        return hash(k.matrix, Math.floor(beat)) > 0.72
          ? hsv(hash(k.matrix, Math.floor(beat) + 0.5), 1, Math.pow(1 - fract(beat), 1.5))
          : BLACK;
      },
    },
    { id: "f-rainbow-wheel", name: "Rainbow Wheel", colors: false, render: (k, { t }) => hsv(angle(k) - t * 0.3, 1, 1) },
    {
      id: "f-ripples",
      name: "Ripples Shining",
      colors: false,
      reactive: true,
      render: (k, { now, presses }) => {
        let v = 0;
        let hue = 0;
        for (const p of presses) {
          const age = now - p.at;
          const ring = Math.max(0, 1 - Math.abs(dist(k, p.nx, p.ny) - age * 2.4) * 4) * Math.max(0, 1 - age / 1.4);
          if (ring > v) {
            v = ring;
            hue = p.nx + p.ny + age * 0.4;
          }
        }
        return hsv(hue, 1, clamp01(v));
      },
    },
    {
      id: "f-stars",
      name: "Stars Twinkle",
      colors: true,
      render: (k, { t, c1 }) =>
        scale(c1, Math.pow(0.5 + 0.5 * Math.sin(t * (1 + hash(k.matrix, 5) * 2.5) + hash(k.matrix, 6) * TAU), 6)),
    },
    {
      id: "f-shadow",
      name: "Shadow Disappear",
      colors: true,
      reactive: true,
      render: (k, { now, c1, presses }) => scale(c1, 1 - pressedHere(k, presses, now, 1.2)),
    },
    {
      id: "f-snake",
      name: "Retro Snake",
      colors: true,
      render: (k, { t, c1, c2 }) => {
        const pos = k.row + (k.row % 2 === 0 ? k.nx : 1 - k.nx);
        const behind = (((t * 1.1 - pos) % 5) + 5) % 5;
        return behind < 1.6 ? mix(c1, scale(c1, 0.15), behind / 1.6) : scale(c2, 0.05);
      },
    },
    {
      id: "f-neon",
      name: "Neon Stream",
      colors: false,
      render: (k, { t }) =>
        hsv(k.nx * 0.5 + k.ny * 0.35 - t * 0.45, 1, 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(k.nx * 7 - t * 3), 2)),
    },
    {
      id: "f-reaction",
      name: "Reaction",
      colors: true,
      reactive: true,
      render: (k, { now, c1, presses }) => {
        let v = 0;
        for (const p of presses) {
          if (Math.abs(p.ny - k.ny) > 0.001) continue;
          const age = now - p.at;
          const reach = age * 1.8;
          const away = Math.abs(k.nx - p.nx);
          if (away <= reach) {
            v = Math.max(v, (1 - age / 1.2) * Math.max(0.25, 1 - (reach - away) * 3));
          }
        }
        return scale(c1, clamp01(v));
      },
    },
    {
      id: "f-sine",
      name: "Sine Wave",
      colors: false,
      render: (k, { t }) => {
        const y = 0.5 + 0.4 * Math.sin(k.nx * 7 - t * 2.2);
        return hsv(k.nx - t * 0.15, 1, Math.max(0, 1 - Math.abs(k.ny - y) * 4));
      },
    },
    {
      id: "f-scan",
      name: "Retina Scanning",
      colors: true,
      render: (k, { t, c1, c2 }) => {
        const x = Math.abs(fract(t * 0.35) * 2 - 1);
        return add(scale(c2, 0.05), scale(c1, Math.max(0, 1 - Math.abs(k.nx - x) * 7)));
      },
    },
    {
      id: "f-windmill",
      name: "Rotating Windmill",
      colors: false,
      render: (k, { t }) => {
        const a = angle(k) * 4 + t * 0.6;
        return fract(a) < 0.5 ? hsv(Math.floor(a) / 4 + t * 0.05, 1, 1) : BLACK;
      },
    },
    {
      id: "f-waterfall",
      name: "Colorful Waterfall",
      colors: false,
      render: (k, { t }) => hsv(k.ny * 0.6 - t * 0.5 + k.nx * 0.08, 1, 1),
    },
    {
      id: "f-blossom",
      name: "Blossoming",
      colors: false,
      render: (k, { t }) => hsv(dist(k, 0.5, 0.5) * 0.45 - t * 0.4, 1, 1),
    },
    {
      id: "f-storm",
      name: "Rotating Storm",
      colors: false,
      render: (k, { t }) => {
        const d = dist(k, 0.5, 0.5);
        const arm = 0.5 + 0.5 * Math.sin((angle(k) * 2 + d * 0.9 - t * 0.5) * TAU);
        return hsv(d * 0.3 + t * 0.08, 1, 0.08 + 0.92 * Math.pow(arm, 2));
      },
    },
    {
      id: "f-collision",
      name: "Collision",
      colors: true,
      render: (k, { t, c1, c2 }) => {
        const reach = Math.abs(fract(t * 0.45) * 2 - 1) * 0.5;
        const left = Math.max(0, 1 - Math.abs(k.nx - reach) * 8);
        const right = Math.max(0, 1 - Math.abs(k.nx - (1 - reach)) * 8);
        const hit = Math.max(0, 1 - Math.abs(reach - 0.5) * 12) * Math.max(0, 1 - Math.abs(k.nx - 0.5) * 3);
        return add(add(scale(c1, left), scale(c2, right)), scale(WHITE, hit));
      },
    },
    {
      id: "f-perfect",
      name: "Perfect",
      colors: false,
      render: (_k, { t }) => hsv(t * 0.12, 1, 1),
    },
  ] satisfies LightingEffect[]
).map((effect) => ({ ...effect, factory: true }));

export const EFFECTS: readonly LightingEffect[] = [...GLOWDECK_EFFECTS, ...FACTORY_EFFECTS];
