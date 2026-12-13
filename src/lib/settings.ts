import type { AudioStyle } from "./sources/audio";

export type LightingMode = "effects" | "wallpaper" | "audio";
export type WallpaperMotion = "still" | "drift";

export interface GlowdeckSettings {
  readonly mode: LightingMode;
  readonly effectId: string;
  readonly brightness: number;
  readonly speed: number;
  readonly color1: string;
  readonly color2: string;
  readonly motion: WallpaperMotion;
  readonly vivid: number;
  readonly audioStyle: AudioStyle;
  readonly followDesktop: boolean;
}

export const STORAGE_KEY = "glowdeck.settings.v1";

export const DEFAULTS: GlowdeckSettings = {
  mode: "effects",
  effectId: "aurora",
  brightness: 100,
  speed: 1,
  color1: "#b6ff3c",
  color2: "#ff2fb3",
  motion: "still",
  vivid: 1.6,
  audioStyle: "bars",
  followDesktop: false,
};

const MODES: readonly LightingMode[] = ["effects", "wallpaper", "audio"];
const MOTIONS: readonly WallpaperMotion[] = ["still", "drift"];
const AUDIO_STYLES: readonly AudioStyle[] = ["bars", "wave", "pulse"];

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

const clampRange = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

const parseHexColor = (value: unknown, fallback: string): string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;

/** Reads persisted settings JSON; any missing, malformed, or out-of-range fields fall back to defaults. */
export function parseSettings(raw: string | null, effectIds: readonly string[]): GlowdeckSettings {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw && raw.length <= 16384 ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      saved = parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore corrupted storage payloads and fall back to defaults.
  }

  return {
    mode: oneOf(saved.mode, MODES, DEFAULTS.mode),
    effectId: oneOf(saved.effectId, effectIds, DEFAULTS.effectId),
    brightness: Math.round(clampRange(saved.brightness, 5, 100, DEFAULTS.brightness)),
    speed: clampRange(saved.speed, 0.25, 3, DEFAULTS.speed),
    color1: parseHexColor(saved.color1, DEFAULTS.color1),
    color2: parseHexColor(saved.color2, DEFAULTS.color2),
    motion: oneOf(saved.motion, MOTIONS, DEFAULTS.motion),
    vivid: clampRange(saved.vivid, 1, 3, DEFAULTS.vivid),
    audioStyle: oneOf(saved.audioStyle, AUDIO_STYLES, DEFAULTS.audioStyle),
    followDesktop: saved.followDesktop === true,
  };
}
