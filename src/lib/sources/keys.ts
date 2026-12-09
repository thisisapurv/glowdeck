const KEYS_URL = "/__glowdeck/keys";

/**
 * Listens for key presses while another application is focused, delivered as `KeyboardEvent.code`
 * strings over SSE from the desktop shell. Returns a function to stop listening.
 */
export function listenDesktopKeys(onKey: (code: string) => void): () => void {
  const stream = new EventSource(KEYS_URL);
  stream.onmessage = (event) => onKey(String(event.data));
  return () => stream.close();
}
