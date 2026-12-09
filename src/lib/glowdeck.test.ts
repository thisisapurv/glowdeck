import { describe, expect, it } from "vitest";
import { EFFECTS, FACTORY_EFFECTS, GLOWDECK_EFFECTS } from "./effects/presets";
import { buildLiveFrame, FRAME_HEADER, KEY_BY_CODE, KEYS, LIVE_FRAME_LENGTH } from "./keyboard/layout";
import { DEFAULTS, parseSettings } from "./settings";

describe("keyboard layout & live frame", () => {
  it("defines all 61 keys of the Redragon Fizz K616 with unique matrix indices", () => {
    expect(KEYS).toHaveLength(61);
    const matrices = new Set(KEYS.map((k) => k.matrix));
    expect(matrices.size).toBe(61);
    expect(KEY_BY_CODE.get("Space")?.matrix).toBe(35);
    expect(KEY_BY_CODE.get("Escape")?.matrix).toBe(1);
  });

  it("builds a 381-byte live frame with header and brightness scaling", () => {
    const colors = KEYS.map(() => [200, 100, 50] as const);
    const frame = buildLiveFrame(colors, 0.5);

    expect(frame.byteLength).toBe(LIVE_FRAME_LENGTH);
    expect(frame.byteLength).toBe(381);
    expect([frame[0], frame[1], frame[2]]).toEqual([...FRAME_HEADER]);

    const escOffset = FRAME_HEADER.length + 1 * 3;
    expect(frame[escOffset]).toBe(100);
    expect(frame[escOffset + 1]).toBe(50);
    expect(frame[escOffset + 2]).toBe(25);
  });
});

describe("lighting effects", () => {
  it("contains 26 custom effects and 20 factory modes", () => {
    expect(GLOWDECK_EFFECTS).toHaveLength(26);
    expect(FACTORY_EFFECTS).toHaveLength(20);
    expect(EFFECTS).toHaveLength(46);
  });

  it("renders finite RGB values for every effect across all keys", () => {
    const ctx = {
      t: 1.5,
      now: 10,
      c1: [182, 255, 60] as const,
      c2: [255, 47, 179] as const,
      presses: [{ nx: 0.5, ny: 0.5, at: 9.8 }],
    };

    for (const effect of EFFECTS) {
      for (const key of KEYS) {
        const rgb = effect.render(key, ctx);
        expect(rgb).toHaveLength(3);
        expect(Number.isFinite(rgb[0])).toBe(true);
        expect(Number.isFinite(rgb[1])).toBe(true);
        expect(Number.isFinite(rgb[2])).toBe(true);
      }
    }
  });
});

describe("settings parser", () => {
  const ids = EFFECTS.map((e) => e.id);

  it("falls back to defaults on null or invalid JSON", () => {
    expect(parseSettings(null, ids)).toEqual(DEFAULTS);
    expect(parseSettings("{bad json", ids)).toEqual(DEFAULTS);
  });

  it("clamps out-of-range numeric values and preserves valid overrides", () => {
    const parsed = parseSettings(
      JSON.stringify({
        mode: "audio",
        effectId: "plasma",
        brightness: 999,
        speed: 0.01,
        color1: "#AABBCC",
        followDesktop: true,
      }),
      ids,
    );

    expect(parsed.mode).toBe("audio");
    expect(parsed.effectId).toBe("plasma");
    expect(parsed.brightness).toBe(100);
    expect(parsed.speed).toBe(0.25);
    expect(parsed.color1).toBe("#aabbcc");
    expect(parsed.followDesktop).toBe(true);
  });
});
