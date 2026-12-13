import type { FizzKey, RgbColor } from "../keyboard/layout";

export type AudioKind = "mic" | "system";
export type AudioStyle = "bars" | "wave" | "pulse";

export class SourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SourceError";
  }
}

export interface AudioMeter {
  read: (out: Float32Array) => void;
  stop: () => void;
}

/** Captures either microphone input or system loopback audio into a 14-band FFT spectrum. */
export async function startAudio(kind: AudioKind, onEnd: () => void): Promise<AudioMeter> {
  let stream: MediaStream;
  try {
    stream =
      kind === "mic"
        ? await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            },
          })
        : await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
  } catch {
    throw new SourceError(
      kind === "mic"
        ? "Microphone access was not allowed."
        : "Sharing was cancelled or blocked. If this keeps happening, open the app in its own browser tab.",
    );
  }

  if (stream.getAudioTracks().length === 0) {
    stream.getTracks().forEach((t) => t.stop());
    throw new SourceError('No sound was shared. Pick a screen or tab and switch on "Share audio".');
  }

  stream.getTracks().forEach((t) => t.addEventListener("ended", onEnd));

  let context: AudioContext | undefined;
  try {
    const ctx = context = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.72;
    ctx.createMediaStreamSource(stream).connect(analyser);

    const bins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    const hzPerBin = ctx.sampleRate / analyser.fftSize;
    const lowHz = 45;
    const highHz = 12000;

    return {
      read(out) {
        analyser.getByteFrequencyData(bins);
        for (let b = 0; b < 14; b++) {
          const from = Math.floor((lowHz * Math.pow(highHz / lowHz, b / 14)) / hzPerBin);
          const to = Math.max(from + 1, Math.floor((lowHz * Math.pow(highHz / lowHz, (b + 1) / 14)) / hzPerBin));
          let peak = 0;
          for (let i = from; i < to; i++) {
            peak = Math.max(peak, bins[i] ?? 0);
          }
          out[b] = Math.min(1, Math.pow(peak / 255, 1.6) * (1 + b / 14));
        }
      },
      stop() {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close().catch(() => {});
      },
    };
  } catch {
    stream.getTracks().forEach(track => track.stop());
    void context?.close().catch(() => undefined);
    throw new SourceError("Could not initialize the audio visualizer.");
  }
}

const lerp = (a: RgbColor, b: RgbColor, t: number): RgbColor => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Maps 14 frequency bands onto a single key using the selected visualization style. */
export function renderAudio(k: FizzKey, bands: Float32Array, style: AudioStyle, c1: RgbColor, c2: RgbColor): RgbColor {
  if (style === "pulse") {
    const bass = Math.max(bands[0] ?? 0, bands[1] ?? 0, bands[2] ?? 0);
    const d = Math.hypot((k.nx - 0.5) * 3, k.ny - 0.5) / 1.6;
    const v = Math.max(0, Math.min(1, bass * 1.6 - d));
    return lerp([c2[0] * 0.08, c2[1] * 0.08, c2[2] * 0.08], c1, v);
  }

  if (style === "wave") {
    const away = Math.abs(k.nx - 0.5) * 2;
    const level = bands[Math.min(13, Math.floor(away * 14))] ?? 0;
    const c = lerp(c1, c2, away);
    return [c[0] * level, c[1] * level, c[2] * level];
  }

  const level = bands[Math.min(13, Math.floor(k.nx * 14))] ?? 0;
  const fromBottom = 4 - k.row;
  const lit = Math.max(0, Math.min(1, level * 5 - fromBottom));
  const c = lerp(c1, c2, fromBottom / 4);
  return [c[0] * lit, c[1] * lit, c[2] * lit];
}
