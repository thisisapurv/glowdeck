# Glowdeck 2.0.0-preview.1

This is an unsigned development preview. The installed 1.0.0 and the earlier 1.0.1 preview are separate builds. Quit the existing instance from the tray before trying the preview. The desktop app can automatically reconnect to an authorized K616. For hardware-free experiments, disconnect the keyboard or use the browser preview without granting device access.

## Make a layered scene

1. Open Source and pick an effect. Wallpaper sync also works as a base. Permissions are session-only.
2. Open Layers, select WASD, then add Solid. Pick a color and lower the opacity. Select None before adding a full-board layer.
3. Choose Paint and click keys with Brush, or use Select, a row and Fill selection. Pick samples the displayed color before master brightness. A mask with no keys applies to the whole board. Undo covers layer and scene-parameter edits.
4. Add Spectrum and select Demo music. For actual playback choose Computer sound. Windows loopback follows the default output device. Use Tuning to open Windows Sound, then restart the audio source. A screen chooser appears on a multi-monitor desktop. The audio path also requests a display stream.
5. Under Timeline add a timeline layer, edit stops and choose an easing curve. Multiple timeline layers share a color track. Fit 16 beats sets duration from BPM. Export WebM creates up to 15 seconds of synthetic lighting without microphone, screen or key data. Live sources are approximated. The clip is not a capture of your screen.
6. Type a name in the top bar and save. Saving a matching name updates that entry. The last working draft is retained separately. Scenes supports 48 entries, copies, favorites and versioned JSON. Review names before merging or replacing. Undo library change restores the last deletion or import for the session. Backups contain saved scenes, not local rules, image files or permissions.
7. Save two or more scenes to use Timeline playlists. Play follows library order or shuffle. Choosing a scene ends ongoing live sources. A scene needing live input stays dark until you explicitly start its source again.

## Daily use

- Automation rules compare local time and optionally the foreground executable name, such as Code.exe. Identical start and end times cover the entire day. The first matching rule wins. Move a rule to First to change priority. Run rules and foreground access must be enabled each session. Manual scene selection pauses matching until Manual override is cleared.
- The tray changes the master brightness limit, toggles blackout and loads saved scenes. Blackout sends dark frames. Use Stop all capture to end sources. Quit exits the app.
- Enter approximate latitude and longitude for optional offline solar tracking. These are session-only. Otherwise evening warmth follows a fixed local schedule. Battery and system idle readings require the desktop build.
- In Automation, Caps Lock colors Caps. Focus counts down on the number row. Hold Ctrl in the studio for Code or Design shortcuts. Meeting, mute and build flags can be set manually or by integrations. These indicators do not detect or control a microphone by themselves.
- In Tuning, choose alternative key legends, adjust brightness, reduce flashes, select a palette, set gamma and smoothing, crop a screen and tune 14 bands. Reduced flashing smooths changes and disables beat flashes. It cannot guarantee safe exposure to flashing light.
- Sync authorized K616 keyboards opens compatible interfaces already visible to WebHID. Re-run after adding or replacing boards. The keyboard protocol and geometry remain K616 only. Alternative legends change the preview and do not remap typing.

## Integrations

A local program can write a JSON file up to 4096 bytes. Select it under Automation. Glowdeck polls once per second and applies changed status values. Choose a dedicated file, never a file containing secrets. This example assumes a scene named Arcade dusk has been saved.

```json
{"scene":"Arcade dusk","muted":true,"meeting":false,"build":"Success"}
```

Allowed build values are Success, Failed and the empty string. Omit fields to leave their state alone. A web companion on the same origin can instead use the following JavaScript after the user enables same-origin messages.

```js
const channel = new BroadcastChannel("glowdeck-v1")
channel.postMessage({scene:"Arcade dusk", meeting:true})
channel.close()
```

No Spotify login, remote account sync or cloud gallery is included. Community submissions use reviewed JSON in the community folder and ship with the next build. The bundled Polar signal preset is an example.

## Validation

The source passed TypeScript, 22 unit tests, a production web build and a production dependency audit. An isolated Electron smoke test with device permissions denied exercised rendering, painting, saving, blackout, recall, demo music, layers, gallery and playlists. Multi-device unit tests used mocks. The installer, physical multi-device output, Windows foreground tracking, tray actions, OS media permissions and long sessions still require real-world testing. The installer uses the existing app identity and may replace a previous installation. Retain your previous installer and export scenes before switching versions.
