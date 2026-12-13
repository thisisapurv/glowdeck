const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("lighting", {
  react(callback) {
    const listener = (_, code) => callback(code);
    ipcRenderer.on("lighting:key", listener);
    return ipcRenderer.invoke("lighting:reactive", true).then((ok) => {
      if (!ok) ipcRenderer.removeListener("lighting:key", listener);
      return ok;
    });
  },
  stop() {
    ipcRenderer.removeAllListeners("lighting:key");
    return ipcRenderer.invoke("lighting:reactive", false);
  },
});

contextBridge.exposeInMainWorld("studio", {
  signal: (enabled) => ipcRenderer.invoke("studio:signal", enabled),
  status: () => ipcRenderer.invoke("studio:status"),
  enable: () => ipcRenderer.invoke("studio:watch"),
  disable: () => ipcRenderer.send("studio:disable"),
  names: (names) => ipcRenderer.send("studio:names", names),
  sound: () => ipcRenderer.send("studio:sound"),
  command(callback) {
    const fn = (_, command) => callback(command);
    ipcRenderer.on("studio:command", fn);
    return () => ipcRenderer.removeListener("studio:command", fn);
  },
});
