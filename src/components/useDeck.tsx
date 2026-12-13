import { getPosition } from "suncalc";
import { useState, useEffect, useRef } from "react";
import { Layers3, SlidersHorizontal, Clock3, Library, Activity, Plus, Undo2, Sun, Moon } from "lucide-react";
import { z } from "zod";
import {
  community,
  fresh,
  makeLayer,
  sceneSchema,
  parseLibrary,
  gallery,
  inside,
  minutes,
  toHex,
  type Layer,
  type Scene,
} from "../lib/scene";
import { palette, record, save, Player } from "../lib/playback";
import { KEYS } from "../lib/keyboard/layout";
import { EFFECTS } from "../lib/effects/presets";
type Base = Scene["base"];
type Status = {
  idle: number;
  battery: boolean;
  caps: boolean;
  app: string;
  signal?: { scene?: string; muted?: boolean; meeting?: boolean; build?: string } | null;
};
declare global {
  interface Window {
    studio?: {
      signal: (v: boolean) => Promise<boolean>;
      status: () => Promise<Status>;
      enable: () => Promise<boolean>;
      disable: () => void;
      sound: () => void;
      names: (names: string[]) => void;
      command: (fn: (c: string) => void) => () => void;
    };
  }
}
const rule = z.strictObject({
  app: z.string().max(80),
  from: z.string().regex(/^\d\d:\d\d$/),
  to: z.string().regex(/^\d\d:\d\d$/),
  scene: z.string().max(42),
});
const prefs = z.object({
  layout: z.enum(["QWERTY", "QWERTZ", "Colemak", "Dvorak"]).default("QWERTY"),
  reduce: z.boolean(),
  contrast: z.boolean(),
  battery: z.boolean(),
  cap: z.number().min(5).max(100),
  idle: z.number().min(0).max(120),
  quiet: z.boolean(),
  dusk: z.boolean(),
  from: z.string(),
  to: z.string(),
  rules: z.array(rule).max(32),
});
const defaults: z.infer<typeof prefs> = {
  layout: "QWERTY",
  reduce: false,
  contrast: false,
  battery: true,
  cap: 100,
  idle: 0,
  quiet: false,
  dusk: false,
  from: "22:00",
  to: "07:00",
  rules: [],
};
function load<T>(key: string, fn: (v: string) => T, fallback: T) {
  try {
    const s = localStorage.getItem("deck." + key);
    if (s) return fn(s);
  } catch {}
  return fallback;
}
function Range({
  label,
  v,
  lo = 0,
  hi = 100,
  step = 1,
  set,
}: {
  label: string;
  v: number;
  lo?: number;
  hi?: number;
  step?: number;
  set: (n: number) => void;
}) {
  return (
    <label className="scale">
      {label} <b>{v}</b>
      <input type="range" value={v} min={lo} max={hi} step={step} onChange={(e) => set(+e.target.value)} />
    </label>
  );
}
const panels = ["Source", "Layers", "Timeline", "Scenes", "Automation", "Tuning"] as const;
type Panel = (typeof panels)[number];
const icons = [Sun, Layers3, Clock3, Library, Activity, SlidersHorizontal];
const all = KEYS.map((_, i) => i);
const codes = (pattern: RegExp) => all.filter((i) => pattern.test(KEYS[i].code));
const swatches = ["#f6ff88", "#77efc6", "#59b9ff", "#ab86ff", "#ff65b2", "#ff795b", "#ffffff", "#000000"];
export function useDeck(base: Base, restore: (b: Base) => void, alert: (s: string) => void, connected: boolean) {
  const [player] = useState(() => new Player());
  const [panel, tab] = useState<Panel>("Source");
  const [draft, set] = useState(() => load("draft", (v) => sceneSchema.parse(JSON.parse(v)), fresh()));
  const s = { ...draft, base };
  const [list, store] = useState<Scene[]>(() => load("library", parseLibrary, []));
  const [pref, settings] = useState(() => load("options", (v) => prefs.parse(JSON.parse(v)), defaults));
  const [index, select] = useState(0),
    [solo, isolate] = useState(-1);
  const [zone, mask] = useState<number[]>([]);
  const [tool, choose] = useState("Select"),
    [ink, dye] = useState(swatches[1]),
    [history, remember] = useState(swatches);
  const [review, preview] = useState<Scene[]>([]),
    [backup, rollback] = useState<Scene[] | null>(null);
  const [auto, toggle] = useState(false),
    [watch, monitor] = useState(false),
    [paused, pause] = useState(false);
  const [state, status] = useState<Status>({ app: "", idle: 0, battery: false, caps: false });
  const [time, clock] = useState(Date.now()),
    [until, focus] = useState(0),
    [duration, length] = useState(25);
  const [muted, mute] = useState(false),
    [meeting, meet] = useState(false),
    [build, result] = useState(""),
    [shortcut, keys] = useState("Off");
  const [caps, cap] = useState(false),
    [flash, pulse] = useState(false),
    [demo, simulate] = useState(false);
  const [playing, play] = useState(false),
    [shuffle, random] = useState(false),
    [interval, period] = useState(15),
    [fade, transition] = useState(0.7);
  const [recording, recordingNow] = useState(false),
    [off, black] = useState(false);
  const [query, search] = useState(""),
    [favorites, stars] = useState(false);
  const [app, exe] = useState(""),
    [from, start] = useState("09:00"),
    [to, end] = useState("18:00"),
    [target, pick] = useState("");
  const [feed, follow] = useState(false);
  const [link, listen] = useState(false);
  const undo = useRef<Scene[]>([]),
    lastRule = useRef(""),
    activity = useRef(Date.now());
  const l = s.layers[index];
  const now = new Date(time),
    minute = now.getHours() * 60 + now.getMinutes();
  const quiet = pref.quiet && inside(minute, minutes(pref.from), minutes(pref.to));
  const dim = pref.idle > 0 && state.idle >= pref.idle * 60;
  const [lat, latitude] = useState(""),
    [lng, longitude] = useState("");
  const solar = lat !== "" && lng !== "" && Math.abs(+lat) <= 90 && Math.abs(+lng) <= 180;
  const altitude = solar ? (getPosition(now, +lat, +lng).altitude * 180) / Math.PI : 0;
  const dusk = !pref.dusk
    ? 0
    : solar
      ? Math.max(0, Math.min(1, (6 - altitude) / 12))
      : Math.max(0, Math.min(1, (minute - 1020) / 120, (1440 - minute) / 30));
  const scale = off
    ? 0
    : (Math.min(
        base.brightness,
        pref.cap,
        quiet ? 10 : 100,
        pref.battery && state.battery ? 40 : 100,
        dim ? 5 : 100,
      ) *
        (1 - 0.4 * dusk)) /
      100;
  const config = {
    solo,
    reduce: pref.reduce,
    shortcut,
    muted,
    meeting,
    focus: Math.max(0, (until - time) / (duration * 60000)),
    status: build,
    flash: flash && !pref.reduce,
    caps,
  };
  const live = useRef({ s, scale, config, demo });
  live.current = { s: dusk ? { ...s, warmth: Math.min(1, s.warmth + dusk * 0.55) } : s, scale, config, demo };
  player.fade = fade;
  const change = (v: Partial<Scene>) => {
    undo.current = [...undo.current.slice(-39), s];
    set({ ...s, ...v });
  };
  const modify = (v: Partial<Layer>) =>
    change({ layers: s.layers.map((x, i) => (i === index ? { ...x, ...v } : x)) });
  const option = (v: Partial<typeof pref>) => settings({ ...pref, ...v });
  const open = (a: Scene, manual = true) => {
    if (manual) {
      pause(true);
      play(false);
    }
    player.reset();
    isolate(-1);
    mask([]);
    select(0);
    choose("Select");
    set(a);
    restore(a.base);
  };
  function commit() {
    const parsed = sceneSchema.safeParse(s);
    if (!parsed.success) return alert("Enter a scene name and check your controls.");
    const a = parsed.data;
    if (!list.some((x) => x.name === a.name) && list.length >= 48)
      return alert("Library full. Back up and remove a scene first.");
    store(
      list.some((x) => x.name === a.name)
        ? list.map((x) => (x.name === a.name ? { ...a, favorite: x.favorite } : x))
        : [...list, a],
    );
    alert("Saved " + a.name + " on this device.");
  }
  function cycle() {
    if (!list.length) return;
    const i = list.findIndex((x) => x.name === s.name);
    open(
      list[(i + 1 + (shuffle ? Math.floor(Math.random() * Math.max(1, list.length - 1)) : 0)) % list.length],
      false,
    );
  }
  const beforeRule = useRef<Scene | null>(null);
  const command = (v: string) => {
    if (v === "next") cycle();
    if (v === "off") black((x) => !x);
    if (v === "up" || v === "down")
      option({ cap: Math.min(100, Math.max(5, pref.cap + (v === "up" ? 10 : -10))) });
    if (v.startsWith("load:")) {
      const a = list[+v.slice(5)];
      if (a) open(a);
    }
  };
  const actions = useRef({ command, cycle, open, list });
  actions.current = { command, cycle, open, list };
  useEffect(() => window.studio?.command((v) => actions.current.command(v)), []);
  useEffect(() => {
    window.studio?.names(list.map((x) => x.name));
  }, [list]);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => actions.current.cycle(), interval * 1000);
    return () => clearInterval(id);
  }, [playing, interval]);
  const lastFeed = useRef("");
  useEffect(() => {
    const d = state.signal;
    if (!feed) {
      lastFeed.current = "";
      return;
    }
    if (!d || lastFeed.current === JSON.stringify(d)) return;
    lastFeed.current = JSON.stringify(d);
    if (d.muted !== undefined) mute(d.muted);
    if (d.meeting !== undefined) meet(d.meeting);
    if (d.build !== undefined) result(d.build);
    if (d.scene) {
      const a = actions.current.list.find((x) => x.name === d.scene);
      if (a) actions.current.open(a);
    }
  }, [feed, state.signal]);
  useEffect(() => {
    if (!link) return;
    const ch = new BroadcastChannel("glowdeck-v1");
    ch.onmessage = ({ data: d }) => {
      if (typeof d?.scene === "string") {
        const a = actions.current.list.find((x) => x.name === d.scene);
        if (a) actions.current.open(a);
      }
      if (typeof d?.muted === "boolean") mute(d.muted);
      if (typeof d?.meeting === "boolean") meet(d.meeting);
      if (d?.build === "Success" || d?.build === "Failed") result(d.build);
    };
    return () => ch.close();
  }, [link]);
  useEffect(() => {
    let active = true;
    const tick = async () => {
      if (!active) return;
      clock(Date.now());
      if (window.studio) {
        const a = await window.studio.status().catch(() => null);
        if (a && active) {
          status(a);
          player.caps = a.caps;
        }
      } else status((old) => ({ ...old, idle: (Date.now() - activity.current) / 1000 }));
    };
    const keyboard = (e: KeyboardEvent) => {
      activity.current = Date.now();
      player.ctrl = e.ctrlKey || e.metaKey;
      player.caps = e.getModifierState("CapsLock");
    };
    const clear = () => {
      player.ctrl = false;
    };
    const pointer = () => {
      activity.current = Date.now();
    };
    window.addEventListener("keydown", keyboard);
    window.addEventListener("keyup", keyboard);
    window.addEventListener("blur", clear);
    window.addEventListener("pointermove", pointer);
    const id = setInterval(tick, 1000);
    return () => {
      active = false;
      clearInterval(id);
      window.removeEventListener("keydown", keyboard);
      window.removeEventListener("keyup", keyboard);
      window.removeEventListener("blur", clear);
      window.removeEventListener("pointermove", pointer);
    };
  }, [player]);
  useEffect(() => {
    const hit = pref.rules.find(
      (r) =>
        list.some((x) => x.name === r.scene) &&
        inside(minute, minutes(r.from), minutes(r.to)) &&
        (!r.app || (watch && r.app.toLowerCase() === state.app.toLowerCase())),
    );
    if (!auto || paused) {
      lastRule.current = "";
      return;
    }
    if (!hit) {
      if (lastRule.current && beforeRule.current) {
        actions.current.open(beforeRule.current, false);
        beforeRule.current = null;
      }
      lastRule.current = "";
      return;
    }
    if (lastRule.current !== hit.scene) {
      const a = actions.current.list.find((x) => x.name === hit.scene);
      if (a) {
        if (!lastRule.current) beforeRule.current = live.current.s;
        lastRule.current = hit.scene;
        play(false);
        actions.current.open(a, false);
      }
    }
  }, [pref.rules, minute, watch, state.app, paused, auto, list]);
  useEffect(() => {
    try {
      if (sceneSchema.safeParse(draft).success) localStorage.setItem("deck.draft", JSON.stringify(draft));
      localStorage.setItem("deck.library", JSON.stringify(list));
      localStorage.setItem("deck.options", JSON.stringify(pref));
    } catch {
      alert("Storage full or disabled. Export your work.");
    }
  }, [draft, list, pref]);
  function add(kind: string) {
    if (s.layers.length >= 12) return alert("Maximum 12 layers.");
    change({ layers: [...s.layers, { ...makeLayer(kind, ink), mask: kind === "Paint" ? [] : zone }] });
    select(s.layers.length);
    isolate(-1);
    choose(kind === "Paint" ? "Brush" : "Select");
  }
  function paint(ids: number[], color: string) {
    if (!l || l.kind !== "Paint") return;
    const paint = { ...l.paint };
    ids.forEach((i) => {
      if (color) paint[i] = color;
      else delete paint[i];
    });
    modify({ paint });
    if (color) remember([color, ...history.filter((x) => x !== color)].slice(0, 12));
  }
  function click(i: number) {
    if (panel !== "Layers") return false;
    if (tool === "Pick") {
      dye(toHex(player.previous[i] || [0, 0, 0]));
      choose(l?.kind === "Paint" ? "Brush" : "Select");
    } else if (tool === "Select" || l?.kind !== "Paint")
      mask(zone.includes(i) ? zone.filter((x) => x !== i) : [...zone, i]);
    else paint([i], tool === "Brush" ? ink : "");
    return true;
  }
  const download = (data: Scene[] | Scene) => {
    if (!Array.isArray(data) && !sceneSchema.safeParse(data).success)
      return alert("Enter a valid scene name first.");
    save(
      new Blob([JSON.stringify(data)], { type: "application/json" }),
      "Glowdeck-" + (Array.isArray(data) ? "backup" : "scene") + ".json",
    );
  };
  const check = (label: string, v: boolean, fn: (v: boolean) => void) => (
    <label className="check">
      <input type="checkbox" checked={v} onChange={(e) => fn(e.target.checked)} /> {label}
    </label>
  );
  const tabs = (
    <div className="strip">
      <div className="scene-name">
        <i style={{ background: "linear-gradient(135deg," + base.color1 + "," + base.color2 + ")" }} />
        <input
          aria-label="Scene name"
          maxLength={42}
          value={s.name}
          onChange={(e) => set({ ...s, name: e.target.value })}
        />
        <button onClick={commit} className="lime">
          Save scene
        </button>
        <button
          title="Undo edit"
          onClick={() => {
            const a = undo.current.pop();
            if (a) {
              if (JSON.stringify(a.base) === JSON.stringify(base)) {
                set(a);
                select(Math.max(0, Math.min(index, a.layers.length - 1)));
                isolate(-1);
              } else open(a);
            }
          }}
        >
          <Undo2 size={16} />
        </button>
        <button aria-pressed={off} onClick={() => black(!off)}>
          <Moon size={14} />
          {off ? "Restore" : "Blackout"}
        </button>
        <span className="readout">
          {Math.round(scale * 100)}% · {connected ? "USB" : "PREVIEW"}
        </span>
      </div>
    </div>
  );
  const nav = (
    <nav className="strip tabs">
      {panels.map((p, i) => {
        const Icon = icons[i];
        return (
          <button
            key={p}
            aria-pressed={panel === p}
            onClick={() => {
              tab(p);
              requestAnimationFrame(() => {
                if (p === "Layers")
                  document.querySelector('[aria-label="Keyboard preview"]')?.scrollIntoView({ block: "start" });
              });
            }}
          >
            <Icon size={16} />
            {p}
          </button>
        );
      })}
    </nav>
  );
  const body = (
    <div className="strip panels">
      {panel === "Layers" && (
        <>
          <section>
            <h2>Layer stack</h2>
            <p>Top layers appear above the source. Select keys before adding a layer to mask it.</p>
            <div>
              <button className="lime" onClick={() => add("Paint")}>
                <Plus size={14} />
                Paint
              </button>
              <select aria-label="Add layer" value="" onChange={(e) => add(e.target.value)}>
                <option disabled value="">
                  Add layer…
                </option>
                {["Solid", "Gradient", "Timeline", "Spectrum"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
                {EFFECTS.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            {s.layers
              .map((x, i) => (
                <div key={i} className="row">
                  <button
                    aria-pressed={i === index}
                    onClick={() => {
                      select(i);
                      choose(x.kind === "Paint" ? "Brush" : "Select");
                    }}
                  >
                    {i + 1} · {EFFECTS.find((e) => e.id === x.kind)?.name || x.kind}
                  </button>
                  <button
                    onClick={() =>
                      change({ layers: s.layers.map((a, j) => (i === j ? { ...a, visible: !a.visible } : a)) })
                    }
                  >
                    {x.visible ? "Hide" : "Show"}
                  </button>
                  <button aria-pressed={solo === i} onClick={() => isolate(solo === i ? -1 : i)}>
                    Solo
                  </button>
                </div>
              ))
              .reverse()}
            <p>Base · {base.mode === "effects" ? EFFECTS.find((x) => x.id === base.effectId)?.name : base.mode}</p>
            {l && (
              <>
                <Range label="Opacity %" v={l.alpha} set={(alpha) => modify({ alpha })} />
                <select
                  aria-label="Blend"
                  value={l.blend}
                  onChange={(e) => modify({ blend: e.target.value as Layer["blend"] })}
                >
                  {["Normal", "Screen", "Add", "Multiply"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                {["a", "b"].map((k) => (
                  <input
                    key={k}
                    type="color"
                    aria-label={"Color " + k}
                    value={k === "a" ? l.a : l.b}
                    onChange={(e) => modify({ [k]: e.target.value })}
                  />
                ))}
                <div>
                  {[-1, 1].map((d) => (
                    <button
                      key={d}
                      disabled={!s.layers[index + d]}
                      onClick={() => {
                        const a = s.layers.slice();
                        a.splice(index, 1);
                        a.splice(index + d, 0, l);
                        change({ layers: a });
                        select(index + d);
                        isolate(-1);
                      }}
                    >
                      {d === 1 ? "Raise" : "Lower"}
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      change({ layers: s.layers.filter((_, i) => i !== index) });
                      select(0);
                      isolate(-1);
                    }}
                  >
                    Remove
                  </button>
                </div>
                {l.kind === "Gradient" && (
                  <>
                    <Range
                      label="Gradient start"
                      v={s.start}
                      hi={s.end - 0.05}
                      step={0.05}
                      set={(start) => change({ start })}
                    />
                    <Range
                      label="Gradient end"
                      lo={s.start + 0.05}
                      hi={1}
                      step={0.05}
                      v={s.end}
                      set={(end) => change({ end })}
                    />
                  </>
                )}
              </>
            )}
          </section>
          <section>
            <h2>Key canvas · {zone.length} selected</h2>
            <p>Click a key above or use Tab and Enter. Brush and erase require a paint layer.</p>
            {["Select", "Pick", "Brush", "Erase"].map((x) => (
              <button
                disabled={l?.kind !== "Paint" && ["Brush", "Erase"].includes(x)}
                key={x}
                aria-pressed={tool === x}
                onClick={() => choose(x)}
              >
                {x}
              </button>
            ))}
            <div>
              {Object.entries({
                All: all,
                None: [],
                WASD: codes(/^Key[WASD]$/),
                Letters: codes(/^Key/),
                Mods: codes(/Control|Shift|Alt|Meta/),
              }).map(([name, a]) => (
                <button key={name} onClick={() => mask(a)}>
                  {name}
                </button>
              ))}
            </div>
            <div>
              {[0, 1, 2, 3, 4].map((r) => (
                <button key={r} onClick={() => mask(all.filter((i) => KEYS[i].row === r))}>
                  Row {r + 1}
                </button>
              ))}
            </div>
            {l && <button onClick={() => modify({ mask: zone })}>Apply mask · {zone.length || "all"} keys</button>}
            <div>
              <input type="color" aria-label="Brush" value={ink} onChange={(e) => dye(e.target.value)} />
              {history.map((x) => (
                <button key={x} className="dot" aria-label={x} style={{ background: x }} onClick={() => dye(x)} />
              ))}
            </div>
            {l?.kind === "Paint" && (
              <button onClick={() => paint(zone, ink)} disabled={!zone.length}>
                Fill selection
              </button>
            )}
            <label className="check">
              Extract palette
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f)
                    try {
                      remember(await palette(f));
                    } catch {
                      alert("Choose a smaller PNG, JPEG or WebP.");
                    }
                }}
              />
            </label>
            <Range
              label="Selected key gain"
              v={s.trim[zone[0] ?? 0]}
              hi={1.5}
              step={0.05}
              set={(v) => change({ trim: s.trim.map((x, i) => (!zone.length || zone.includes(i) ? v : x)) })}
            />
          </section>
        </>
      )}
      {panel === "Timeline" && (
        <>
          <section>
            <h2>Color keyframes</h2>
            <p>Animate a layer across the keyboard. Tick marks follow the tempo.</p>
            <button
              className="lime"
              onClick={() => {
                add("Timeline");
                player.reset();
              }}
            >
              Add timeline layer
            </button>
            <button onClick={() => player.reset()}>Restart</button>
            <div
              className="track"
              style={{
                background:
                  "linear-gradient(90deg," + s.frames.map((f) => f.color + " " + f.at * 100 + "%").join(",") + ")",
                backgroundSize: "100%",
              }}
            >
              <div style={{ backgroundSize: 6000 / s.bpm / s.seconds + "% 100%" }} />
            </div>
            {s.frames.map((f, i) => (
              <div key={i} className="row">
                <input
                  type="color"
                  value={f.color}
                  onChange={(e) =>
                    change({ frames: s.frames.map((a, j) => (i === j ? { ...a, color: e.target.value } : a)) })
                  }
                />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={f.at}
                  onChange={(e) =>
                    change({
                      frames: s.frames
                        .map((a, j) => (i === j ? { ...a, at: +e.target.value } : a))
                        .sort((a, b) => a.at - b.at),
                    })
                  }
                />
                {(f.at * s.seconds).toFixed(2)} s
                <button
                  disabled={s.frames.length <= 2}
                  onClick={() => change({ frames: s.frames.filter((_, j) => i !== j) })}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              disabled={s.frames.length >= 32}
              onClick={() =>
                change({ frames: [...s.frames, { at: 0.75, color: ink }].sort((a, b) => a.at - b.at) })
              }
            >
              + Frame
            </button>
            <select value={s.ease} onChange={(e) => change({ ease: e.target.value as Scene["ease"] })}>
              {["Smooth", "Step", "Linear"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            {check("Loop", s.loop, (loop) => change({ loop }))}
            <Range label="Length · seconds" lo={1} hi={60} v={s.seconds} set={(seconds) => change({ seconds })} />
            <Range label="Tempo · BPM" lo={40} hi={220} v={s.bpm} set={(bpm) => change({ bpm })} />
            <button onClick={() => change({ seconds: Math.round((960 / s.bpm) * 100) / 100 })}>
              Fit 16 beats
            </button>
          </section>
          <section>
            <h2>Scene playlist</h2>
            <p>Plays saved scenes in library order. Changing scenes ends live capture.</p>
            <button
              disabled={list.length < 2}
              className="lime"
              onClick={() => {
                pause(true);
                play(!playing);
              }}
            >
              {playing ? "Pause" : "Play saved scenes"}
            </button>
            <button disabled={!list.length} onClick={cycle}>
              Next
            </button>
            {check("Shuffle", shuffle, random)}
            <Range label="Scene length · seconds" lo={2} hi={180} v={interval} set={period} />
            <Range label="Crossfade · seconds" hi={5} step={0.1} v={fade} set={transition} />
            <h2>Share a clip</h2>
            <p>Export up to 15 seconds of synthetic animation. Live inputs are replaced with sample data.</p>
            <button
              disabled={recording}
              onClick={() => {
                try {
                  recordingNow(true);
                  record(s, () => recordingNow(false));
                } catch {
                  recordingNow(false);
                  alert("WebM capture is unavailable.");
                }
              }}
            >
              {recording ? "Rendering…" : "Export WebM"}
            </button>
          </section>
        </>
      )}
      {panel === "Scenes" && (
        <>
          <section>
            <h2>Saved scenes · {list.length} / 48</h2>
            <input placeholder="Filter scenes" value={query} onChange={(e) => search(e.target.value)} />
            <button aria-pressed={favorites} onClick={() => stars(!favorites)}>
              ★ Favorites
            </button>
            {list
              .filter((a) => (!favorites || a.favorite) && a.name.toLowerCase().includes(query.toLowerCase()))
              .map((a) => (
                <div className="row" key={a.name}>
                  <button onClick={() => open(a)}>{a.name}</button>
                  <button onClick={() => store(list.map((b) => (a === b ? { ...a, favorite: !a.favorite } : b)))}>
                    {a.favorite ? "★" : "☆"}
                  </button>
                  <button onClick={() => open({ ...a, name: a.name.slice(0, 35) + " copy" })}>Copy</button>
                  <button
                    onClick={() => {
                      rollback(list);
                      store(list.filter((b) => a !== b));
                    }}
                  >
                    Delete
                  </button>
                </div>
              ))}
            <button onClick={() => open(fresh("Untitled"))}>New scene</button>
            <button onClick={() => download(s)}>Export scene</button>
            <button disabled={!list.length} onClick={() => download(list)}>
              Back up library
            </button>
            <label className="check">
              Open JSON
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    if (f.size > 1500000) throw Error();
                    const a = parseLibrary(await f.text());
                    if (new Set(a.map((x) => x.name)).size !== a.length) throw Error();
                    preview(a);
                  } catch {
                    alert("Invalid or oversized Glowdeck scene file.");
                  }
                }}
              />
            </label>
            {review.length > 0 && (
              <>
                <h2>Review import</h2>
                {review.map((a) => (
                  <p key={a.name}>
                    {a.name} · {a.base.mode} · {a.layers.length} layers{" "}
                    {list.some((x) => x.name === a.name) && "· replaces existing"}
                  </p>
                ))}
                <button
                  onClick={() => {
                    const next = [...list.filter((a) => !review.some((x) => x.name === a.name)), ...review];
                    if (next.length > 48) return alert("Library capacity exceeded.");
                    rollback(list);
                    store(next);
                    preview([]);
                  }}
                >
                  Merge
                </button>
                <button
                  onClick={() => {
                    rollback(list);
                    store(review);
                    preview([]);
                  }}
                >
                  Replace library
                </button>
                <button onClick={() => preview([])}>Cancel</button>
              </>
            )}
            {backup && (
              <button
                onClick={() => {
                  store(backup);
                  rollback(null);
                }}
              >
                Undo library change
              </button>
            )}
          </section>
          <section>
            <h2>Studio gallery</h2>
            <p>Local starter scenes. Select to audition, then save a copy.</p>
            {gallery().map((a) => (
              <button
                className="preset"
                key={a.name}
                onClick={() => open(a)}
                style={{ background: "linear-gradient(110deg," + a.layers[0].a + "," + a.layers[0].b + ")" }}
              >
                <span>{a.name}</span>
              </button>
            ))}
            <h2>Community gallery</h2>
            <p>
              Reviewed contributions included with this build. Share an exported scene through the project
              repository.
            </p>
            {community().map((a) => (
              <button key={a.name} onClick={() => open(a)}>
                {a.name}
              </button>
            ))}
            {!community().length && <p>No community submissions in this build.</p>}
          </section>
        </>
      )}
      {panel === "Automation" && (
        <>
          <section>
            <h2>Rules · first match wins</h2>
            {check("Run rules this session", auto, (v) => {
              toggle(v);
              pause(false);
              play(false);
            })}
            {auto && check("Manual override", paused, pause)}
            {window.studio &&
              check("Match foreground app names", watch, async (v) => {
                if (!v) {
                  window.studio?.disable();
                  monitor(false);
                } else monitor(!!(await window.studio?.enable()));
              })}
            <p>Local time. Equal times cover the whole day. Leave the app blank for a schedule.</p>
            <input placeholder="e.g. Code.exe" value={app} maxLength={80} onChange={(e) => exe(e.target.value)} />
            <input type="time" value={from} onChange={(e) => start(e.target.value)} />
            <input type="time" value={to} onChange={(e) => end(e.target.value)} />
            <select value={target} onChange={(e) => pick(e.target.value)}>
              <option value="">Saved scene…</option>
              {list.map((x) => (
                <option key={x.name}>{x.name}</option>
              ))}
            </select>
            <button
              disabled={!target || !from || !to || pref.rules.length >= 32}
              onClick={() => option({ rules: [...pref.rules, { app, from, to, scene: target }] })}
            >
              Add rule
            </button>
            {pref.rules.map((r, i) => (
              <div key={i}>
                {r.app || "Any"} {r.from}–{r.to} → {r.scene}
                <button onClick={() => option({ rules: [r, ...pref.rules.filter((x) => x !== r)] })}>First</button>
                <button onClick={() => option({ rules: pref.rules.filter((x) => x !== r) })}>×</button>
              </div>
            ))}
            <h2>Power</h2>
            <Range
              label="Idle dim · minutes (0 disables)"
              v={pref.idle}
              hi={120}
              set={(idle) => option({ idle })}
            />
            {check("Battery saver · 40% cap", pref.battery, (battery) => option({ battery }))}
            {check("Evening warmth · 17:00 to midnight", pref.dusk, (dusk) => option({ dusk }))}
            {pref.dusk && (
              <>
                <p>
                  Optional sunset tracking. Enter approximate coordinates for this session to follow the sun
                  instead of the fixed schedule.
                </p>
                <input
                  aria-label="Latitude"
                  type="number"
                  placeholder="Latitude"
                  min={-90}
                  max={90}
                  value={lat}
                  onChange={(e) => latitude(e.target.value)}
                />
                <input
                  aria-label="Longitude"
                  type="number"
                  placeholder="Longitude"
                  min={-180}
                  max={180}
                  value={lng}
                  onChange={(e) => longitude(e.target.value)}
                />
                <p>{solar ? "Solar tracking enabled" : "Using local clock"}</p>
              </>
            )}
            {check("Quiet hours · 10% cap", pref.quiet, (quiet) => option({ quiet }))}
            <input type="time" value={pref.from} onChange={(e) => option({ from: e.target.value })} />
            <input type="time" value={pref.to} onChange={(e) => option({ to: e.target.value })} />
          </section>
          <section>
            <h2>Indicators</h2>
            {check("Caps Lock · amber", caps, cap)}
            {check("Muted flag · red M", muted, mute)}
            {check("In meeting · blue spacebar", meeting, meet)}
            <p>Mute and meeting are status flags. They do not operate your microphone.</p>
            Build{" "}
            <select value={build} onChange={(e) => result(e.target.value)}>
              <option value="">Off</option>
              <option>Success</option>
              <option>Failed</option>
            </select>
            <p>Hold Ctrl in the studio to reveal shortcut keys.</p>
            <select value={shortcut} onChange={(e) => keys(e.target.value)}>
              <option>Off</option>
              <option>Code</option>
              <option>Design</option>
            </select>
            <Range label="Focus · minutes" lo={1} hi={90} v={duration} set={length} />
            <button onClick={() => focus(until > time ? 0 : Date.now() + duration * 60000)}>
              {until > time ? "Stop · " + Math.ceil((until - time) / 1000) + " s" : "Start focus timer"}
            </button>
            <h2>Local integrations</h2>
            {window.studio &&
              check("Follow a status JSON file", feed, async (v) => follow(!!(await window.studio?.signal(v))))}
            {feed && <p>{state.signal ? "Reading status every second" : "Waiting for valid status data"}</p>}
            <p>
              Use a local music, game or build tool to send saved scene names and status flags. See the
              integrations guide.
            </p>
            {check("Allow same-origin scene and status messages", link, listen)}
          </section>
        </>
      )}
      {panel === "Tuning" && (
        <>
          <section>
            <h2>Light and motion</h2>
            <label>
              Key legends{" "}
              <select
                value={pref.layout}
                onChange={(e) => option({ layout: e.target.value as typeof pref.layout })}
              >
                {["QWERTY", "QWERTZ", "Colemak", "Dvorak"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <p>Preview legends only. Physical K616 positions and OS key mappings are unchanged.</p>
            <Range label="Master limit %" v={pref.cap} lo={5} set={(cap) => option({ cap })} />
            <Range label="Warmth" lo={-1} hi={1} step={0.05} v={s.warmth} set={(warmth) => change({ warmth })} />
            <Range label="Gamma" lo={0.4} hi={3} step={0.05} v={s.gamma} set={(gamma) => change({ gamma })} />
            <Range label="Smoothing" hi={0.95} step={0.05} v={s.smooth} set={(smooth) => change({ smooth })} />
            {check("Reduce flashes", pref.reduce, (reduce) => option({ reduce }))}
            {check("High contrast interface", pref.contrast, (contrast) => option({ contrast }))}
            <button onClick={() => open(gallery()[3])}>Blue / amber accessible scene</button>
            <h2>Screen sampling</h2>
            <Range label="Crop · each edge" v={s.crop} hi={0.4} step={0.01} set={(crop) => change({ crop })} />
            {check("Detect black bars", s.bars, (bars) => change({ bars }))}
            {check("Sample edges", s.edge, (edge) => change({ edge }))}
            <p>
              Choose a monitor when starting desktop mirroring. Desktop loopback uses the Windows default playback
              mix.
            </p>
            {window.studio && (
              <button onClick={() => window.studio?.sound()}>Choose output in Windows Sound</button>
            )}
            <h2>Diagnostics</h2>
            <p>
              {player.fps} FPS · {connected ? "K616 connected" : "Preview only"} ·{" "}
              {state.battery ? "Battery" : "AC or unknown"} · {state.idle}s idle
            </p>
            <p>If USB is busy, close other RGB controllers, reconnect the cable and use Connect keyboard.</p>
          </section>
          <section>
            <h2>14-band analyzer</h2>
            <p>
              Choose a live source in Sound visualizer or try generated audio levels. Add a Spectrum layer to
              overlay other effects.
            </p>
            {check("Simulate music", demo, simulate)}
            <Range label="Gain" v={s.gain} lo={0.1} hi={5} step={0.1} set={(gain) => change({ gain })} />
            <Range label="Noise floor" v={s.floor} hi={0.95} step={0.01} set={(floor) => change({ floor })} />
            <button onClick={() => change({ floor: Math.min(0.95, Math.round(player.floor * 100) / 100) })}>
              Sample current floor
            </button>
            {check("Beat pulse", flash, pulse)}
            {check("Tint visualizer by band", s.tint, (tint) => change({ tint }))}
            <div>
              {s.bands.map((v, i) => (
                <input
                  key={i}
                  type="color"
                  aria-label={"Band " + (i + 1)}
                  value={v}
                  onChange={(e) => change({ bands: s.bands.map((a, j) => (j === i ? e.target.value : a)) })}
                />
              ))}
            </div>
            <button onClick={() => add("Spectrum")}>Add spectrum layer</button>
          </section>
        </>
      )}
    </div>
  );
  return {
    layout: pref.layout,
    tabs,
    nav,
    body,
    layers: panel === "Layers",
    tuning: panel === "Tuning",
    endDemo: () => simulate(false),
    source: panel === "Source",
    live,
    player,
    click,
    selected: panel === "Layers" ? zone : [],
    contrast: pref.contrast,
    observing: watch || link || feed,
    reactive: s.layers.some((x) => x.visible && EFFECTS.find((f) => f.id === x.kind)?.reactive),
    stop: () => {
      simulate(false);
      monitor(false);
      follow(false);
      void window.studio?.signal(false);
      window.studio?.disable();
      listen(false);
    },
    quick: (
      <button className="demo" aria-pressed={demo} onClick={() => simulate(!demo)}>
        {demo ? "End demo" : "Demo music"}
      </button>
    ),
  };
}
