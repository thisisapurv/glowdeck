declare global {
  interface Window {
    lighting?: {
      react: (fn: (code: string) => void) => Promise<boolean>;
      stop: () => Promise<boolean>;
    };
  }
}

export function listenDesktopKeys(onKey: (code: string) => void, unavailable: () => void) {
  const bridge = window.lighting;
  let active = true;
  if (!bridge) unavailable();
  else void bridge.react(code => { if (active) onKey(code); })
    .catch(() => false).then(ok => { if (active && !ok) unavailable(); });
  return () => {
    active = false;
    void bridge?.stop().catch(() => false);
  };
}
