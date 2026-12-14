# Glowdeck for Redragon Fizz K616

[![Try eight effects](https://img.shields.io/badge/Try_8_effects-In_your_browser-bafa49?style=for-the-badge)](https://thisisapurv.github.io/glowdeck/#demo) [![Windows](https://img.shields.io/badge/Windows_x64-Choose_a_build-adaaff?style=for-the-badge)](#choose-a-windows-build) [![MIT](https://img.shields.io/badge/License-MIT-525771?style=for-the-badge)](LICENSE)

Paint individual keys, combine effects, and sync a wired Redragon Fizz K616 to your wallpaper or music. Glowdeck is an independent, open-source project for Windows x64.

[Studio guide](docs/STUDIO.md) · [Share feedback](https://github.com/thisisapurv/glowdeck/issues/new?template=feedback.yml)

[![Glowdeck lighting simulation on a compact keyboard](docs/media/glowdeck.svg)](https://thisisapurv.github.io/glowdeck/#demo)

The website simulates all 61 keys without requesting keyboard, screen or microphone access. The full desktop studio includes 46 effects.

[![The Glowdeck layer editor with key selection, brushes and lighting controls](docs/layer-editor.png)](docs/STUDIO.md)

## Choose a Windows build

| Download | What to expect |
| --- | --- |
| [2.0 Preview 1](https://github.com/thisisapurv/glowdeck/releases/tag/v2.0.0-preview.1) | Layer editor, timelines, saved scenes, app rules and opt-in global typing reactions. The maintainer has tested this preview on a physical K616. |
| [1.0 Stable](https://github.com/thisisapurv/glowdeck/releases/tag/v1.0.0) | The original studio. It predates the preview's privacy controls. Typing effects can start monitoring across apps automatically. |

Both Windows installers are unsigned. Windows may display an unknown publisher warning. Compare the preview installer with SHA256SUMS.txt on the release page before installing. A checksum does not authenticate the publisher.

[Privacy](PRIVACY.md) · [Code signing policy](SECURITY.md) · [Contribute a scene](community/README.md)

## First scene in v2

1. Connect your K616 in wired mode. Close other RGB controllers, then open Glowdeck.
2. Select **Source → Effects → Aurora**. Under **Layers**, select **WASD**, add a **Solid** layer and choose a contrasting color.
3. Type a name above the preview and select **Save scene**. Switch saved scenes from the tray. Use **Stop all capture** to end live inputs or **Quit Glowdeck** to exit.

![Glowdeck studio with Thunderstorm selected](docs/media/studio.png)

*Thunderstorm in the 2.0 studio. Use the brightness and speed sliders to fine-tune the effect.*

## Features

- **46 Live Lighting Effects (30 FPS)**
  - **26 Custom Glowdeck Effects**: *Aurora, Plasma, Bonfire, Code Rain, Deep Ocean, Rainbow Spiral, Lava Lamp, Starfield, Comet, Heartbeat, Patrol, Sunset, Radar Sweep, Typing Ripples, Typing Sparks, Thunderstorm, Breathing Blend, Candy Stripes, Helix, Bouncing Orb, Rainfall, Vaporwave, Confetti, Tide, Pinwheel, Still Gradient*.
  - **20 Factory Presets**: Faithful live-mode recreations of all 20 onboard Fizz K616 modes (*Fixed On, Respire, Rainbow, Flash Away, Raindrops, Rainbow Wheel, Ripples Shining, Stars Twinkle, Shadow Disappear, Retro Snake, Neon Stream, Reaction, Sine Wave, Retina Scanning, Rotating Windmill, Colorful Waterfall, Blossoming, Rotating Storm, Collision, Perfect*).
- **System-Wide Typing Reactions** *(Windows App)*
  - Effects like *Typing Ripples*, *Typing Sparks*, *Radar Sweep*, *Flash Away*, *Shadow Disappear*, and *Reaction* can optionally respond to keystrokes across applications—not only when Glowdeck is focused.
- **Wallpaper Sync & Live Screen Mirror**
  - Once selected, follows your active Windows desktop wallpaper (including slideshows) and maps its colors across your 61 keys.
  - Supports custom image uploads, **Slow drift** panning, **Color boost** saturation scaling (`1.0×`–`3.0×`), and **Live Screen Mirroring** to match movies, games, or your desktop in real time.
- **14-Band Sound Visualizer**
  - Real-time FFT audio analysis across 14 logarithmic frequency bands (`45 Hz` – `12 kHz`) from either **Computer sound** (system loopback) or **Microphone**.
  - Three visualizer styles: **Bars**, **Mirror wave**, and **Bass pulse**.
- **System Tray & Background Operation**
  - Closing the Glowdeck window minimizes it cleanly to the **Windows System Tray** while keeping your keyboard lighting active at full 30 FPS.
  - Right-click the tray icon to **Show/Hide**, **Stop capture and reload studio**, or **Quit Glowdeck**.
- **Interactive On-Screen Preview**
  - Preview and test every effect, color palette, and typing ripple right in the UI—even before plugging in your keyboard.
- **Proper Windows Installer**
  - Packaged with an NSIS installer so Glowdeck appears cleanly in **Control Panel → Programs and Features** and **Windows Settings → Installed apps**, with Start Menu/Desktop shortcuts and a clean uninstaller.

---

## Hardware Compatibility

| Requirement | Details |
| --- | --- |
| **Keyboard** | Redragon Fizz K616 (60% ANSI, 61 keys) |
| **Connection** | Wired USB cable (WebHID `VID: 0x258A`, `PID: 0x0049`) |
| **Conflict Note** | Close the official Redragon software before connecting so it doesn't hold an exclusive HID lock |

> Lighting frames are streamed live in volatile memory (`Feature Report 8`) and nothing is flashed onto your keyboard's onboard storage. When Glowdeck quits or disconnects, your keyboard returns to its saved hardware profile.

---

## Quick Start

### Option 1: Windows Desktop App (Recommended)

1. Choose a [Windows build](#choose-a-windows-build). Quit any previous Glowdeck instance from the tray before installing.
2. Run the installer (Glowdeck registers in **Control Panel → Programs and Features** and adds Start Menu & Desktop shortcuts).
3. Plug your Redragon Fizz K616 in via USB and click **Connect keyboard**.
4. Close the window anytime with `×` to keep Glowdeck running in the **system tray**; right-click the tray icon and select **Quit Glowdeck** to exit completely.

### Option 2: Run From Source

#### Prerequisites
- [Node.js](https://nodejs.org/) 24 or 26 (locally tested with v26)
- npm 10+

#### Setup & Run

```bash
git clone https://github.com/thisisapurv/glowdeck.git
cd glowdeck
npm ci
```

Run in the browser (Chrome / Edge):

```bash
npm run dev
```

Or build and launch the Electron desktop app:

```bash
npm run icons
npm run electron:start
```

Build the Windows NSIS installer (`release/Glowdeck-<version>-x64-Setup.exe`):

```bash
npm run dist:win
```

---

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md) — Desktop shell, Web Worker render loop, and security model
- [Redragon Fizz K616 HID Protocol](docs/HID_PROTOCOL.md) — USB Feature Report 8 payload structure and 61-key matrix map
- [Contributing Guide](CONTRIBUTING.md) — How to add new lighting shaders and run tests
- [Changelog](CHANGELOG.md) — Version history

---

## Troubleshooting

- **"Couldn't open the keyboard"**: Close the official Redragon software from the system tray and reconnect via USB cable (not 2.4 GHz/Bluetooth).
- **Keyboard doesn't light up after minimizing**: Make sure you clicked `×` (which hides Glowdeck to the system tray) rather than **Quit Glowdeck** from the tray menu.
- **No sound in Computer sound mode**: In browser mode, make sure **"Share audio"** is toggled on in the picker; in the Windows desktop app, system loopback audio is captured automatically.

---

## Help test the preview

Paint WASD, switch to a different scene from the tray and switch back. Do the same four keys return to the colors you chose? [Report a mismatch](https://github.com/thisisapurv/glowdeck/issues/new) with your Glowdeck version, Windows version, keyboard revision if known, and what you saw.

## Author & Collaborations

Created and maintained by **Apurv Bhavsar** ([@thisisapurv](https://github.com/thisisapurv)).

For collaborations, feature ideas, or inquiries, please email **[apurvadbhavsar@gmail.com](mailto:apurvadbhavsar@gmail.com)**.

## License

Released under the [MIT License](LICENSE).
