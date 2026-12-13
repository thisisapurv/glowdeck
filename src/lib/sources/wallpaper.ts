import type { FizzKey, RgbColor } from "../keyboard/layout";
import { SourceError } from "./audio";

const GRID_W = 45;
const GRID_H = 15;
const WALLPAPER_URL = "/__glowdeck/wallpaper";

export interface PictureSampler {
  update: (drift?: number, crop?: number) => void;
  sample: (key: FizzKey, vivid: number, edge?: boolean, bars?: boolean) => RgbColor;
}

/** Downsamples an image or live video element to a 45x15 grid aligned with the 3:1 keyboard aspect ratio. */
export function createPictureSampler(source: HTMLImageElement | HTMLVideoElement): PictureSampler {
  const canvas = document.createElement("canvas");
  canvas.width = GRID_W;
  canvas.height = GRID_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  let pixels: Uint8ClampedArray | undefined;

  let top = 0,
    bottom = 14;
  return {
    update(drift, crop = 0) {
      if (!ctx) return;
      const sw = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
      const sh = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
      if (!sw || !sh) return;

      const zoom = (drift === undefined ? 1 : 0.7) * (1 - 2 * crop);
      let cw = sw * zoom;
      let ch = cw / 3;
      if (ch > sh * zoom) {
        ch = sh * zoom;
        cw = ch * 3;
      }

      const px = drift === undefined ? 0.5 : 0.5 + 0.5 * Math.sin(drift * Math.PI * 2);
      const py = drift === undefined ? 0.5 : 0.5 + 0.5 * Math.cos(drift * Math.PI * 2 * 0.7);
      ctx.drawImage(source, (sw - cw) * px, (sh - ch) * py, cw, ch, 0, 0, GRID_W, GRID_H);
      pixels = ctx.getImageData(0, 0, GRID_W, GRID_H).data;
      const data = pixels;
      const dark = (row: number) => {
        for (let i = row * 180; i < (row + 1) * 180; i += 4)
          if (data[i] + data[i + 1] + data[i + 2] > 48) return false;
        return true;
      };
      top = 0;
      bottom = 14;
      while (top < 5 && dark(top)) top++;
      while (bottom > 9 && dark(bottom)) bottom--;
    },
    sample(key, vivid, edge = false, bars = false) {
      if (!pixels) return [0, 0, 0];
      const x = Math.min(GRID_W - 1, Math.floor(key.nx * GRID_W));
      const first = bars ? top : 0,
        last = bars ? bottom : 14;
      const y = edge
        ? key.ny < 0.5
          ? first
          : last
        : Math.min(last, first + Math.floor(key.ny * (last - first + 1)));
      const idx = (y * GRID_W + x) * 4;
      const r = pixels[idx] ?? 0;
      const g = pixels[idx + 1] ?? 0;
      const b = pixels[idx + 2] ?? 0;
      const grey = (r + g + b) / 3;
      return [grey + (r - grey) * vivid, grey + (g - grey) * vivid, grey + (b - grey) * vivid];
    },
  };
}

export async function checkDesktopWallpaper(): Promise<{ available: boolean; version?: string }> {
  try {
    const res = await fetch(WALLPAPER_URL, { method: "HEAD", cache: "no-store" });
    if (res.headers.get("x-glowdeck") !== "1") return { available: false };
    const version = res.ok ? res.headers.get("x-wallpaper-version") : null;
    return version ? { available: true, version } : { available: true };
  } catch {
    return { available: false };
  }
}

export async function loadDesktopWallpaper(): Promise<Blob> {
  const res = await fetch(WALLPAPER_URL, { cache: "no-store" });
  if (!res.ok || res.headers.get("x-glowdeck") !== "1") {
    throw new SourceError("Your desktop has no wallpaper picture right now, so there is nothing to copy.");
  }
  return res.blob();
}

export interface ScreenMirror {
  readonly video: HTMLVideoElement;
  stop: () => void;
}

export async function startScreenMirror(onEnd: () => void): Promise<ScreenMirror> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 15 },
      audio: false,
    });
  } catch {
    throw new SourceError(
      "Screen sharing was cancelled or blocked. If this keeps happening, open the app in its own browser tab.",
    );
  }

  stream.getTracks().forEach((t) => t.addEventListener("ended", onEnd));
  const video = document.createElement("video");
  video.muted = true;
  video.srcObject = stream;
  try {
    await video.play();
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    throw new SourceError("Could not start screen preview.");
  }

  return {
    video,
    stop: () => stream.getTracks().forEach((t) => t.stop()),
  };
}
