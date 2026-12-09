import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { domCode, KEY_CODES } = require("../../electron/keys.cjs") as {
  domCode: (keycode: number) => string | undefined;
  KEY_CODES: string[];
};

describe("electron global scancode mapping", () => {
  it("maps standard 60% scancodes to DOM KeyboardEvent.code names", () => {
    expect(domCode(0x0001)).toBe("Escape");
    expect(domCode(0x0010)).toBe("KeyQ");
    expect(domCode(0x001e)).toBe("KeyA");
    expect(domCode(0x002c)).toBe("KeyZ");
    expect(domCode(0x0039)).toBe("Space");
    expect(domCode(0x0e1d)).toBe("ControlRight");
  });

  it("covers all 62 mapped scancodes and ignores unmapped keys", () => {
    expect(KEY_CODES).toHaveLength(62);
    expect(KEY_CODES).toContain("Backquote");
    expect(KEY_CODES).toContain("MetaRight");
    expect(domCode(0x9999)).toBeUndefined();
  });
});
