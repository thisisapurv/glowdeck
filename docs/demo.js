"use strict";
(() => {
  // src/lib/keyboard/layout.ts
  var RAW_ROWS = [
    [
      ["Esc", 1, 1, "Escape"],
      ["1", 1, 7, "Digit1"],
      ["2", 1, 13, "Digit2"],
      ["3", 1, 19, "Digit3"],
      ["4", 1, 25, "Digit4"],
      ["5", 1, 31, "Digit5"],
      ["6", 1, 37, "Digit6"],
      ["7", 1, 43, "Digit7"],
      ["8", 1, 49, "Digit8"],
      ["9", 1, 55, "Digit9"],
      ["0", 1, 61, "Digit0"],
      ["-", 1, 67, "Minus"],
      ["=", 1, 73, "Equal"],
      ["\u232B", 2, 79, "Backspace"]
    ],
    [
      ["Tab", 1.5, 2, "Tab"],
      ["Q", 1, 8, "KeyQ"],
      ["W", 1, 14, "KeyW"],
      ["E", 1, 20, "KeyE"],
      ["R", 1, 26, "KeyR"],
      ["T", 1, 32, "KeyT"],
      ["Y", 1, 38, "KeyY"],
      ["U", 1, 44, "KeyU"],
      ["I", 1, 50, "KeyI"],
      ["O", 1, 56, "KeyO"],
      ["P", 1, 62, "KeyP"],
      ["[", 1, 68, "BracketLeft"],
      ["]", 1, 74, "BracketRight"],
      ["\\", 1.5, 80, "Backslash"]
    ],
    [
      ["Caps", 1.75, 3, "CapsLock"],
      ["A", 1, 9, "KeyA"],
      ["S", 1, 15, "KeyS"],
      ["D", 1, 21, "KeyD"],
      ["F", 1, 27, "KeyF"],
      ["G", 1, 33, "KeyG"],
      ["H", 1, 39, "KeyH"],
      ["J", 1, 45, "KeyJ"],
      ["K", 1, 51, "KeyK"],
      ["L", 1, 57, "KeyL"],
      [";", 1, 63, "Semicolon"],
      ["'", 1, 69, "Quote"],
      ["Enter", 2.25, 81, "Enter"]
    ],
    [
      ["Shift", 2.25, 4, "ShiftLeft"],
      ["Z", 1, 10, "KeyZ"],
      ["X", 1, 16, "KeyX"],
      ["C", 1, 22, "KeyC"],
      ["V", 1, 28, "KeyV"],
      ["B", 1, 34, "KeyB"],
      ["N", 1, 40, "KeyN"],
      ["M", 1, 46, "KeyM"],
      [",", 1, 52, "Comma"],
      [".", 1, 58, "Period"],
      ["/", 1, 64, "Slash"],
      ["Shift", 2.75, 82, "ShiftRight"]
    ],
    [
      ["Ctrl", 1.25, 5, "ControlLeft"],
      ["Win", 1.25, 11, "MetaLeft"],
      ["Alt", 1.25, 17, "AltLeft"],
      ["", 6.25, 35, "Space"],
      ["Alt", 1.25, 53, "AltRight"],
      ["Fn", 1.25, 59, "Fn"],
      ["Menu", 1.25, 65, "ContextMenu"],
      ["Ctrl", 1.25, 83, "ControlRight"]
    ]
  ];
  var KEYS = RAW_ROWS.flatMap((row, rowIdx) => {
    let x = 0;
    return row.map(([label2, w, matrix, code]) => {
      const key = {
        label: label2,
        code,
        matrix,
        x,
        row: rowIdx,
        w,
        nx: (x + w / 2) / 15,
        ny: (rowIdx + 0.5) / 5
      };
      x += w;
      return key;
    });
  });
  var KEY_BY_CODE = new Map(KEYS.map((k) => [k.code, k]));
  var FRAME_HEADER = [10, 122, 1];
  var LIVE_FRAME_LENGTH = FRAME_HEADER.length + 378;

  // src/lib/effects/presets.ts
  var TAU = Math.PI * 2;
  var clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
  var fract = (v) => v - Math.floor(v);
  var hash = (a, b = 0) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
  var smooth = (v) => v * v * (3 - 2 * v);
  function noise(x, y) {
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
  function hsv(h, s, v) {
    const f = (n) => {
      const k = (n + fract(h) * 6) % 6;
      return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    };
    return [f(5) * 255, f(3) * 255, f(1) * 255];
  }
  var mix = (a, b, t2) => {
    const u = clamp01(t2);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  };
  var scale = (c, v) => [c[0] * v, c[1] * v, c[2] * v];
  var add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  var BLACK = [0, 0, 0];
  var WHITE = [255, 255, 255];
  var ramp = (stops, t2) => {
    const u = clamp01(t2) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(u));
    return mix(stops[i] ?? BLACK, stops[i + 1] ?? BLACK, u - i);
  };
  var dist = (k, cx, cy) => Math.hypot((k.nx - cx) * 3, k.ny - cy);
  var col = (k) => Math.min(14, Math.floor(k.nx * 15));
  var angle = (k) => Math.atan2(k.ny - 0.5, (k.nx - 0.5) * 3) / TAU;
  var pressedHere = (k, presses, now, fade) => {
    let v = 0;
    for (const p of presses) {
      if (Math.abs(p.nx - k.nx) < 1e-3 && Math.abs(p.ny - k.ny) < 1e-3) {
        v = Math.max(v, 1 - (now - p.at) / fade);
      }
    }
    return clamp01(v);
  };
  var GLOWDECK_EFFECTS = [
    {
      id: "aurora",
      name: "Aurora",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => scale(
        mix(c1, c2, noise(k.nx * 4 + t2 * 0.35, k.ny * 2 - t2 * 0.2)),
        0.25 + 0.75 * noise(k.nx * 3 - t2 * 0.25, k.ny * 3 + t2 * 0.4)
      )
    },
    {
      id: "plasma",
      name: "Plasma",
      colors: false,
      render: (k, { t: t2 }) => hsv((Math.sin(k.nx * 9 + t2) + Math.sin(k.ny * 5 - t2 * 0.7) + Math.sin((k.nx + k.ny) * 6 + t2 * 0.5)) / 6 + t2 * 0.05, 1, 1)
    },
    {
      id: "fire",
      name: "Bonfire",
      colors: false,
      render: (k, { t: t2 }) => {
        const heat = noise(k.nx * 9, k.ny * 3 + t2 * 2.2) * 1.5 - (1 - k.ny) * 0.95;
        return ramp([BLACK, [200, 0, 0], [255, 110, 0], [255, 230, 90]], heat);
      }
    },
    {
      id: "matrix",
      name: "Code Rain",
      colors: false,
      render: (k, { t: t2 }) => {
        const c = col(k);
        const d = fract(t2 * (0.25 + hash(c) * 0.45) + hash(c, 7)) * 1.8 - k.ny;
        if (d < 0 || d > 0.7) return [0, 6, 0];
        return d < 0.12 ? [170, 255, 190] : [0, 255 * (1 - d / 0.7), 20];
      }
    },
    {
      id: "ocean",
      name: "Deep Ocean",
      colors: false,
      render: (k, { t: t2 }) => ramp(
        [
          [0, 10, 70],
          [0, 110, 200],
          [120, 255, 230]
        ],
        0.5 + 0.5 * Math.sin(k.nx * 8 + t2 * 1.2 + Math.sin(k.ny * 5 + t2 * 0.8) * 1.5)
      )
    },
    {
      id: "spiral",
      name: "Rainbow Spiral",
      colors: false,
      render: (k, { t: t2 }) => hsv(Math.atan2(k.ny - 0.5, (k.nx - 0.5) * 3) / TAU + dist(k, 0.5, 0.5) * 0.5 - t2 * 0.25, 1, 1)
    },
    {
      id: "lava",
      name: "Lava Lamp",
      colors: false,
      render: (k, { t: t2 }) => ramp(
        [
          [40, 0, 0],
          [220, 20, 0],
          [255, 150, 0]
        ],
        noise(k.nx * 3 + t2 * 0.15, k.ny * 2.5 - t2 * 0.3) * 1.3 - 0.1
      )
    },
    {
      id: "stars",
      name: "Starfield",
      colors: false,
      render: (k, { t: t2 }) => add([4, 6, 40], scale(WHITE, Math.pow(0.5 + 0.5 * Math.sin(t2 * (0.8 + hash(k.matrix) * 2) + hash(k.matrix, 3) * TAU), 10)))
    },
    {
      id: "comet",
      name: "Comet",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => {
        const lap = Math.floor(t2 * 0.5);
        const head = fract(t2 * 0.5) * 1.5 - 0.1;
        const rowY = (Math.floor(hash(lap) * 5) + 0.5) / 5;
        const d = head - k.nx;
        const near = Math.max(0, 1 - Math.abs(k.ny - rowY) * 4);
        if (d < 0 || d > 0.5) return scale(c2, 0.06);
        return add(scale(c2, 0.06), scale(mix(WHITE, c1, d * 6), (1 - d / 0.5) * near));
      }
    },
    {
      id: "heartbeat",
      name: "Heartbeat",
      colors: true,
      render: (k, { t: t2, c1 }) => {
        const p = fract(t2 * 0.9);
        return scale(c1, clamp01(0.05 + (Math.exp(-p * 9) + Math.exp(-Math.abs(p - 0.28) * 14) * 0.7) * (1.25 - dist(k, 0.5, 0.5) * 0.7)));
      }
    },
    {
      id: "police",
      name: "Patrol",
      colors: false,
      render: (k, { t: t2 }) => {
        const step = Math.floor(t2 * 6) % 8;
        const left = k.nx < 0.5;
        const active = left ? step === 0 || step === 2 : step === 4 || step === 6;
        return active ? left ? [255, 0, 0] : [0, 40, 255] : BLACK;
      }
    },
    {
      id: "sunset",
      name: "Sunset",
      colors: false,
      render: (k, { t: t2 }) => ramp(
        [
          [60, 0, 130],
          [230, 0, 110],
          [255, 90, 0],
          [255, 200, 40]
        ],
        k.ny * 0.8 + 0.15 + 0.15 * Math.sin(k.nx * 5 + t2 * 0.6)
      )
    },
    {
      id: "radar",
      name: "Radar Sweep",
      colors: true,
      reactive: true,
      render: (k, { t: t2, now, c1, c2, presses }) => {
        const a = Math.atan2(k.ny - 0.5, (k.nx - 0.5) * 3) / TAU + 0.5;
        const trail = fract(t2 * 0.35 - a);
        let blip = 0;
        for (const p of presses) {
          if (Math.abs(p.nx - k.nx) > 1e-3 || Math.abs(p.ny - k.ny) > 1e-3) continue;
          const age = now - p.at;
          const life = clamp01(1 - age / 6);
          blip = Math.max(blip, life * Math.max(clamp01(1 - age / 0.6), Math.pow(1 - trail, 2)));
        }
        return add(scale(c1, (0.04 + Math.pow(1 - trail, 4)) * (1 - blip)), scale(c2, blip));
      }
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
      }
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
      }
    },
    {
      id: "storm",
      name: "Thunderstorm",
      colors: false,
      render: (k, { t: t2 }) => {
        const tick2 = Math.floor(t2 * 4);
        const strike = hash(tick2, 5) > 0.72;
        const boltCol = Math.floor(hash(tick2, 9) * 15);
        const cloud = noise(k.nx * 4 + t2 * 0.4, k.ny * 2) * 0.25;
        const base = [10 + cloud * 40, 14 + cloud * 50, 50 + cloud * 120];
        if (!strike) return base;
        const near = Math.max(0, 1 - Math.abs(col(k) - boltCol) / 2);
        return add(scale(base, 2), scale([220, 230, 255], near * (1 - fract(t2 * 4))));
      }
    },
    {
      id: "breathe",
      name: "Breathing Blend",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => scale(mix(c1, c2, k.nx), 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(t2 * 1.4)))
    },
    {
      id: "stripes",
      name: "Candy Stripes",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => fract(k.nx * 4 + k.ny * 0.9 - t2 * 0.5) < 0.5 ? c1 : c2
    },
    {
      id: "helix",
      name: "Helix",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => {
        const a = 0.5 + 0.4 * Math.sin(k.nx * 9 + t2 * 1.5);
        const b = 0.5 - 0.4 * Math.sin(k.nx * 9 + t2 * 1.5);
        return add(scale(c1, Math.max(0, 1 - Math.abs(k.ny - a) * 4.5)), scale(c2, Math.max(0, 1 - Math.abs(k.ny - b) * 4.5)));
      }
    },
    {
      id: "ball",
      name: "Bouncing Orb",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => {
        const tri = (v) => Math.abs(fract(v) * 2 - 1);
        const d = dist(k, 0.05 + tri(t2 * 0.23) * 0.9, 0.1 + tri(t2 * 0.37) * 0.8);
        return add(scale(c2, 0.07), scale(c1, Math.max(0, 1 - d * 1.6)));
      }
    },
    {
      id: "rain",
      name: "Rainfall",
      colors: false,
      render: (k, { t: t2 }) => {
        const c = col(k);
        const d = fract(t2 * (0.5 + hash(c, 2) * 0.5) + hash(c, 4)) * 2.6 - k.ny;
        return d >= 0 && d < 0.3 ? [90, 170, 255] : [0, 6, 30];
      }
    },
    {
      id: "vapor",
      name: "Vaporwave",
      colors: false,
      render: (k, { t: t2 }) => {
        const base = mix([255, 40, 190], [0, 230, 255], 0.5 + 0.5 * Math.sin(k.nx * 4 - t2 * 0.7 + k.ny * 2));
        const scan = Math.max(0, 1 - Math.abs(fract(t2 * 0.25) * 1.4 - 0.2 - k.ny) * 5);
        return add(scale(base, 0.75), scale(WHITE, scan * 0.5));
      }
    },
    {
      id: "confetti",
      name: "Confetti",
      colors: false,
      render: (k, { t: t2 }) => {
        const beat = Math.floor(t2 * (1 + hash(k.matrix, 1) * 2) + hash(k.matrix, 2) * 10);
        return hsv(hash(k.matrix, beat), 0.9, 1);
      }
    },
    {
      id: "tide",
      name: "Tide",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => {
        const level = 0.5 + 0.35 * Math.sin(t2 * 0.6) + 0.08 * Math.sin(k.nx * 10 + t2 * 2);
        return mix(scale(c2, 0.5), c1, (k.ny - (1 - level)) * 6 + 0.5);
      }
    },
    {
      id: "pinwheel",
      name: "Pinwheel",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => fract(Math.atan2(k.ny - 0.5, (k.nx - 0.5) * 3) / TAU * 3 + t2 * 0.3) < 0.5 ? c1 : c2
    },
    {
      id: "duo",
      name: "Still Gradient",
      colors: true,
      render: (k, { c1, c2 }) => mix(c1, c2, k.nx * 0.8 + k.ny * 0.2)
    }
  ];
  var FACTORY_EFFECTS = [
    { id: "f-fixed", name: "Fixed On", colors: true, render: (_k, { c1 }) => c1 },
    {
      id: "f-respire",
      name: "Respire",
      colors: true,
      render: (_k, { t: t2, c1 }) => scale(c1, 0.04 + 0.96 * Math.pow(0.5 + 0.5 * Math.sin(t2 * 1.6), 2))
    },
    { id: "f-rainbow", name: "Rainbow", colors: false, render: (k, { t: t2 }) => hsv(k.nx * 0.9 - t2 * 0.3, 1, 1) },
    {
      id: "f-flash-away",
      name: "Flash Away",
      colors: true,
      reactive: true,
      render: (k, { now, c1, presses }) => scale(c1, pressedHere(k, presses, now, 0.9))
    },
    {
      id: "f-raindrops",
      name: "Raindrops",
      colors: false,
      render: (k, { t: t2 }) => {
        const beat = t2 * 0.9 + hash(k.matrix, 11) * 20;
        return hash(k.matrix, Math.floor(beat)) > 0.72 ? hsv(hash(k.matrix, Math.floor(beat) + 0.5), 1, Math.pow(1 - fract(beat), 1.5)) : BLACK;
      }
    },
    { id: "f-rainbow-wheel", name: "Rainbow Wheel", colors: false, render: (k, { t: t2 }) => hsv(angle(k) - t2 * 0.3, 1, 1) },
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
      }
    },
    {
      id: "f-stars",
      name: "Stars Twinkle",
      colors: true,
      render: (k, { t: t2, c1 }) => scale(c1, Math.pow(0.5 + 0.5 * Math.sin(t2 * (1 + hash(k.matrix, 5) * 2.5) + hash(k.matrix, 6) * TAU), 6))
    },
    {
      id: "f-shadow",
      name: "Shadow Disappear",
      colors: true,
      reactive: true,
      render: (k, { now, c1, presses }) => scale(c1, 1 - pressedHere(k, presses, now, 1.2))
    },
    {
      id: "f-snake",
      name: "Retro Snake",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => {
        const pos = k.row + (k.row % 2 === 0 ? k.nx : 1 - k.nx);
        const behind = ((t2 * 1.1 - pos) % 5 + 5) % 5;
        return behind < 1.6 ? mix(c1, scale(c1, 0.15), behind / 1.6) : scale(c2, 0.05);
      }
    },
    {
      id: "f-neon",
      name: "Neon Stream",
      colors: false,
      render: (k, { t: t2 }) => hsv(k.nx * 0.5 + k.ny * 0.35 - t2 * 0.45, 1, 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(k.nx * 7 - t2 * 3), 2))
    },
    {
      id: "f-reaction",
      name: "Reaction",
      colors: true,
      reactive: true,
      render: (k, { now, c1, presses }) => {
        let v = 0;
        for (const p of presses) {
          if (Math.abs(p.ny - k.ny) > 1e-3) continue;
          const age = now - p.at;
          const reach = age * 1.8;
          const away = Math.abs(k.nx - p.nx);
          if (away <= reach) {
            v = Math.max(v, (1 - age / 1.2) * Math.max(0.25, 1 - (reach - away) * 3));
          }
        }
        return scale(c1, clamp01(v));
      }
    },
    {
      id: "f-sine",
      name: "Sine Wave",
      colors: false,
      render: (k, { t: t2 }) => {
        const y = 0.5 + 0.4 * Math.sin(k.nx * 7 - t2 * 2.2);
        return hsv(k.nx - t2 * 0.15, 1, Math.max(0, 1 - Math.abs(k.ny - y) * 4));
      }
    },
    {
      id: "f-scan",
      name: "Retina Scanning",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => {
        const x = Math.abs(fract(t2 * 0.35) * 2 - 1);
        return add(scale(c2, 0.05), scale(c1, Math.max(0, 1 - Math.abs(k.nx - x) * 7)));
      }
    },
    {
      id: "f-windmill",
      name: "Rotating Windmill",
      colors: false,
      render: (k, { t: t2 }) => {
        const a = angle(k) * 4 + t2 * 0.6;
        return fract(a) < 0.5 ? hsv(Math.floor(a) / 4 + t2 * 0.05, 1, 1) : BLACK;
      }
    },
    {
      id: "f-waterfall",
      name: "Colorful Waterfall",
      colors: false,
      render: (k, { t: t2 }) => hsv(k.ny * 0.6 - t2 * 0.5 + k.nx * 0.08, 1, 1)
    },
    {
      id: "f-blossom",
      name: "Blossoming",
      colors: false,
      render: (k, { t: t2 }) => hsv(dist(k, 0.5, 0.5) * 0.45 - t2 * 0.4, 1, 1)
    },
    {
      id: "f-storm",
      name: "Rotating Storm",
      colors: false,
      render: (k, { t: t2 }) => {
        const d = dist(k, 0.5, 0.5);
        const arm = 0.5 + 0.5 * Math.sin((angle(k) * 2 + d * 0.9 - t2 * 0.5) * TAU);
        return hsv(d * 0.3 + t2 * 0.08, 1, 0.08 + 0.92 * Math.pow(arm, 2));
      }
    },
    {
      id: "f-collision",
      name: "Collision",
      colors: true,
      render: (k, { t: t2, c1, c2 }) => {
        const reach = Math.abs(fract(t2 * 0.45) * 2 - 1) * 0.5;
        const left = Math.max(0, 1 - Math.abs(k.nx - reach) * 8);
        const right = Math.max(0, 1 - Math.abs(k.nx - (1 - reach)) * 8);
        const hit = Math.max(0, 1 - Math.abs(reach - 0.5) * 12) * Math.max(0, 1 - Math.abs(k.nx - 0.5) * 3);
        return add(add(scale(c1, left), scale(c2, right)), scale(WHITE, hit));
      }
    },
    {
      id: "f-perfect",
      name: "Perfect",
      colors: false,
      render: (_k, { t: t2 }) => hsv(t2 * 0.12, 1, 1)
    }
  ].map((effect) => ({ ...effect, factory: true }));
  var EFFECTS = [...GLOWDECK_EFFECTS, ...FACTORY_EFFECTS];

  // scripts/site.ts
  var board = document.querySelector("#board");
  var keys = KEYS.map((k) => {
    const el = document.createElement("span");
    el.textContent = k.label;
    Object.assign(el.style, {
      left: k.x / 15 * 100 + "%",
      top: k.row * 20 + "%",
      width: k.w / 15 * 100 + "%"
    });
    board.append(el);
    return el;
  });
  var select = document.querySelector("#effects");
  var speed = document.querySelector("#speed");
  var pause = document.querySelector("#pause");
  var label = document.querySelector("#effect");
  var choices = ["aurora", "vapor", "ocean", "plasma", "fire", "matrix", "ripple", "spiral"].map(
    (id) => EFFECTS.find((x) => x.id === id)
  );
  choices.forEach((f) => select.add(new Option(f.name, f.id)));
  var playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  var visible = true;
  var t = 2.6;
  var last = performance.now();
  var frame = 0;
  function draw() {
    const fx = choices[select.selectedIndex];
    const ctx = {
      t,
      now: t,
      c1: [47, 255, 182],
      c2: [163, 68, 255],
      presses: [0, 1, 2].map((i) => ({ nx: [0.2, 0.56, 0.87][i], ny: 0.5, at: t - (t + i * 0.7) % 2.1 }))
    };
    KEYS.forEach((k, i) => {
      const color = fx.render(k, ctx).map(Math.round).join(" ");
      keys[i].style.setProperty("--rgb", color);
    });
  }
  function tick(now) {
    if (now - last >= 40) {
      t += Math.min(100, now - last) * Number(speed.value) / 1e3;
      last = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(frame);
    label.textContent = select.selectedOptions[0].textContent;
    pause.textContent = playing ? "Pause" : "Play";
    last = performance.now();
    draw();
    if (playing && visible) frame = requestAnimationFrame(tick);
  }
  pause.onclick = () => {
    playing = !playing;
    update();
  };
  select.onchange = update;
  document.querySelector("#next").onclick = () => {
    select.selectedIndex = (select.selectedIndex + 1) % choices.length;
    update();
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(board);
  update();
  document.querySelectorAll("#demo [hidden]").forEach((el) => {
    el.hidden = false;
  });
})();
