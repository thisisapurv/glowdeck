# Redragon Fizz K616 Live Lighting Protocol

Glowdeck drives the **Redragon Fizz K616** in real time over USB HID without flashing onboard EEPROM memory. Because frames are volatile, lighting returns to the keyboard's onboard profile as soon as Glowdeck disconnects or exits.

## USB HID Identifiers

| Property | Value |
| --- | --- |
| **Vendor ID** | `0x258A` (`9610`) |
| **Product ID** | `0x0049` (`73`) |
| **Interface Selection** | Collection containing Feature Report ID `8` |
| **Transport** | `HIDDevice.sendFeatureReport(8, frame)` |

> **Note:** The Redragon Fizz K616 enumerates multiple HID interfaces (standard boot keyboard, media keys, and vendor lighting). Only the collection advertising `featureReports` with `reportId === 8` accepts live RGB frames.

## Frame Format (381 Bytes)

The payload passed to `sendFeatureReport(8, frame)` is `381` bytes:

| Byte Offset | Length | Description |
| --- | --- | --- |
| `0..2` | 3 bytes | Fixed command header: `[0x0A, 0x7A, 0x01]` (`[10, 122, 1]`) |
| `3..380` | 378 bytes | `126` RGB triplets (`R, G, B` each `0..255`), indexed by hardware matrix slot |

For any key with matrix index $m \in [0, 125]$:

```text
offset = 3 + (m * 3)
frame[offset]     = Red   (0..255)
frame[offset + 1] = Green (0..255)
frame[offset + 2] = Blue  (0..255)
```

## 61-Key ANSI Matrix Map

The Fizz K616 uses sparse column-major matrix indices spaced by 6 per column across its 5 rows (`row 0..4`):

| Row | Keys `(Label: Matrix Index)` |
| --- | --- |
| **Row 0** | `Esc: 1`, `1: 7`, `2: 13`, `3: 19`, `4: 25`, `5: 31`, `6: 37`, `7: 43`, `8: 49`, `9: 55`, `0: 61`, `-: 67`, `=: 73`, `Backspace: 79` |
| **Row 1** | `Tab: 2`, `Q: 8`, `W: 14`, `E: 20`, `R: 26`, `T: 32`, `Y: 38`, `U: 44`, `I: 50`, `O: 56`, `P: 62`, `[: 68`, `]: 74`, `\: 80` |
| **Row 2** | `Caps: 3`, `A: 9`, `S: 15`, `D: 21`, `F: 27`, `G: 33`, `H: 39`, `J: 45`, `K: 51`, `L: 57`, `;: 63`, `': 69`, `Enter: 81` |
| **Row 3** | `LShift: 4`, `Z: 10`, `X: 16`, `C: 22`, `V: 28`, `B: 34`, `N: 40`, `M: 46`, `,: 52`, `.: 58`, `/: 64`, `RShift: 82` |
| **Row 4** | `LCtrl: 5`, `Win: 11`, `LAlt: 17`, `Space: 35`, `RAlt: 53`, `Fn: 59`, `Menu: 65`, `RCtrl: 83` |
