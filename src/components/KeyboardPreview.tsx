import type { MutableRefObject } from "react";
import { KEYS, type FizzKey } from "../lib/keyboard/layout";

const maps: Record<string, string> = {
  QWERTZ: "QWERTZUIOP[]ASDFGHJKL;'YXCVBNM,./",
  Colemak: "QWFPGJLUY;[]ARSTDHNEIO'ZXCVBKM,./",
  Dvorak: "',.PYFGCRL/=AOEUIDHTNS-;QJKXBMWVZ",
};
const original = "QWERTYUIOP[]ASDFGHJKL;'ZXCVBNM,./";
function legend(label: string, layout: string) {
  return label.length === 1 ? (maps[layout]?.[original.indexOf(label)] ?? label) : label;
}
interface KeyboardPreviewProps {
  layout: string;
  selected: number[];
  keyEls: MutableRefObject<(HTMLButtonElement | null)[]>;
  onKeyClick: (key: FizzKey) => void;
}

/** Interactive 60% Redragon Fizz K616 keycap grid driven by `--led` CSS custom properties. */
export function KeyboardPreview({ layout, selected, keyEls, onKeyClick }: KeyboardPreviewProps) {
  return (
    <section aria-label="Keyboard preview" className="rounded-xl border border-border bg-deck p-3 sm:p-5">
      <div className="relative w-full" style={{ aspectRatio: "15 / 5" }}>
        {KEYS.map((key, index) => (
          <button
            key={key.code}
            type="button"
            aria-pressed={selected.includes(index)}
            aria-label={key.code}
            data-testid={`key-${key.code}`}
            ref={(el) => {
              keyEls.current[index] = el;
            }}
            onClick={() => onKeyClick(key)}
            className="absolute p-[0.35%] key"
            style={{
              left: `${(key.x / 15) * 100}%`,
              top: `${(key.row / 5) * 100}%`,
              width: `${(key.w / 15) * 100}%`,
              height: "20%",
            }}
          >
            <span
              className="flex size-full items-start rounded-[18%/26%] border border-border bg-keycap px-[8%] py-[6%] font-mono text-[clamp(7px,1.05vw,12px)] leading-none text-foreground"
              style={{
                boxShadow: "inset 0 0 0 2px var(--led, transparent), 0 0 16px -2px var(--led, transparent)",
                backgroundImage:
                  "linear-gradient(color-mix(in oklab, var(--led, transparent) 45%, transparent), color-mix(in oklab, var(--led, transparent) 45%, transparent))",
              }}
            >
              {legend(key.label, layout)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
