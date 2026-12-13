import { KEYS } from "../src/lib/keyboard/layout";
import { EFFECTS } from "../src/lib/effects/presets";

const board = document.querySelector<HTMLElement>("#board")!;
const keys = KEYS.map((k) => {
  const el = document.createElement("span");
  el.textContent = k.label;
  Object.assign(el.style, {
    left: (k.x / 15) * 100 + "%",
    top: k.row * 20 + "%",
    width: (k.w / 15) * 100 + "%",
  });
  board.append(el);
  return el;
});
const select = document.querySelector<HTMLSelectElement>("#effects")!;
const speed = document.querySelector<HTMLInputElement>("#speed")!;
const pause = document.querySelector<HTMLButtonElement>("#pause")!;
const label = document.querySelector<HTMLElement>("#effect")!;
const choices = ["aurora", "vapor", "ocean", "plasma", "fire", "matrix", "ripple", "spiral"].map((id) =>
  EFFECTS.find((x) => x.id === id)!,
);
choices.forEach((f) => select.add(new Option(f.name, f.id)));
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let visible = true,
  t = 2.6,
  last = performance.now(),
  frame = 0;
function draw() {
  const fx = choices[select.selectedIndex];
  const ctx = {
    t,
    now: t,
    c1: [47, 255, 182] as const,
    c2: [163, 68, 255] as const,
    presses: [0, 1, 2].map((i) => ({ nx: [0.2, 0.56, 0.87][i], ny: 0.5, at: t - ((t + i * 0.7) % 2.1) })),
  };
  KEYS.forEach((k, i) => {
    const color = fx.render(k, ctx).map(Math.round).join(" ");
    keys[i].style.setProperty("--rgb", color);
  });
}
function tick(now: number) {
  if (now - last >= 40) {
    t += (Math.min(100, now - last) * Number(speed.value)) / 1000;
    last = now;
    draw();
  }
  frame = requestAnimationFrame(tick);
}
function update() {
  cancelAnimationFrame(frame);
  label.textContent = select.selectedOptions[0].textContent;
  pause.textContent = playing ? "Pause" : "Play";
  last = performance.now();
  draw();
  if (playing && visible) frame = requestAnimationFrame(tick);
}
pause.onclick = () => {
  playing = !playing;
  update();
};
select.onchange = update;
document.querySelector<HTMLButtonElement>("#next")!.onclick = () => {
  select.selectedIndex = (select.selectedIndex + 1) % choices.length;
  update();
};
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  update();
}).observe(board);
update();
document.querySelectorAll<HTMLElement>("#demo [hidden]").forEach((el) => {
  el.hidden = false;
});
