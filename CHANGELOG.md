# Changelog

All notable changes to Glowdeck are documented in this file.

## [2.0.0-preview.1] - 2026-12-13

Build lighting scenes with up to 12 layers, paint individual keys, animate colors on a timeline and switch scenes from the tray. Explore the new gallery, audio tuning, schedules, local integrations and optional app matching.

- Added a sandboxed desktop bridge, explicit background typing consent and capture controls.
- Added scene import validation, regression tests, production dependency checks and build workflows.
- Windows x64 preview is unsigned. See [testing and limitations](docs/STUDIO.md).

## [1.0.0] - 2026-12-09

### Added
- **46 Live Lighting Effects (30 FPS)**: 26 custom Glowdeck shaders and all 20 Redragon Fizz K616 factory presets in live mode.
- **System-Wide Typing Reactions**: Reactive effects (*Typing Ripples*, *Typing Sparks*, *Radar Sweep*, *Flash Away*, *Shadow Disappear*, *Reaction*) respond globally across all Windows applications via `uiohook-napi`.
- **Wallpaper Sync & Live Screen Mirror**: Automatic Windows desktop wallpaper syncing (including slideshows), custom picture upload, slow drift mode, color boost (`1.0×`–`3.0×`), and live screen mirroring.
- **14-Band Sound Visualizer**: Real-time FFT audio visualizer for computer loopback audio and microphone with *Bars*, *Mirror wave*, and *Bass pulse* styles.
- **Windows System Tray Integration**: Closing the window minimizes Glowdeck to the system tray so live lighting continues running in the background; right-click the tray icon to **Show/Hide**, **Reload Lighting Studio**, or **Quit Glowdeck**.
- **Windows NSIS Installer**: Full Windows installer (`electron-builder`) with **Control Panel → Programs and Features** / **Settings → Apps** registration, Start Menu & Desktop shortcuts, and uninstaller.
- **Reset Lighting Settings**: One-click reset button in the studio sidebar.
- **Testing & Documentation**: Vitest unit test suite, strict TypeScript configuration, `cspell` spellcheck config, GitHub Actions CI workflow, `README.md`, `docs/ARCHITECTURE.md`, `docs/HID_PROTOCOL.md`, `CONTRIBUTING.md`, and MIT `LICENSE`.
