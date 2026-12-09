// Turns libuiohook scancodes into DOM KeyboardEvent.code names so reactive effects
// respond to keystrokes across any application.
const TABLE = new Map([
  [0x0001, "Escape"],
  [0x000c, "Minus"],
  [0x000d, "Equal"],
  [0x000e, "Backspace"],
  [0x000f, "Tab"],
  [0x001a, "BracketLeft"],
  [0x001b, "BracketRight"],
  [0x001c, "Enter"],
  [0x001d, "ControlLeft"],
  [0x0027, "Semicolon"],
  [0x0028, "Quote"],
  [0x0029, "Backquote"],
  [0x002a, "ShiftLeft"],
  [0x002b, "Backslash"],
  [0x0033, "Comma"],
  [0x0034, "Period"],
  [0x0035, "Slash"],
  [0x0036, "ShiftRight"],
  [0x0038, "AltLeft"],
  [0x0039, "Space"],
  [0x003a, "CapsLock"],
  [0x0e1d, "ControlRight"],
  [0x0e38, "AltRight"],
  [0x0e5b, "MetaLeft"],
  [0x0e5c, "MetaRight"],
  [0x0e5d, "ContextMenu"],
]);

[..."1234567890"].forEach((digit, i) => TABLE.set(0x02 + i, `Digit${digit}`));

for (const [first, letters] of [
  [0x10, "QWERTYUIOP"],
  [0x1e, "ASDFGHJKL"],
  [0x2c, "ZXCVBNM"],
]) {
  [...letters].forEach((letter, i) => TABLE.set(first + i, `Key${letter}`));
}

/** Returns the DOM `KeyboardEvent.code` for a libuiohook scancode, or `undefined` if not on the Fizz. */
const domCode = (keycode) => TABLE.get(keycode);

module.exports = { domCode, KEY_CODES: [...TABLE.values()] };
