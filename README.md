[**Glowdeck 2.0 preview**](https://github.com/thisisapurv/glowdeck/releases/tag/v2.0.0-preview.1) — [Studio guide and integrations](docs/STUDIO.md) · [Community presets](community/README.md). The download below is the earlier public release.

<p align="center">
  <img src="docs/banner.svg" alt="Glowdeck — Live RGB Studio for Redragon Fizz K616" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/thisisapurv/glowdeck/releases"><img src="https://img.shields.io/badge/platform-Windows%20%7C%20WebHID-b6ff3c?style=flat-square&labelColor=12121c" alt="Platform"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ff2fb3?style=flat-square&labelColor=12121c" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/keyboard-Redragon%20Fizz%20K616-48e5c2?style=flat-square&labelColor=12121c" alt="Redragon Fizz K616">
  <img src="https://img.shields.io/badge/effects-46%20modes-b6ff3c?style=flat-square&labelColor=12121c" alt="46 Effects">
</p>

<p align="center">
  <a href="https://github.com/thisisapurv/glowdeck/releases/download/v1.0.0/Glowdeck-1.0.0-x64-Setup.exe">
    <img src="https://img.shields.io/badge/Download%20for%20Windows-Glowdeck%20v1.0.0%20(.exe)-b6ff3c?style=for-the-badge&logo=windows&logoColor=b6ff3c&labelColor=1d1d2b" alt="Download Glowdeck v1.0.0 (.exe)">
  </a>
</p>

**Glowdeck** is an open-source, live per-key RGB lighting studio, wallpaper sync engine, and real-time audio visualizer built specifically for the **Redragon Fizz K616** 60% mechanical keyboard.

It runs both as a **Windows Desktop App** (with system tray support, global keystroke reactions, automatic desktop wallpaper sync, and system audio loopback) and as a **zero-install WebHID app** in Chrome or Edge.

---

[Privacy](PRIVACY.md) | [Security and signing](SECURITY.md) | [Feature roadmap](docs/FEATURES.md)

The changes described here are for the development build. The v1.0.0 installer predates these safeguards.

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
  - Right-click the tray icon to **Show/Hide**, **Reload Lighting Studio**, or **Quit Glowdeck**.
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

1. Download [Glowdeck-1.0.0-x64-Setup.exe](https://github.com/thisisapurv/glowdeck/releases/download/v1.0.0/Glowdeck-1.0.0-x64-Setup.exe) (or view all versions on [Releases](https://github.com/thisisapurv/glowdeck/releases)).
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

## Author & Collaborations

Created and maintained by **Apurv Bhavsar** ([@thisisapurv](https://github.com/thisisapurv)).

For collaborations, feature ideas, or inquiries, please email **[apurvadbhavsar@gmail.com](mailto:apurvadbhavsar@gmail.com)**.

## License

Released under the [MIT License](LICENSE).
