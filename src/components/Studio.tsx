import { useDeck } from "./useDeck";
import { blend, rgb } from "../lib/scene";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Cable,
  ImageUp,
  Mic,
  MonitorPlay,
  MonitorSpeaker,
  RotateCcw,
  Square,
  Unplug,
  Wallpaper,
} from "lucide-react";
import { EFFECTS, FACTORY_EFFECTS, GLOWDECK_EFFECTS, type KeyPress } from "../lib/effects/presets";
import {
  synchronizeKeyboards,
  connectKeyboard,
  isWebHidSupported,
  KeyboardError,
  onKeyboardPlugged,
  reconnectKeyboard,
  type ConnectedKeyboard,
} from "../lib/keyboard/hid";
import { buildLiveFrame, KEY_BY_CODE, KEYS, type RgbColor } from "../lib/keyboard/layout";
import { DEFAULTS, parseSettings, STORAGE_KEY, type LightingMode, type WallpaperMotion } from "../lib/settings";
import {
  renderAudio,
  SourceError,
  startAudio,
  type AudioKind,
  type AudioMeter,
  type AudioStyle,
} from "../lib/sources/audio";
import { listenDesktopKeys } from "../lib/sources/keys";
import {
  checkDesktopWallpaper,
  createPictureSampler,
  loadDesktopWallpaper,
  startScreenMirror,
  type PictureSampler,
  type ScreenMirror,
} from "../lib/sources/wallpaper";
import { cn } from "../lib/utils";
import { KeyboardPreview } from "./KeyboardPreview";

/** A few missed frames are normal over busy USB ports; only disconnect on sustained silence. */
const MAX_MISSED_FRAMES = 15;

const MODES: readonly { id: LightingMode; label: string }[] = [
  { id: "effects", label: "Effects" },
  { id: "wallpaper", label: "Wallpaper sync" },
  { id: "audio", label: "Sound visualizer" },
];

const EFFECT_GROUPS = [
  { title: "Glowdeck effects", effects: GLOWDECK_EFFECTS },
  { title: "Factory modes", effects: FACTORY_EFFECTS },
] as const;

const AUDIO_STYLES: readonly { id: AudioStyle; label: string }[] = [
  { id: "bars", label: "Bars" },
  { id: "wave", label: "Mirror wave" },
  { id: "pulse", label: "Bass pulse" },
];

const hexToRgb = (hex: string): RgbColor => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-md border px-3 py-2 text-left text-sm transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-secondary text-secondary-foreground hover:border-primary/60",
      )}
    >
      {children}
    </button>
  );
}

function ActionButton({
  onClick,
  children,
  primary,
  disabled,
}: {
  onClick: () => void;
  children: ReactNode;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50",
        primary
          ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
          : "border-border bg-secondary text-secondary-foreground hover:border-primary/60",
      )}
    >
      {children}
    </button>
  );
}

export function Studio() {
  const [mode, setMode] = useState<LightingMode>(DEFAULTS.mode);
  const [effectId, setEffectId] = useState<string>(DEFAULTS.effectId);
  const [brightness, setBrightness] = useState<number>(DEFAULTS.brightness);
  const [speed, setSpeed] = useState<number>(DEFAULTS.speed);
  const [color1, setColor1] = useState<string>(DEFAULTS.color1);
  const [color2, setColor2] = useState<string>(DEFAULTS.color2);
  const [motion, setMotion] = useState<WallpaperMotion>(DEFAULTS.motion);
  const [vivid, setVivid] = useState<number>(DEFAULTS.vivid);
  const [restored, setRestored] = useState(false);

  const [desktop, setDesktop] = useState(false);
  const [followDesktop, setFollowDesktop] = useState<boolean>(DEFAULTS.followDesktop);
  const [pictureUrl, setPictureUrl] = useState<string>();
  const [screenOn, setScreenOn] = useState(false);

  const [audioKind, setAudioKind] = useState<AudioKind>();
  const [audioStyle, setAudioStyle] = useState<AudioStyle>(DEFAULTS.audioStyle);

  const [keyboardName, setKeyboardName] = useState<string>();
  const [connecting, setConnecting] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [supported, setSupported] = useState(true);

  const deck = useDeck(
    { mode, effectId, brightness, speed, color1, color2, motion, vivid, audioStyle, followDesktop: false },
    (b) => {
      stopCapture();
      setMode(b.mode);
      setEffectId(b.effectId);
      setBrightness(b.brightness);
      setSpeed(b.speed);
      setColor1(b.color1);
      setColor2(b.color2);
      setMotion(b.motion);
      setVivid(b.vivid);
      setAudioStyle(b.audioStyle);
    },
    setNotice,
    !!keyboardName,
  );
  const effect = EFFECTS.find((e) => e.id === effectId) ?? EFFECTS[0];

  const settings = useRef({
    mode,
    effect,
    brightness,
    speed,
    color1,
    color2,
    motion,
    vivid,
    audioStyle,
  });
  settings.current = {
    mode,
    effect,
    brightness,
    speed,
    color1,
    color2,
    motion,
    vivid,
    audioStyle,
  };

  const keyEls = useRef<(HTMLButtonElement | null)[]>([]);
  const keyboard = useRef<ConnectedKeyboard | null>(null);
  const presses = useRef<KeyPress[]>([]);
  const audioRequest = useRef(0);
  const captureId = useRef(0);
  const audio = useRef<AudioMeter | null>(null);
  const sampler = useRef<PictureSampler | null>(null);
  const samplerStale = useRef(false);
  const screen = useRef<ScreenMirror | null>(null);
  const manualOff = useRef(false);
  const choosing = useRef(false);
  const reconnecting = useRef(Promise.resolve());
  const pictureUrlRef = useRef<string | undefined>(undefined);
  pictureUrlRef.current = pictureUrl;

  useEffect(() => {
    setSupported(isWebHidSupported());
  }, []);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      // Storage may be unavailable in restricted contexts.
    }
    const parsed = parseSettings(
      saved,
      EFFECTS.map((e) => e.id),
    );
    setMode(parsed.mode);
    setEffectId(parsed.effectId);
    setBrightness(parsed.brightness);
    setSpeed(parsed.speed);
    setColor1(parsed.color1);
    setColor2(parsed.color2);
    setMotion(parsed.motion);
    setVivid(parsed.vivid);
    setAudioStyle(parsed.audioStyle);
    setFollowDesktop(false);
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          mode,
          effectId,
          brightness,
          speed,
          color1,
          color2,
          motion,
          vivid,
          audioStyle,
          followDesktop: false,
        }),
      );
    } catch {
      // Ignore quota or privacy-mode errors.
    }
  }, [restored, mode, effectId, brightness, speed, color1, color2, motion, vivid, audioStyle, followDesktop]);

  useEffect(() => {
    return () => {
      if (pictureUrlRef.current) URL.revokeObjectURL(pictureUrlRef.current);
    };
  }, []);

  const attach = useCallback((kb: ConnectedKeyboard) => {
    kb.onDisconnect(() => {
      if (keyboard.current !== kb) return;
      keyboard.current = null;
      setKeyboardName(undefined);
      setNotice("The keyboard was unplugged. Plug it back in and Glowdeck picks it up again.");
    });
    keyboard.current = kb;
    setKeyboardName(kb.name);
    setNotice(undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const tryReconnect = () => {
      reconnecting.current = reconnecting.current.then(async () => {
        if (cancelled || choosing.current || keyboard.current || manualOff.current) return;
        const kb = await reconnectKeyboard().catch(() => undefined);
        if (!kb) return;
        if (cancelled || choosing.current || keyboard.current || manualOff.current) {
          if (!keyboard.current) await kb.close().catch(() => undefined);
          return;
        }
        attach(kb);
      });
    };

    tryReconnect();
    const stop = onKeyboardPlugged(tryReconnect);
    return () => {
      cancelled = true;
      stop();
    };
  }, [attach]);

  useEffect(() => {
    const bands = new Float32Array(14);
    const colors: RgbColor[] = KEYS.map(() => [0, 0, 0]);
    let last = performance.now() / 1000;
    let t = 0;
    let sending: ConnectedKeyboard | undefined;
    let displayed = "";
    let previous: ConnectedKeyboard | null = null;
    let missed = 0;

    let lastCrop = -1;
    const tick = () => {
      const s = settings.current;
      const now = performance.now() / 1000;
      if (now - last < 0.025) return;
      t += (now - last) * s.speed;
      last = now;

      const { s: scene, config, scale, demo } = deck.live.current;
      if (audio.current && !demo) audio.current.read(bands);
      else bands.fill(0);
      const levels = deck.player.analyze(scene, bands, now, demo);
      presses.current = presses.current.filter((p) => now - p.at < 6).slice(-160);
      const c1 = hexToRgb(s.color1);
      const c2 = hexToRgb(s.color2);

      if (s.mode === "effects" && s.effect) {
        const ctx = { t, now, c1, c2, presses: presses.current };
        KEYS.forEach((k, i) => {
          colors[i] = s.effect.render(k, ctx);
        });
      } else if (s.mode === "wallpaper") {
        const pic = sampler.current;
        const moving = screen.current !== null || s.motion === "drift";
        if (pic && (moving || samplerStale.current || lastCrop !== scene.crop)) {
          pic.update(screen.current === null && s.motion === "drift" ? t * 0.03 : undefined, scene.crop);
          lastCrop = scene.crop;
          samplerStale.current = false;
        }
        KEYS.forEach((k, i) => {
          colors[i] = pic ? pic.sample(k, s.vivid, scene.edge, scene.bars) : [0, 0, 0];
        });
      } else {
        KEYS.forEach((k, i) => {
          const tone = scene.tint ? rgb(scene.bands[Math.min(13, Math.floor(k.nx * 14))]) : undefined;
          colors[i] = renderAudio(k, levels, s.audioStyle, tone || c1, tone ? blend([0, 0, 0], tone, 0.55) : c2);
        });
      }

      deck.player.draw(scene, colors, now, presses.current, config);
      const level = scale;
      KEYS.forEach((_, i) => {
        const el = keyEls.current[i];
        const c = colors[i];
        if (!el || !c) return;
        const r = Math.min(255, Math.max(0, c[0] * level)) | 0;
        const g = Math.min(255, Math.max(0, c[1] * level)) | 0;
        const b = Math.min(255, Math.max(0, c[2] * level)) | 0;
        const led = `rgb(${r} ${g} ${b})`;
        if (el.style.getPropertyValue("--led") !== led) el.style.setProperty("--led", led);
      });

      const kb = keyboard.current;
      if (kb && kb.name !== displayed) {
        displayed = kb.name;
        setKeyboardName(kb.name);
      }
      if (previous !== kb) {
        missed = 0;
        previous = kb;
      }
      if (kb && sending !== kb) {
        sending = kb;
        kb.send(buildLiveFrame(colors, level))
          .then(() => {
            if (keyboard.current === kb) missed = 0;
          })
          .catch(() => {
            if (keyboard.current !== kb || ++missed < MAX_MISSED_FRAMES) return;
            missed = 0;
            keyboard.current = null;
            void kb.close().catch(() => undefined);
            setKeyboardName(undefined);
            setNotice("The keyboard stopped answering. Check the cable, then connect again.");
          })
          .finally(() => {
            if (sending === kb) sending = undefined;
          });
      }
    };

    const worker = new Worker(new URL("../lib/ticker.worker.ts", import.meta.url));
    worker.onmessage = tick;

    const onKey = (e: KeyboardEvent) => {
      const k = KEY_BY_CODE.get(e.code);
      if (
        k &&
        !e.repeat &&
        ((settings.current.mode === "effects" && settings.current.effect?.reactive) ||
          deck.live.current.s.layers.some((l) => l.visible && EFFECTS.find((e) => e.id === l.kind)?.reactive))
      ) {
        presses.current.push({ nx: k.nx, ny: k.ny, at: performance.now() / 1000 });
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      worker.terminate();

      window.removeEventListener("keydown", onKey);
      void keyboard.current?.close().catch(() => undefined);
      keyboard.current = null;
    };
  }, []);

  const report = (error: unknown) => {
    setNotice(
      error instanceof KeyboardError || error instanceof SourceError
        ? error.message
        : "Something went wrong. Please try again.",
    );
  };

  const connect = async () => {
    setNotice(undefined);
    if (choosing.current || keyboard.current) return;
    choosing.current = true;
    setConnecting(true);
    try {
      manualOff.current = false;
      await reconnecting.current;
      if (!keyboard.current) attach(await connectKeyboard());
    } catch (e) {
      report(e);
    } finally {
      choosing.current = false;
      setConnecting(false);
    }
  };

  const disconnect = async () => {
    manualOff.current = true;
    const kb = keyboard.current;
    keyboard.current = null;
    setKeyboardName(undefined);
    await kb?.close().catch(() => undefined);
  };

  const synchronize = async () => {
    if (choosing.current) return;
    choosing.current = true;
    setConnecting(true);
    try {
      await disconnect();
      await reconnecting.current;
      attach(await synchronizeKeyboards());
      manualOff.current = false;
    } catch (e) {
      report(e);
    } finally {
      choosing.current = false;
      setConnecting(false);
    }
  };

  const stopScreen = useCallback(() => {
    screen.current?.stop();
    screen.current = null;
    sampler.current = null;
    setScreenOn(false);
  }, []);

  const showPicture = useCallback(
    (file: Blob) => {
      if (screen.current) stopScreen();
      const id = ++captureId.current;
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        if (id !== captureId.current) return URL.revokeObjectURL(url);
        sampler.current = createPictureSampler(img);
        samplerStale.current = true;
        setPictureUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return url;
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setNotice("That file couldn't be read as a picture.");
      };
      img.src = url;
    },
    [stopScreen],
  );

  const choosePicture = (file?: File) => {
    if (!file) return;
    if (
      file.size > 24 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp", "image/bmp"].includes(file.type)
    ) {
      setNotice("Choose a JPEG, PNG, WebP or BMP up to 24 MiB.");
      return;
    }
    setNotice(undefined);
    setFollowDesktop(false);
    showPicture(file);
  };

  useEffect(() => {
    setDesktop(Boolean(window.lighting));
  }, []);

  const [globalKeys, setGlobalKeys] = useState(false);

  const typingEffect = deck.reactive || (mode === "effects" && Boolean(effect?.reactive));
  useEffect(() => {
    if (!typingEffect) setGlobalKeys(false);
    if (!globalKeys) presses.current = [];
    if (!desktop || !typingEffect || !globalKeys) return;
    return listenDesktopKeys(
      (code) => {
        const k = KEY_BY_CODE.get(code);
        if (k) presses.current.push({ nx: k.nx, ny: k.ny, at: performance.now() / 1000 });
      },
      () => {
        setGlobalKeys(false);
        setNotice("Background typing reactions were not enabled.");
      },
    );
  }, [desktop, typingEffect, globalKeys]);

  useEffect(() => {
    setGlobalKeys(false);
    presses.current = [];
  }, [effectId]);

  useEffect(() => {
    if (!desktop || mode !== "wallpaper" || !followDesktop) return;
    let stopped = false;
    let shown: string | undefined;
    let busy = false;

    const sync = async () => {
      if (busy) return;
      busy = true;
      try {
        const { version } = await checkDesktopWallpaper();
        if (stopped) return;
        if (!version) {
          setFollowDesktop(false);
          setNotice("Your desktop has no wallpaper picture right now, so there is nothing to copy.");
        } else if (version !== shown) {
          const picture = await loadDesktopWallpaper();
          if (stopped) return;
          shown = version;
          showPicture(picture);
        }
      } catch (e) {
        if (!stopped) {
          setFollowDesktop(false);
          report(e);
        }
      } finally {
        busy = false;
      }
    };

    void sync();
    const timer = window.setInterval(() => void sync(), 4000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [desktop, mode, followDesktop, showPicture]);

  const mirrorScreen = async () => {
    setNotice(undefined);
    try {
      setFollowDesktop(false);
      const id = ++captureId.current;
      const s = await startScreenMirror(stopScreen);
      if (id !== captureId.current) return s.stop();
      screen.current?.stop();
      setFollowDesktop(false);
      screen.current = s;
      sampler.current = createPictureSampler(s.video);
      setPictureUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return undefined;
      });
      setScreenOn(true);
    } catch (e) {
      report(e);
    }
  };

  const stopAudio = useCallback(() => {
    ++audioRequest.current;
    audio.current?.stop();
    audio.current = null;
    setAudioKind(undefined);
  }, []);

  const listen = async (kind: AudioKind) => {
    setNotice(undefined);
    deck.endDemo();
    stopAudio();
    try {
      const id = ++audioRequest.current;
      const meter = await startAudio(kind, () => {
        if (id === audioRequest.current) stopAudio();
      });
      if (id !== audioRequest.current) return meter.stop();
      audio.current = meter;
      setAudioKind(kind);
    } catch (e) {
      report(e);
    }
  };

  const stopCapture = () => {
    ++captureId.current;
    setGlobalKeys(false);
    deck.endDemo();
    setFollowDesktop(false);
    stopScreen();
    stopAudio();
    presses.current = [];
    setPictureUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return undefined;
    });
  };

  useEffect(
    () => () => {
      ++captureId.current;
      ++audioRequest.current;
      screen.current?.stop();
      audio.current?.stop();
    },
    [],
  );

  const resetDefaults = () => {
    stopCapture();
    setEffectId(DEFAULTS.effectId);
    setBrightness(DEFAULTS.brightness);
    setSpeed(DEFAULTS.speed);
    setColor1(DEFAULTS.color1);
    setColor2(DEFAULTS.color2);
    setMotion(DEFAULTS.motion);
    setVivid(DEFAULTS.vivid);
    setAudioStyle(DEFAULTS.audioStyle);
    setNotice(undefined);
  };

  const showColors = mode === "audio" || (mode === "effects" && effect?.colors);

  return (
    <main
      className={cn(
        "studio mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-4 px-4 py-5 sm:px-6",
        deck.layers && "painting",
        deck.contrast && "contrast-ui",
      )}
    >
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight">
            Glow<span className="text-primary">deck</span>
          </h1>
          <p className="truncate font-mono text-xs text-muted-foreground">Redragon Fizz K616 · live RGB studio</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span
            data-testid="status"
            className={cn(
              "hidden items-center gap-2 font-mono text-xs sm:inline-flex",
              keyboardName ? "text-primary" : "text-muted-foreground",
            )}
          >
            <span className={cn("size-2 rounded-full", keyboardName ? "bg-primary" : "bg-muted-foreground")} />
            {keyboardName ? `Sending to ${keyboardName}` : "Preview only"}
          </span>
          {keyboardName ? (
            <ActionButton onClick={() => void disconnect()}>
              <Unplug className="size-4" /> Disconnect
            </ActionButton>
          ) : (
            <ActionButton primary onClick={() => void connect()} disabled={connecting || !supported}>
              <Cable className="size-4" /> {connecting ? "Waiting…" : "Connect keyboard"}
            </ActionButton>
          )}
        </div>
      </header>

      {!supported && (
        <p
          role="alert"
          className="rounded-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground"
        >
          {
            "This browser can't talk to keyboards. Open Glowdeck in Chrome, Edge, or the Windows desktop app to connect your Fizz — the preview below still works."
          }
        </p>
      )}

      {notice && (
        <p
          role="status"
          className={cn(
            "rounded-md border bg-card px-4 py-2 text-sm",
            notice.startsWith("Saved ") ? "border-primary/30 text-primary" : "border-destructive",
          )}
        >
          {notice}
          <button aria-label="Dismiss" className="float-right" onClick={() => setNotice(undefined)}>
            ?
          </button>
        </p>
      )}

      <details
        className="privacy rounded-xl border border-border bg-card px-4 py-2 text-sm"
        open={deck.observing || globalKeys || screenOn || !!audioKind || followDesktop}
      >
        <summary className="cursor-pointer font-bold">
          Privacy &amp; capture /{" "}
          {globalKeys
            ? "Global keys enabled"
            : screenOn
              ? "Screen active"
              : audioKind
                ? "Audio active"
                : followDesktop
                  ? "Wallpaper active"
                  : deck.observing
                    ? "Automation active"
                    : "Local only"}
        </summary>
        <p className="my-3">
          Live sources may continue in the tray. Stop capture to end live sources and clear the current image.
        </p>
        <button
          type="button"
          className="underline"
          onClick={() => {
            stopCapture();
            deck.stop();
          }}
        >
          Stop all capture
        </button>
        <button
          type="button"
          className="ml-5 underline"
          onClick={() => {
            if (!window.confirm("Reset the draft and preferences? Saved scenes will remain.")) return;
            try {
              window.localStorage.removeItem(STORAGE_KEY);
              for (const key of ["deck.options", "deck.draft"]) localStorage.removeItem(key);
            } catch {
              setNotice("Storage unavailable. Preferences could not be removed.");
              return;
            }
            window.location.reload();
          }}
        >
          Clear saved preferences
        </button>
      </details>
      {desktop && typingEffect && (
        <label className="mt-3 block cursor-pointer text-sm">
          <input type="checkbox" checked={globalKeys} onChange={(e) => setGlobalKeys(e.target.checked)} /> React to
          keys in other apps, including password fields. Key positions stay in memory for lighting only.
        </label>
      )}
      {deck.tabs}
      <KeyboardPreview
        layout={deck.layout}
        selected={deck.selected}
        keyEls={keyEls}
        onKeyClick={(k) =>
          !deck.click(KEYS.indexOf(k)) &&
          typingEffect &&
          presses.current.push({ nx: k.nx, ny: k.ny, at: performance.now() / 1000 })
        }
      />

      {deck.nav}
      {deck.layers && (
        <div className="strip flex flex-wrap items-center gap-2">
          <span>Audio for overlays</span>
          {deck.quick}
          <button onClick={() => void listen("system")}>Computer sound</button>
          <button onClick={() => void listen("mic")}>Microphone</button>
          {audioKind && <button onClick={stopAudio}>Stop audio</button>}
        </div>
      )}
      {deck.tuning && (
        <div className="strip flex flex-wrap items-center gap-2">
          <button disabled={!supported || connecting} onClick={() => void synchronize()}>
            Sync authorized K616 keyboards
          </button>
          <button disabled={connecting} onClick={() => void disconnect()}>
            Preview without hardware
          </button>
          <span>Reconnect after plugging in additional devices.</span>
        </div>
      )}
      {!deck.source ? (
        deck.body
      ) : (
        <>
          <nav aria-label="Lighting source" className="flex flex-wrap gap-2">
            {MODES.map((m) => (
              <Chip
                key={m.id}
                active={mode === m.id}
                onClick={() => {
                  if (mode !== m.id) {
                    stopCapture();
                    setMode(m.id);
                  }
                }}
              >
                {m.label}
              </Chip>
            ))}
          </nav>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <section className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">
              {mode === "effects" && (
                <>
                  <h2 className="text-lg font-bold">{EFFECTS.length} effects</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Pick one and it plays on the keyboard straight away.{" "}
                    {desktop
                      ? "Typing effects work in this window by default"
                      : "Typing effects react while this tab is in front"}{" "}
                    — or click keys in the preview.
                  </p>

                  {EFFECT_GROUPS.map((group) => (
                    <div key={group.title} role="group" aria-label={group.title} className="mt-5">
                      <h3 className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
                        {group.title} · {group.effects.length}
                      </h3>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                        {group.effects.map((item) => (
                          <Chip key={item.id} active={item.id === effectId} onClick={() => setEffectId(item.id)}>
                            <span className="block font-medium">{item.name}</span>
                            <span className="block font-mono text-[10px] opacity-70">
                              {item.reactive ? "reacts to typing" : item.colors ? "your colors" : "preset colors"}
                            </span>
                          </Chip>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              )}

              {mode === "wallpaper" && (
                <>
                  <h2 className="text-lg font-bold">Wallpaper sync</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {desktop
                      ? "Glowdeck copies your desktop wallpaper onto the keys and follows it when it changes. You can also pick any picture, or mirror your screen to follow whatever is on it, live."
                      : "A web page isn't allowed to read your desktop wallpaper by itself, so add the same picture here and its colors are spread across the keys. Or mirror your screen to follow whatever is on it, live. The desktop app can follow your wallpaper when enabled."}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {desktop && (
                      <ActionButton
                        primary
                        onClick={() => {
                          setNotice(undefined);
                          ++captureId.current;
                          stopScreen();
                          setFollowDesktop(true);
                        }}
                      >
                        <Wallpaper className="size-4" /> Use my desktop wallpaper
                      </ActionButton>
                    )}
                    <label
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium",
                        desktop
                          ? "border-border bg-secondary text-secondary-foreground hover:border-primary/60"
                          : "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
                      )}
                    >
                      <ImageUp className="size-4" /> Choose wallpaper picture
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/bmp"
                        className="sr-only"
                        onChange={(e) => {
                          choosePicture(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {screenOn ? (
                      <ActionButton onClick={stopScreen}>
                        <Square className="size-4" /> Stop mirroring
                      </ActionButton>
                    ) : (
                      <ActionButton onClick={() => void mirrorScreen()}>
                        <MonitorPlay className="size-4" /> Mirror my screen live
                      </ActionButton>
                    )}
                  </div>
                  <p data-testid="wallpaper-state" className="mt-3 font-mono text-xs text-muted-foreground">
                    {screenOn
                      ? "Following your screen."
                      : desktop && followDesktop
                        ? "Following your desktop wallpaper."
                        : pictureUrl
                          ? "Showing your picture."
                          : "No picture yet — the keys stay dark."}
                  </p>
                  {pictureUrl && (
                    <img
                      src={pictureUrl}
                      alt="Chosen wallpaper"
                      className="mt-3 aspect-[3/1] w-full max-w-md rounded-md border border-border object-cover"
                    />
                  )}
                  {!screenOn && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Chip active={motion === "still"} onClick={() => setMotion("still")}>
                        Still
                      </Chip>
                      <Chip active={motion === "drift"} onClick={() => setMotion("drift")}>
                        Slow drift
                      </Chip>
                    </div>
                  )}
                </>
              )}

              {mode === "audio" && (
                <>
                  <h2 className="text-lg font-bold">Sound visualizer</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Low notes on the left, high notes on the right. For music playing on this computer, choose
                    &quot;Computer sound&quot;, pick a screen or tab and switch on &quot;Share audio&quot;.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {deck.quick}
                    <ActionButton primary={audioKind === "system"} onClick={() => void listen("system")}>
                      <MonitorSpeaker className="size-4" /> Computer sound
                    </ActionButton>
                    <ActionButton primary={audioKind === "mic"} onClick={() => void listen("mic")}>
                      <Mic className="size-4" /> Microphone
                    </ActionButton>
                    {audioKind && (
                      <ActionButton onClick={stopAudio}>
                        <Square className="size-4" /> Stop
                      </ActionButton>
                    )}
                  </div>
                  <p data-testid="audio-state" className="mt-3 font-mono text-xs text-muted-foreground">
                    {audioKind === "system"
                      ? "Listening to computer sound."
                      : audioKind === "mic"
                        ? "Listening to the microphone."
                        : "Not listening — choose a sound source."}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {AUDIO_STYLES.map((s) => (
                      <Chip key={s.id} active={audioStyle === s.id} onClick={() => setAudioStyle(s.id)}>
                        {s.label}
                      </Chip>
                    ))}
                  </div>
                </>
              )}
            </section>

            <aside className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4 sm:p-5">
              <label className="block text-sm">
                <span className="flex justify-between font-medium">
                  Brightness <span className="font-mono text-muted-foreground">{brightness}%</span>
                </span>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="mt-2 w-full accent-primary"
                />
              </label>

              {mode !== "audio" && !(mode === "wallpaper" && (screenOn || motion === "still")) && (
                <label className="block text-sm">
                  <span className="flex justify-between font-medium">
                    Speed <span className="font-mono text-muted-foreground">{speed.toFixed(2)}×</span>
                  </span>
                  <input
                    type="range"
                    min={0.25}
                    max={3}
                    step={0.25}
                    value={speed}
                    onChange={(e) => setSpeed(Number(e.target.value))}
                    className="mt-2 w-full accent-primary"
                  />
                </label>
              )}

              {mode === "wallpaper" && (
                <label className="block text-sm">
                  <span className="flex justify-between font-medium">
                    Color boost <span className="font-mono text-muted-foreground">{vivid.toFixed(1)}×</span>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.1}
                    value={vivid}
                    onChange={(e) => setVivid(Number(e.target.value))}
                    className="mt-2 w-full accent-primary"
                  />
                </label>
              )}

              {showColors && (
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <label className="block font-medium">
                    Color 1
                    <input
                      type="color"
                      value={color1}
                      onChange={(e) => setColor1(e.target.value)}
                      className="mt-2 block h-10 w-full cursor-pointer rounded-md border border-border bg-secondary"
                    />
                  </label>
                  <label className="block font-medium">
                    Color 2
                    <input
                      type="color"
                      value={color2}
                      onChange={(e) => setColor2(e.target.value)}
                      className="mt-2 block h-10 w-full cursor-pointer rounded-md border border-border bg-secondary"
                    />
                  </label>
                </div>
              )}

              <button
                type="button"
                onClick={resetDefaults}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground"
              >
                <RotateCcw className="size-3.5" /> Reset lighting settings
              </button>

              <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
                Plug the Fizz in with its USB cable and close the Redragon software first. Lighting is sent live
                and nothing is saved onto the keyboard, so keep Glowdeck open
                {desktop ? " (closing minimizes it to the system tray)" : ""} while you want it running.
              </p>
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
