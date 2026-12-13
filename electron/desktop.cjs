// Narrow, read-only desktop signals. No window titles or paths cross the bridge.
let api;
function windows() {
  if (api) return api;
  const ffi = require("koffi");
  const user = ffi.load("user32.dll"),
    kernel = ffi.load("kernel32.dll");
  api = {
    caps: user.func("short __stdcall GetKeyState(int)"),
    window: user.func("void * __stdcall GetForegroundWindow()"),
    pid: user.func("uint32_t __stdcall GetWindowThreadProcessId(void *, _Out_ uint32_t *)"),
    open: kernel.func("void * __stdcall OpenProcess(uint32_t, int, uint32_t)"),
    name: kernel.func("int __stdcall QueryFullProcessImageNameW(void *, uint32_t, void *, _Inout_ uint32_t *)"),
    close: kernel.func("int __stdcall CloseHandle(void *)"),
  };
  return api;
}
exports.signals = (enabled) => {
  let caps = false,
    app = "";
  if (process.platform !== "win32") return { caps, app };
  try {
    const w = windows();
    caps = Boolean(w.caps(20) & 1);
    if (enabled) {
      const pid = [0];
      w.pid(w.window(), pid);
      const handle = pid[0] && w.open(0x1000, 0, pid[0]);
      if (handle)
        try {
          const buffer = Buffer.alloc(4096),
            length = [2048];
          if (w.name(handle, 0, buffer, length))
            app = require("node:path").basename(buffer.toString("utf16le", 0, length[0] * 2));
        } finally {
          w.close(handle);
        }
    }
  } catch {}
  return { caps, app };
};
