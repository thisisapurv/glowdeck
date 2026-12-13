import { afterEach, expect, it, vi } from "vitest";
import { reconnectKeyboard, isFizzKeyboard } from "./keyboard/hid";
import { listenDesktopKeys } from "./sources/keys";
import { startScreenMirror } from "./sources/wallpaper";
import { startAudio } from "./sources/audio";
import { DEFAULTS, parseSettings } from "./settings";

afterEach(() => vi.unstubAllGlobals());

function keyboard() {
  return Object.assign(new EventTarget(), {
    vendorId: 0x258a, productId: 0x49, opened: true, productName: "Test",
    collections: [{children:[{featureReports:[{reportId:8}]}]}],
    open: vi.fn(), close: vi.fn(), sendFeatureReport: vi.fn(),
  });
}

it("requires the expected model and live collection", () => {
  const kb = keyboard();
  expect(isFizzKeyboard(kb)).toBe(true);
  kb.productId++;
  expect(isFizzKeyboard(kb)).toBe(false);
  expect(isFizzKeyboard(Object.assign(keyboard(), { collections: [] }))).toBe(false);
});

it("drops disconnect listeners after unplugging", async () => {
  const device = keyboard();
  const hid = Object.assign(new EventTarget(), { getDevices: async () => [device] });
  vi.stubGlobal("navigator", {hid});
  const connection = await reconnectKeyboard();
  const gone = vi.fn();
  connection?.onDisconnect(gone);
  for (const d of [keyboard(), device, device])
    hid.dispatchEvent(Object.assign(new Event("disconnect"), {device:d}));
  expect(gone).toHaveBeenCalledTimes(1);
});

it("rejects oversized saved settings before parsing", () => {
  expect(parseSettings(JSON.stringify({brightness:15, x:"a".repeat(17000)}), [])).toEqual(DEFAULTS);
});

it("stops background reactions and ignores late notifications", async () => {
  let deliver = (_code:string) => {};
  const stop = vi.fn(async () => true);
  vi.stubGlobal("window", {lighting:{stop, react:async (fn:typeof deliver) => {deliver=fn; return true;}}});
  const event = vi.fn();
  const unsubscribe = listenDesktopKeys(event, vi.fn());
  unsubscribe();
  deliver("Space");
  expect(event).not.toHaveBeenCalled();
  expect(stop).toHaveBeenCalledOnce();
});

it("reports declined consent", async () => {
  vi.stubGlobal("window", {lighting:{react: async () => false,stop:async()=>true}});
  const denied = vi.fn();
  const unsubscribe = listenDesktopKeys(vi.fn(), denied);
  await vi.waitFor(() => expect(denied).toHaveBeenCalledOnce());
  unsubscribe();
});

it("releases screen and mic tracks if initialization fails", async () => {
  const stop = vi.fn();
  const tracks = () => [{stop,addEventListener:vi.fn()}];
  const capture = async () => ({getTracks:tracks, getAudioTracks:tracks});
  vi.stubGlobal("navigator",{mediaDevices:{getDisplayMedia:capture,getUserMedia:capture}});
  vi.stubGlobal("document",{createElement:()=>({play:async()=>{throw Error();}})});
  vi.stubGlobal("AudioContext",class {constructor(){throw Error();}});
  await expect(startScreenMirror(vi.fn())).rejects.toThrow("screen preview");
  await expect(startAudio("mic",vi.fn())).rejects.toThrow("audio visualizer");
  expect(stop).toHaveBeenCalledTimes(2);
});
