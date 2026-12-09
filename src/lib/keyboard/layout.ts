export type RgbColor = readonly [number, number, number];

export interface FizzKey {
  readonly label: string;
  readonly code: string;
  readonly matrix: number;
  readonly x: number;
  readonly row: number;
  readonly w: number;
  readonly nx: number;
  readonly ny: number;
}

type KeySpec = readonly [label: string, width: number, matrix: number, code: string];

const RAW_ROWS: readonly (readonly KeySpec[])[] = [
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
    ["⌫", 2, 79, "Backspace"],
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
    ["\\", 1.5, 80, "Backslash"],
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
    ["Enter", 2.25, 81, "Enter"],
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
    ["Shift", 2.75, 82, "ShiftRight"],
  ],
  [
    ["Ctrl", 1.25, 5, "ControlLeft"],
    ["Win", 1.25, 11, "MetaLeft"],
    ["Alt", 1.25, 17, "AltLeft"],
    ["", 6.25, 35, "Space"],
    ["Alt", 1.25, 53, "AltRight"],
    ["Fn", 1.25, 59, "Fn"],
    ["Menu", 1.25, 65, "ContextMenu"],
    ["Ctrl", 1.25, 83, "ControlRight"],
  ],
];

/** Physical 61-key ANSI layout and hardware LED matrix indices for the Redragon Fizz K616. */
export const KEYS: readonly FizzKey[] = RAW_ROWS.flatMap((row, rowIdx) => {
  let x = 0;
  return row.map(([label, w, matrix, code]) => {
    const key: FizzKey = {
      label,
      code,
      matrix,
      x,
      row: rowIdx,
      w,
      nx: (x + w / 2) / 15,
      ny: (rowIdx + 0.5) / 5,
    };
    x += w;
    return key;
  });
});

export const KEY_BY_CODE = new Map<string, FizzKey>(KEYS.map((k) => [k.code, k]));

/** Live-lighting protocol header (`0x0A, 0x7A, 0x01`) for Feature Report 8. */
export const FRAME_HEADER = [10, 122, 1] as const;

/** Bytes after the report ID: 3 header bytes + 126 RGB slots (378 bytes). */
export const LIVE_FRAME_LENGTH = FRAME_HEADER.length + 378;

const clampByte = (value: number): number => {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
};

/**
 * Builds one live-lighting HID frame payload for Feature Report 8.
 * `colors` holds one RGB tuple per key in `KEYS` order; `brightness` scales 0..1.
 */
export function buildLiveFrame(colors: readonly RgbColor[], brightness = 1): Uint8Array<ArrayBuffer> {
  const frame = new Uint8Array(new ArrayBuffer(LIVE_FRAME_LENGTH));
  frame.set(FRAME_HEADER, 0);
  const scale = Number.isFinite(brightness) ? Math.min(1, Math.max(0, brightness)) : 1;

  KEYS.forEach((key, index) => {
    const color = colors[index];
    if (!color) return;
    const offset = FRAME_HEADER.length + key.matrix * 3;
    frame[offset] = clampByte(color[0] * scale);
    frame[offset + 1] = clampByte(color[1] * scale);
    frame[offset + 2] = clampByte(color[2] * scale);
  });

  return frame;
}
