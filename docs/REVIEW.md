# Review of Glowdeck 1.0.1-preview.1

Source snapshot from https://github.com/thisisapurv/glowdeck/commit/ff68ef51fc655e570a5a390243e06515dd75b0ff

## Review scope and decisions

- Reviewed the desktop lifecycle, permissions, global input, wallpaper, React studio, settings, workers, WebHID, effects, preview, audio and screen sources, tests and packaging. This is a development review, not an independent audit or a line-by-line certification of all dependencies.
- Preserved the K616 protocol, frame layout, existing colors and presets. Existing tests cover the 61-key layout, 381-byte frame and finite RGB outputs across 46 effects. Removed stale device listeners and guarded late write completions and overlapping connection attempts.
- Replaced loopback serving with an internal session route and restricted preload bridge. Retained the original origin for saved preferences. No listener, local API token, port rate limiter or network update service is needed.
- The production renderer uses an explicit sandbox, restricted navigation, a CSP and a bundled timer worker. Development Vite refresh has separate behavior. The preview avoids redundant LED style writes. No FPS or CPU benchmark was run.
- Reviewed saved settings validation, limited stored JSON, restricted imported image types and sizes, and prevented automatic capture restoration. A single preferences record is kept. There are no user account credentials, downloadable profiles, firmware updates or rotating diagnostic files to protect. The separate legacy PowerShell script is outside this source tree and was not distributed or changed.
- Added cancellation guards and cleanup for delayed sources, playback errors and audio setup failures. Switching source tabs now stops capture and discards the current image. Windows lock resets the renderer. This is deliberate and can interrupt lighting.
- Existing native input library is retained for optional global effects. Unpacked native components still rely on installation permissions and distribution trust.

## Evidence and open items

- Local TypeScript, Vitest (14 tests), web production build, isolated Electron smoke test with HID permissions denied, NSIS packaging and executable fuse checks completed. The smoke test checks studio text and an actual LED style update. It does not test the packaged installer.
- Production npm audit returned zero known findings. The full audit reported 12 development dependency findings (11 moderate and one high), involving glob, minimatch and tar through packaging tools. Review upstream updates before distribution. No forced major overrides or dependency downgrades applied.
- The CycloneDX inventory covers production npm dependencies. It excludes Electron runtime internals and build tools. GitHub automation is staged locally only. No account settings, external releases or signing identities were changed.
- Before a stable release, test installation, uninstall and rollback in a clean Windows account. Verify K616 unplug and reconnect during animation, repeated global opt-in and cancellation, tray stop, lock and unlock, wallpaper changes, microphone refusal, display capture and audio playback. Check sustained CPU and memory over an hour. Test Chrome and Edge separately.
- Keep 1.0.0 available for rollback. Preview preferences share the existing origin. Back up preferences before trying it. Do not run both desktop versions at once.
