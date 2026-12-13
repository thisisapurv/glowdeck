export const VENDOR_ID = 0x258a;
export const PRODUCT_ID = 0x0049;
export const LIVE_REPORT_ID = 8;

export class KeyboardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeyboardError";
  }
}

export interface ConnectedKeyboard {
  readonly name: string;
  send: (frame: Uint8Array<ArrayBuffer>) => Promise<void>;
  close: () => Promise<void>;
  onDisconnect: (fn: () => void) => void;
}

function getHid(): HID | undefined {
  return typeof navigator !== "undefined" ? navigator.hid : undefined;
}

export function isWebHidSupported(): boolean {
  return getHid() !== undefined;
}

function hasLiveReport(collection: HIDCollectionInfo): boolean {
  const reports = collection.featureReports ?? [];
  if (reports.some((r) => r.reportId === LIVE_REPORT_ID)) return true;
  return (collection.children ?? []).some(hasLiveReport);
}

const isFizzDevice = (device: HIDDevice): boolean =>
  device.vendorId === VENDOR_ID && device.productId === PRODUCT_ID;

/**
 * Verifies the device identifies as a Redragon Fizz K616 and exposes Feature Report 8
 * for live per-key RGB control.
 */
export function isFizzKeyboard(device: HIDDevice): boolean {
  return isFizzDevice(device) && device.collections.some(hasLiveReport);
}

const findLiveDevice = (devices: readonly HIDDevice[]): HIDDevice | undefined => devices.find(isFizzKeyboard);

function wrapDevice(hid: HID, device: HIDDevice): ConnectedKeyboard {
  let onGone: (() => void) | undefined;
  const listener = (event: HIDConnectionEvent) => {
    if (event.device !== device) return;
    hid.removeEventListener("disconnect", listener);
    onGone?.();
  };
  hid.addEventListener("disconnect", listener);

  return {
    name: device.productName || "Redragon Fizz K616",
    send: (frame) => device.sendFeatureReport(LIVE_REPORT_ID, frame),
    close: async () => {
      hid.removeEventListener("disconnect", listener);
      if (device.opened) await device.close();
    },
    onDisconnect: (fn) => {
      onGone = fn;
    },
  };
}

/** Prompts for a wired Redragon Fizz K616 and opens its live-lighting interface. */
export async function connectKeyboard(): Promise<ConnectedKeyboard> {
  const hid = getHid();
  if (!hid) {
    throw new KeyboardError(
      "This browser can't talk to keyboards. Use Chrome, Edge, or the Glowdeck desktop app.",
    );
  }

  let devices: HIDDevice[];
  try {
    devices = await hid.requestDevice({
      filters: [{ vendorId: VENDOR_ID, productId: PRODUCT_ID }],
    });
  } catch {
    throw new KeyboardError(
      "The browser blocked the keyboard picker here. Open this app in its own browser tab and try again.",
    );
  }

  if (devices.length === 0) {
    throw new KeyboardError(
      "No keyboard was chosen. Plug the Fizz in with its USB cable, then pick it from the list.",
    );
  }

  const device = findLiveDevice(devices) ?? findLiveDevice(await hid.getDevices().catch(() => []));
  if (!device) {
    throw new KeyboardError(
      "That isn't a Redragon Fizz K616. Glowdeck only works with the Fizz, plugged in by USB cable.",
    );
  }

  try {
    if (!device.opened) await device.open();
  } catch {
    throw new KeyboardError(
      "Couldn't open the keyboard. Close the Redragon software if it is running, then try again.",
    );
  }

  return wrapDevice(hid, device);
}

/** Reopens an already-authorized Redragon Fizz K616 without showing a picker. */
export async function reconnectKeyboard(): Promise<ConnectedKeyboard | undefined> {
  const hid = getHid();
  if (!hid) return undefined;

  const device = findLiveDevice(await hid.getDevices());
  if (!device) return undefined;

  if (!device.opened) await device.open();
  return wrapDevice(hid, device);
}

/** Invokes `fn` whenever a Fizz K616 USB interface connects; returns a cleanup callback. */
export function onKeyboardPlugged(fn: () => void): () => void {
  const hid = getHid();
  if (!hid) return () => {};

  const listener = (event: HIDConnectionEvent) => {
    if (isFizzDevice(event.device)) fn();
  };
  hid.addEventListener("connect", listener);
  return () => hid.removeEventListener("connect", listener);
}

/** Synchronize only pre-authorized K616 interfaces with verified live reports. */
export async function synchronizeKeyboards(): Promise<ConnectedKeyboard> {
  const hid = getHid();
  if (!hid) throw new KeyboardError("WebHID is not available.");
  const devices = [...new Set((await hid.getDevices()).filter(isFizzKeyboard))];
  if (!devices.length) throw new KeyboardError("Connect and authorize a K616 first.");
  const active = new Set<ConnectedKeyboard>();
  let gone: (() => void) | undefined;
  for (const device of devices) {
    try {
      if (!device.opened) await device.open();
      const kb = wrapDevice(hid, device);
      active.add(kb);
      kb.onDisconnect(() => {
        active.delete(kb);
        if (!active.size) gone?.();
      });
    } catch {
      /* Report the actual connected count below. */
    }
  }
  if (!active.size) throw new KeyboardError("No K616 interface opened. Close other RGB apps.");
  return {
    get name() {
      return active.size + " × Fizz K616";
    },
    async send(frame) {
      const writes = await Promise.allSettled([...active].map((k) => k.send(frame)));
      if (writes.every((r) => r.status === "rejected")) throw new KeyboardError("No keyboards responded.");
    },
    async close() {
      gone = undefined;
      await Promise.allSettled([...active].map((k) => k.close()));
      active.clear();
    },
    onDisconnect(fn) {
      gone = fn;
    },
  };
}
