# Privacy in the development build

These notes apply to 1.0.1-preview.1. Earlier installers have different behavior.

Glowdeck uses local preferences for the selected effect, source mode, colors, audio style and animation parameters. Clear saved preferences in Privacy & capture to reset these. The app does not include analytics or send captures to a server. A browser opening a hosted web build contacts its host for resources.

## Input and output

- The Windows app can reconnect to a compatible wired K616 to stream lighting. Quit via the tray to close the app. Closing the window hides it.
- Reactive effects work inside the app. Global reactions on Windows require a checkbox and native confirmation. This includes password fields. The native hook sees key codes and keeps held-key state. The studio uses positions and times for up to six seconds of animation. It does not save typed text. Switch effects, disable the checkbox or stop capture to end background reactions.
- Wallpaper sync polls local wallpaper metadata every four seconds while enabled. Images and screen frames are sampled locally. Screen sharing uses the first available desktop screen in the Windows build.
- System audio uses display capture with loopback audio, so the OS may also grant a video track. The microphone is a separate source. Audio is analyzed locally in 14 frequency bands.
- Live sources can remain active in the tray. Stop all capture ends these sources and clears the image. The tray reload command also resets the studio. Windows lock unloads the studio. Unlock reloads preferences without automatically enabling background reactions, microphone, screen or wallpaper sync.
- Stopping capture does not erase OS-level device permissions. Manage those in your OS or browser. Do not share private images, keystrokes, recordings or sensitive log data in bug reports.

## 2.0 preview

Scene files contain lighting configuration and visual parameters. They cannot grant capture permissions. The local library, settings and rules are stored in the app profile. Clearing the draft and preferences preserves saved scenes. Delete unwanted scenes in Scenes. Exported files remain wherever you save them. JSON backups exclude app rules and captured media.

The desktop reads system idle time, battery state and Caps Lock state. App-name matching reads the foreground executable name once per second only after approval. No foreground titles are requested. Rules may contain app names you enter. Status file monitoring requires selecting one JSON file. Same-origin messages are optional. Stop all capture also ends foreground matching and the two status bridges. Locking Windows unloads the studio. Approximate solar coordinates are calculated locally for the session.

Choosing a monitor supersedes the single-screen description above when Windows reports multiple screens. WebM clips use synthetic content. Do not include sensitive information in scene names or painted patterns you share.
