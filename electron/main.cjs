// Desktop shell for Glowdeck. Serves built assets inside an isolated browser session, grants
// WebHID/media/screen-capture permissions to its own origin, exposes desktop wallpaper &
// global keystrokes, and keeps live lighting running in the Windows system tray.
const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  desktopCapturer,
  dialog,
  nativeImage,
  net,
  session,
  powerMonitor,
  ipcMain,
} = require("electron");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { domCode } = require("./keys.cjs");

const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const PORT =
  20000 + ([...app.getName()].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % 12000);
const HOST = `127.0.0.1:${PORT}`;
const ORIGIN = `http://${HOST}`;

const WALLPAPER_PATH = "/__glowdeck/wallpaper";
let locked = false;
let mainWindow = null;
let tray = null;
let isQuitting = false;
let trayBalloonShown = false;

async function fileResponse(file) {
  const response = await net.fetch(pathToFileURL(file).href);
  return new Response(response.body, {
    headers: {
      "content-type": response.headers.get("content-type") ?? "application/octet-stream",
      "cache-control": "no-store",
    },
  });
}

const isPicture = (file) => {
  try {
    if (!file || !path.isAbsolute(file) || file.startsWith("\\\\")) return false;
    const stat = fs.lstatSync(file);
    return stat.isFile() && stat.size > 0 && stat.size <= 24 * 1024 * 1024;
  } catch {
    return false;
  }
};

function wallpaperFile() {
  if (!app.isPackaged && isPicture(process.env.GLOWDECK_WALLPAPER)) return process.env.GLOWDECK_WALLPAPER;
  if (process.platform !== "win32") return undefined;
  const current = path.join(process.env.APPDATA ?? "", "Microsoft", "Windows", "Themes", "TranscodedWallpaper");
  if (isPicture(current)) return current;
  try {
    const out = execFileSync(
      path.join(process.env.SystemRoot, "System32", "reg.exe"),
      ["query", "HKCU\\Control Panel\\Desktop", "/v", "WallPaper"],
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: 1500,
      },
    );
    const chosen = /WallPaper\s+REG_SZ\s+(.+)/i.exec(out)?.[1]?.trim();
    if (isPicture(chosen)) return chosen;
  } catch {
    // Plain color desktop background (no wallpaper file)
  }
  return undefined;
}

function wallpaperResponse(method) {
  const file = wallpaperFile();
  const headers = { "x-glowdeck": "1", "cache-control": "no-store" };
  if (!file) return new Response(null, { status: 404, headers });
  const { mtimeMs, size } = fs.statSync(file);
  headers["x-wallpaper-version"] = `${Math.round(mtimeMs)}-${size}`;
  if (size > 24 * 1024 * 1024) return new Response(null, { status: 413, headers });
  if (method === "HEAD") return new Response(null, { headers });
  const bytes = fs.readFileSync(file);
  const type =
    bytes[0] === 0xff && bytes[1] === 0xd8
      ? "image/jpeg"
      : bytes[0] === 0x89 && bytes[1] === 0x50
        ? "image/png"
        : bytes[0] === 0x42 && bytes[1] === 0x4d
          ? "image/bmp"
          : null;
  if (!type) return new Response(null, { status: 415, headers });
  headers["content-type"] = type;
  return new Response(method === "HEAD" ? null : bytes, { status: 200, headers });
}

const keyListeners = new Set();
let keyHook;

function stopKeys() {
  keyListeners.clear();
  if (!keyHook) return;
  keyHook.removeAllListeners("keydown");
  keyHook.removeAllListeners("keyup");
  try {
    keyHook.stop();
    keyHook = undefined;
  } catch {
    // End the process if a native input hook cannot be released.
    app.exit(1);
  }
}

function startKeyHook() {
  if (keyHook) return Boolean(keyHook);
  try {
    const { uIOhook } = require("uiohook-napi");
    const held = new Set();
    keyHook = uIOhook;
    uIOhook.on("keydown", (event) => {
      if (held.has(event.keycode)) return;
      held.add(event.keycode);
      if (!keyListeners.size || BrowserWindow.getFocusedWindow()) return;
      const code = domCode(event.keycode);
      if (code) {
        for (const send of keyListeners) send(code);
      }
    });
    uIOhook.on("keyup", (event) => held.delete(event.keycode));
    uIOhook.start();
  } catch (error) {
    console.error("Global key listener unavailable");
    stopKeys();
  }
  return Boolean(keyHook);
}

ipcMain.handle("lighting:reactive", (event, enabled) => {
  if (
    locked ||
    typeof enabled !== "boolean" ||
    event.sender !== mainWindow?.webContents ||
    event.senderFrame !== event.sender.mainFrame ||
    !isOwn(event.senderFrame.url)
  )
    return false;
  if (!enabled) {
    stopKeys();
    return true;
  }
  if (!mainWindow.isFocused() || keyListeners.size) return false;
  const choice = dialog.showMessageBoxSync(mainWindow, {
    type: "question",
    buttons: ["Cancel", "Enable for this effect"],
    defaultId: 0,
    cancelId: 0,
    message: "React to keyboard input from other applications?",
    detail:
      "This includes sensitive input. Lighting uses key positions locally. Stop capture or switch effects to end access.",
  });
  if (choice !== 1 || locked || event.sender.isDestroyed() || !startKeyHook()) return false;
  keyListeners.add((code) => {
    if (!event.sender.isDestroyed()) event.sender.send("lighting:key", code);
  });
  return true;
});

// Intercept the original origin in this Electron session only. Keep existing
// localStorage without opening a socket or exposing input to other processes.
async function serve(req) {
  try {
    const url = new URL(req.url);
    if (url.origin !== ORIGIN || !["GET", "HEAD"].includes(req.method)) return Response.error();
    if (url.pathname === WALLPAPER_PATH) {
      if (locked || (req.referrer && !isOwn(req.referrer))) return Response.error();
      return wallpaperResponse(req.method);
    }
    const name = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (!/^(index\.html|favicon\.svg|assets\/[a-zA-Z0-9_.-]+)$/.test(name))
      return new Response(null, { status: 404 });
    const response = await fileResponse(path.join(DIST, name));
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Permissions-Policy", "camera=(), geolocation=(), usb=(), serial=()");
    return response;
  } catch {
    return new Response(null, { status: 500 });
  }
}

const isFizz = (d) => d?.vendorId === 0x258a && d?.productId === 0x0049;
const isOwn = (url) => typeof url === "string" && url.startsWith(`${ORIGIN}/`);

function allowDevices() {
  const ses = session.defaultSession;
  const allowed = new Set(["hid", "media", "display-capture"]);
  ses.setPermissionCheckHandler(
    (_contents, permission, origin) =>
      !locked && allowed.has(permission) && isOwn(`${origin}/`.replace(/\/+$/, "/")),
  );
  ses.setPermissionRequestHandler((contents, permission, done, details) =>
    done(
      (permission !== "media" || (details.mediaTypes?.length === 1 && details.mediaTypes[0] === "audio")) &&
        !locked &&
        contents === mainWindow?.webContents &&
        allowed.has(permission) &&
        isOwn(contents.getURL()),
    ),
  );
  ses.setDevicePermissionHandler(
    (details) =>
      !locked &&
      details.deviceType === "hid" &&
      isFizz(details.device) &&
      isOwn(`${details.origin}/`.replace(/\/+$/, "/")),
  );

  const hasLiveReport = (node) =>
    Boolean(node) &&
    typeof node === "object" &&
    ((Array.isArray(node.featureReports) && node.featureReports.some((r) => r?.reportId === 8)) ||
      Object.values(node).some((v) => (Array.isArray(v) ? v.some(hasLiveReport) : hasLiveReport(v))));

  ses.on("select-hid-device", (event, details, callback) => {
    event.preventDefault();
    const list = (details.deviceList ?? []).filter(isFizz);
    if (locked) return callback("");
    const pick = list.find((d) => hasLiveReport(d.collections)) ?? list[0];
    callback(pick?.deviceId ?? "");
  });

  ses.setDisplayMediaRequestHandler((request, callback) => {
    if (
      locked ||
      !request.userGesture ||
      !request.frame ||
      request.frame !== mainWindow?.webContents.mainFrame ||
      !isOwn(request.frame.url)
    )
      return callback({});
    desktopCapturer
      .getSources({ types: ["screen"] })
      .then((sources) => {
        if (locked || !sources.length) return callback({});
        for (const win of BrowserWindow.getAllWindows()) win.setContentProtection(true);
        const picked =
          sources.length === 1
            ? 0
            : dialog.showMessageBoxSync(mainWindow, {
                type: "question",
                message: "Choose a display to share",
                buttons: [...sources.map((s) => s.name), "Cancel"],
                cancelId: sources.length,
                defaultId: sources.length,
              });
        if (locked || !sources[picked]) return callback({});
        const streams = { video: sources[picked] };
        if (request.audioRequested && process.platform === "win32") streams.audio = "loopback";
        callback(streams);
      })
      .catch(() => callback({}));
  });
}

function loadAppIcon(fileName) {
  const candidates = [path.join(ROOT, "build", fileName), path.join(process.resourcesPath ?? "", fileName)];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const img = nativeImage.createFromPath(candidate);
      if (!img.isEmpty()) return img;
    }
  }
  return nativeImage.createEmpty();
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function quitApp() {
  isQuitting = true;
  app.quit();
}

let sceneNames = [],
  watchApp = false,
  signalFile = "";
ipcMain.handle("studio:signal", async (e, enable) => {
  signalFile = "";
  if (!enable || !trusted(e) || !mainWindow.isFocused()) return false;
  const { filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: "Follow local status JSON until capture stops",
    properties: ["openFile"],
    filters: [{ name: "Status", extensions: ["json"] }],
  });
  const f = filePaths[0];
  if (!f || !trusted(e) || !f.toLowerCase().endsWith(".json") || !path.isAbsolute(f) || f.startsWith("\\\\"))
    return false;
  signalFile = f;
  return true;
});
function readStatus() {
  if (!signalFile) return null;
  try {
    const stat = fs.lstatSync(signalFile);
    if (!stat.isFile() || stat.size > 4096) return null;
    const data = JSON.parse(fs.readFileSync(signalFile, "utf8").replace(/^\uFEFF/, ""));
    if (!data || typeof data !== "object") return null;
    return {
      scene: typeof data.scene === "string" ? data.scene.slice(0, 42) : undefined,
      build: ["Failed", "Success", ""].includes(data.build) ? data.build : undefined,
      meeting: typeof data.meeting === "boolean" ? data.meeting : undefined,
      muted: typeof data.muted === "boolean" ? data.muted : undefined,
    };
  } catch {
    return null;
  }
}
function trusted(e) {
  return (
    !locked &&
    e.sender === mainWindow?.webContents &&
    e.senderFrame === e.sender.mainFrame &&
    isOwn(e.senderFrame?.url)
  );
}
ipcMain.handle("studio:watch", (e) => {
  if (!trusted(e) || !mainWindow.isFocused()) return false;
  watchApp =
    dialog.showMessageBoxSync(mainWindow, {
      type: "question",
      buttons: ["Cancel", "Allow this session"],
      defaultId: 0,
      cancelId: 0,
      message: "Match lighting to the foreground application?",
      detail: "Glowdeck reads the active executable name locally once per second. Stop capture to disable it.",
    }) === 1;
  return watchApp;
});
ipcMain.on("studio:disable", (e) => {
  if (trusted(e)) watchApp = false;
});
ipcMain.on("studio:sound", (e) => {
  if (trusted(e) && mainWindow.isFocused() && process.platform === "win32")
    void require("electron")
      .shell.openExternal("ms-settings:sound")
      .catch(() => {});
});
ipcMain.handle("studio:status", (e) => {
  if (!trusted(e)) return null;
  return {
    ...require("./desktop.cjs").signals(watchApp),
    idle: powerMonitor.getSystemIdleTime(),
    battery: powerMonitor.isOnBatteryPower(),
    signal: readStatus(),
  };
});
ipcMain.on("studio:names", (e, names) => {
  if (
    !trusted(e) ||
    !Array.isArray(names) ||
    names.length > 48 ||
    names.some((n) => typeof n !== "string" || n.length > 42)
  )
    return;
  sceneNames = names;
  updateTrayMenu();
});
function sendCommand(cmd) {
  if (!locked && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("studio:command", cmd);
}
function updateTrayMenu() {
  if (!tray || tray.isDestroyed()) return;
  const visible = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible());
  const menu = Menu.buildFromTemplate([
    {
      label: visible ? "Hide Glowdeck to Tray" : "Show Glowdeck",
      click: () => {
        if (visible) mainWindow?.hide();
        else showMainWindow();
      },
    },
    {
      label: "Scenes",
      enabled: sceneNames.length > 0,
      submenu: sceneNames.map((name, i) => ({
        label: name.replaceAll("&", "&&"),
        click: () => sendCommand("load:" + i),
      })),
    },
    ...[
      ["Next scene", "next"],
      ["Raise brightness limit", "up"],
      ["Lower brightness limit", "down"],
      ["Toggle blackout", "off"],
    ].map(([label, c]) => ({ label, click: () => sendCommand(c) })),
    {
      label: "Stop capture and reload studio",
      click: () => {
        showMainWindow();
        stopKeys();
        if (!locked) mainWindow?.reload();
      },
    },
    { type: "separator" },
    {
      label: "Quit Glowdeck",
      click: quitApp,
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  if (tray) return;
  const icon = loadAppIcon("tray.png");
  tray = new Tray(icon.isEmpty() ? loadAppIcon("icon.png") : icon);
  tray.setToolTip("Glowdeck — Redragon Fizz K616 Live Lighting");
  tray.on("click", showMainWindow);
  tray.on("double-click", showMainWindow);
  updateTrayMenu();
}

function createWindow() {
  const windowIcon = loadAppIcon("icon.png");
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 840,
    minHeight: 640,
    backgroundColor: "#0b0b10",
    autoHideMenuBar: true,
    icon: windowIcon.isEmpty() ? undefined : windowIcon,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged,
      webviewTag: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.on("close", (event) => {
    if (isQuitting) return;
    event.preventDefault();
    mainWindow.hide();
    updateTrayMenu();
    if (!trayBalloonShown && process.platform === "win32" && tray && !tray.isDestroyed()) {
      trayBalloonShown = true;
      try {
        tray.displayBalloon({
          title: "Glowdeck is running in the tray",
          content: "Keyboard lighting stays active. Right-click the tray icon to open or quit Glowdeck.",
        });
      } catch {
        // Ignore platforms or Windows policies that disable tray balloons.
      }
    }
  });

  mainWindow.on("show", updateTrayMenu);
  mainWindow.on("hide", updateTrayMenu);
  mainWindow.on("closed", () => {
    mainWindow = null;
    updateTrayMenu();
  });

  if (!locked) mainWindow.loadURL(ORIGIN + "/");
}

app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event) => event.preventDefault());
  contents.on("will-attach-webview", (event) => event.preventDefault());
  contents.on("render-process-gone", stopKeys);
  contents.on("destroyed", stopKeys);
  contents.on("did-start-navigation", () => {
    watchApp = false;
    signalFile = "";
    stopKeys();
  });
});

if (process.platform === "win32") {
  app.setAppUserModelId("com.thisisapurv.glowdeck");
}

if (!app.requestSingleInstanceLock()) {
  app.exit(0);
}

app.on("second-instance", () => {
  showMainWindow();
});

app.on("before-quit", () => {
  isQuitting = true;
});

app.on("window-all-closed", () => {
  if (isQuitting) app.quit();
});

app.on("will-quit", () => {
  try {
    stopKeys();
  } catch {
    // Ignore cleanup errors on exit.
  }
  if (tray && !tray.isDestroyed()) tray.destroy();
});

app.whenReady().then(() => {
  allowDevices();
  session.defaultSession.protocol.handle("http", serve);
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ["https://*/*", "ws://*/*", "wss://*/*"] },
    (_, done) => done({ cancel: true }),
  );
  powerMonitor.on("lock-screen", () => {
    locked = true;
    stopKeys();
    mainWindow?.webContents.loadURL("about:blank");
  });
  powerMonitor.on("unlock-screen", () => {
    locked = false;
    mainWindow?.loadURL(ORIGIN + "/");
  });
  createTray();
  createWindow();
});
