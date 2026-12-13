import { renderAudio } from "./sources/audio";
import { EFFECTS } from "./effects/presets";
import { blend, calibrate, clamp, mix, rgb, type Scene } from "./scene";
import { KEYS, type RgbColor as RGB } from "./keyboard/layout";
import { type KeyPress } from "./effects/presets";
export class Player {
  previous: RGB[] = [];
  from: RGB[] = [];
  epoch = 0;
  fade = 0.7;
  floor = 0;
  fps = 0;
  count = 0;
  last = 0;
  beat = 0;
  bass = 0;
  caps = false;
  ctrl = false;
  bands = new Float32Array(14);
  reset() {
    this.from = this.previous.slice();
    this.epoch = performance.now() / 1000;
  }
  analyze(s: Scene, data: Float32Array, now: number, demo: boolean) {
    let peak = 0;
    for (let i = 0; i < 14; i++) {
      const raw = demo ? 0.5 + 0.34 * Math.sin(now * 4 + i * 0.94) + 0.14 * Math.cos(now * 9 + i) : data[i];
      peak = Math.max(peak, raw);
      this.bands[i] = clamp(((raw - s.floor) * s.gain) / (1 - s.floor));
    }
    this.floor = peak;
    const b = (this.bands[0] + this.bands[1]) / 2;
    if (b > Math.max(0.35, this.bass * 1.35) && now - this.beat > 0.2) this.beat = now;
    this.bass = this.bass * 0.9 + b * 0.1;
    return this.bands;
  }
  draw(
    scene: Scene,
    colors: RGB[],
    now: number,
    presses: KeyPress[],
    opts: {
      solo: number;
      reduce: boolean;
      shortcut: string;
      muted: boolean;
      meeting: boolean;
      focus: number;
      status: string;
      flash: boolean;
      caps: boolean;
    },
  ) {
    this.count++;
    if (now - this.last >= 1) {
      this.fps = Math.round(this.count / (now - this.last));
      this.count = 0;
      this.last = now;
    }
    const elapsed = Math.max(0, now - this.epoch);
    mix(scene, colors, now, elapsed, presses, this.bands, opts.solo);
    const keys =
      opts.shortcut === "Code"
        ? ["KeyP", "KeyS", "KeyF", "KeyB", "Slash", "Backquote"]
        : ["KeyZ", "KeyT", "KeyJ", "KeyG", "KeyS"];
    KEYS.forEach((k, i) => {
      let c = colors[i];
      if (opts.shortcut !== "Off" && this.ctrl && keys.includes(k.code)) c = [255, 212, 81];
      if (opts.caps && this.caps && k.code === "CapsLock") c = [255, 138, 20];
      if (opts.muted && k.code === "KeyM") c = [255, 50, 70];
      if (opts.meeting && k.code === "Space") c = [50, 181, 255];
      if (opts.focus && k.row === 0) c = k.nx < opts.focus ? [135, 255, 120] : [35, 50, 55];
      if (opts.status && k.code === "Enter") c = opts.status === "Success" ? [30, 240, 100] : [255, 40, 50];
      if (opts.flash && now - this.beat < 0.12) c = blend(c, [255, 255, 255], 0.3);
      c = calibrate(scene, c, i);
      if (this.from[i] && this.fade > elapsed) c = blend(this.from[i], c, elapsed / this.fade);
      if (this.previous[i]) c = blend(c, this.previous[i], Math.max(scene.smooth, opts.reduce ? 0.93 : 0));
      colors[i] = c;
    });
    this.previous = colors.slice();
  }
}
export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
}
export async function palette(file: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 24000000) throw Error();
  const img = await createImageBitmap(file, { resizeWidth: 40, resizeHeight: 40 });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 40;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  img.close();
  const data = ctx.getImageData(0, 0, 40, 40).data;
  const map = new Map<string, number>();
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const h = "#" + [0, 1, 2].map((j) => ((data[i + j] & 224) | 16).toString(16)).join("");
    map.set(h, (map.get(h) || 0) + 1);
  }
  return [...map]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([h]) => h);
}
// Only synthetic inputs enter this recorder. Never sample the live preview.
export function record(scene: Scene, done: () => void) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 360;
  const ctx = canvas.getContext("2d")!;
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
  const p = new Player();
  const fx = scene.base;
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  recorder.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    save(new Blob(chunks, { type: "video/webm" }), "Glowdeck.webm");
    done();
  };
  const start = performance.now();
  recorder.start();
  const timer = setInterval(() => {
    const t = (performance.now() - start) / 1000;
    const effect = EFFECTS.find((e) => e.id === fx.effectId);
    const context = { t: t * fx.speed, now: t, c1: rgb(fx.color1), c2: rgb(fx.color2), presses: [] };
    p.analyze(scene, p.bands, t, true);
    const colors = KEYS.map((k) =>
      fx.mode === "audio"
        ? renderAudio(k, p.bands, fx.audioStyle, context.c1, context.c2)
        : fx.mode === "effects" && effect
          ? effect.render(k, context)
          : blend(context.c1, context.c2, 0.5 + 0.5 * Math.sin(t * 2 + k.nx * 5)),
    );
    mix(scene, colors, t, t, [], p.bands);
    ctx.fillStyle = "#0b0b13";
    ctx.fillRect(0, 0, 960, 360);
    KEYS.forEach((k, i) => {
      ctx.fillStyle = "rgb(" + colors[i].join(",") + ")";
      ctx.beginPath();
      ctx.roundRect(15 + k.x * 62, 25 + k.row * 62, k.w * 62 - 5, 57, 10);
      ctx.fill();
    });
    if (t >= Math.min(scene.seconds, 15)) {
      clearInterval(timer);
      recorder.stop();
    }
  }, 33);
}
