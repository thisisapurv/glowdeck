# Glowdeck Architecture

Glowdeck consists of two tightly decoupled layers: a **browser-capable React RGB studio** (`src/`) and an **optional Electron desktop shell** (`electron/`).

```
+-------------------------------------------------------------------+
| Electron Shell (electron/main.cjs)                                |
|                                                                   |
|  - Loopback HTTP Server (127.0.0.1:<port>)                        |
|  - Session Permissions (WebHID VID 0x258A / PID 0x0049, media)    |
|  - /__glowdeck/wallpaper  -> Windows TranscodedWallpaper / Reg    |
|  - /__glowdeck/keys       -> SSE stream from uiohook-napi         |
|  - System Tray & Lifecycle -> Minimize-on-close, Show/Reload/Quit |
+----------------------------------+--------------------------------+
                                   | http://127.0.0.1:<port>
                                   v
+-------------------------------------------------------------------+
| React + TypeScript Studio (src/)                                  |
|                                                                   |
|  Web Worker (30 FPS tick)                                         |
|    |-- Effects Mode   : 46 shaders + key press history            |
|    |-- Wallpaper Mode : 45x15 canvas sampler (image/screen/drift) |
|    +-- Audio Mode     : 14-band Web Audio FFT (mic / loopback)    |
|                                                                   |
|  Output Pipeline                                                  |
|    |-- DOM Preview    : CSS --led variable per keycap             |
|    +-- WebHID Frame   : 381-byte Feature Report 8 -> Fizz K616    |
+-------------------------------------------------------------------+
```

## Key Design Decisions

### 1. Background-Resilient 30 FPS Timing
Browsers throttle `requestAnimationFrame` and `setInterval` inside hidden or backgrounded tabs/windows. Glowdeck drives its render loop from an inline **Web Worker** (`setInterval(..., 33)`) combined with `backgroundThrottling: false` on Electron's `BrowserWindow`, so live effects keep animating smoothly on the physical keyboard even when the app is minimized to the system tray.

### 2. Zero-Backend-USB Separation
The Electron main process never opens raw HID handles directly. All USB communication stays inside `src/lib/keyboard/` using standard **WebHID**, while Electron automatically grants device permission strictly to the local loopback origin (`127.0.0.1`) and selects the specific HID collection exposing Feature Report `8`. This keeps the exact same codebase runnable directly in Chrome or Edge.

### 3. Desktop Capability Bridges
When running inside the Electron shell, two local endpoints unlock OS-level features that browsers restrict:
- `GET/HEAD /__glowdeck/wallpaper`: Reads Windows' active `TranscodedWallpaper` (supporting slideshows) or `HKCU\Control Panel\Desktop\WallPaper` registry key, returning an `x-wallpaper-version` header so the UI polls efficiently every 4 seconds.
- `GET /__glowdeck/keys`: Streams global keydown events via Server-Sent Events (`EventSource`) using `uiohook-napi` and `electron/keys.cjs`. Access is gated by a per-launch cryptographically random `HttpOnly`, `SameSite=Strict` cookie (`glowdeck_keys`) so external processes on the machine cannot read keystrokes.

### 4. System Tray & Window Lifecycle
Closing the main window prevents default teardown (`event.preventDefault()`) and hides the window to the Windows notification area (`Tray`). A single-instance lock (`app.requestSingleInstanceLock()`) ensures launching Glowdeck again focuses the existing window rather than spawning a duplicate process that would contend for the USB HID interface.
