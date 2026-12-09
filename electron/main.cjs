// Desktop shell for Glowdeck. Serves the built web app over loopback HTTP, grants
// WebHID/media/screen-capture permissions to its own origin, exposes desktop wallpaper &
// global keystrokes, and keeps live lighting running in the Windows system tray.
const { app, BrowserWindow, Menu, Tray, desktopCapturer, dialog, nativeImage, net, session, shell } = require("electron");
const { execFileSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { Readable, pipeline } = require("node:stream");
const { pathToFileURL } = require("node:url");
const { domCode } = require("./keys.cjs");

const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const SERVER = ["index.mjs", "index.js"].map((f) => path.join(DIST, "server", f)).find((f) => fs.existsSync(f));
const CLIENT = SERVER ? path.join(DIST, "client") : DIST;

const PORT = 20000 + ([...app.getName()].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % 12000);
const HOST = `127.0.0.1:${PORT}`;
const ORIGIN = `http://${HOST}`;

const WALLPAPER_PATH = "/__glowdeck/wallpaper";
const KEYS_PATH = "/__glowdeck/keys";
const KEYS_COOKIE = "glowdeck_keys";
const KEYS_TOKEN = randomBytes(24).toString("hex");

let mainWindow = null;
let tray = null;
let isQuitting = false;
let trayBalloonShown = false;

async function fileResponse(file, range) {
  const { size } = fs.statSync(file);
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range ?? "") ?? [];
  const start = from ? Number(from) : Math.max(size - Number(to || size), 0);
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  const partial = Boolean(from || to) && start <= end;
  const response = await net.fetch(
    pathToFileURL(file).href,
    partial ? { headers: { range: `bytes=${start}-${end}` } } : undefined,
  );
  const type = response.headers.get("content-type") ?? "application/octet-stream";
  const headers = {
    "content-type": type,
    "accept-ranges": "bytes",
    "content-length": String(partial ? end - start + 1 : size),
  };
  if (partial) headers["content-range"] = `bytes ${start}-${end}/${size}`;
  return new Response(response.body, { status: partial ? 206 : 200, headers });
}

const isPicture = (file) => {
  try {
    return Boolean(file) && fs.statSync(file).isFile() && fs.statSync(file).size > 0;
  } catch {
    return false;
  }
};

function wallpaperFile() {
  if (isPicture(process.env.GLOWDECK_WALLPAPER)) return process.env.GLOWDECK_WALLPAPER;
  if (process.platform !== "win32") return undefined;
  const current = path.join(process.env.APPDATA ?? "", "Microsoft", "Windows", "Themes", "TranscodedWallpaper");
  if (isPicture(current)) return current;
  try {
    const out = execFileSync("reg", ["query", "HKCU\\Control Panel\\Desktop", "/v", "WallPaper"], {
      encoding: "utf8",
      windowsHide: true,
    });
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
  const bytes = fs.readFileSync(file);
  const type =
    bytes[0] === 0xff && bytes[1] === 0xd8
      ? "image/jpeg"
      : bytes[0] === 0x89 && bytes[1] === 0x50
        ? "image/png"
        : bytes[0] === 0x42 && bytes[1] === 0x4d
          ? "image/bmp"
          : "image/jpeg";
  headers["content-type"] = type;
  return new Response(method === "HEAD" ? null : bytes, { status: 200, headers });
}

const keyListeners = new Set();
let keyHook;

function startKeyHook() {
  if (keyHook !== undefined) return Boolean(keyHook);
  try {
    const { uIOhook } = require("uiohook-napi");
    const held = new Set();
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
    keyHook = uIOhook;
  } catch (error) {
    console.error("Global key listener unavailable:", error);
    keyHook = null;
  }
  return Boolean(keyHook);
}

function keysResponse(req) {
  const headers = { "x-glowdeck": "1", "cache-control": "no-store" };
  const cookies = String(req.headers.cookie ?? "").split(/;\s*/);
  if (!cookies.includes(`${KEYS_COOKIE}=${KEYS_TOKEN}`)) return new Response(null, { status: 403, headers });
  if (req.method !== "GET") return new Response(null, { status: 405, headers });
  if (!startKeyHook()) return new Response(null, { status: 404, headers });
  const encoder = new TextEncoder();
  let send;
  const body = new ReadableStream({
    start(controller) {
      send = (code) => controller.enqueue(encoder.encode(`data: ${code}\n\n`));
      keyListeners.add(send);
      controller.enqueue(encoder.encode(": listening\n\n"));
    },
    cancel() {
      keyListeners.delete(send);
    },
  });
  return new Response(body, { status: 200, headers: { ...headers, "content-type": "text/event-stream" } });
}

let appServer;
async function respond(req) {
  const url = new URL(req.url, ORIGIN);
  if (url.pathname === WALLPAPER_PATH) return wallpaperResponse(req.method);
  if (url.pathname === KEYS_PATH) return keysResponse(req);

  const file = path.join(CLIENT, decodeURIComponent(url.pathname));
  if (file.startsWith(CLIENT + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    return fileResponse(file, req.headers.range);
  }
  if (!SERVER) return fileResponse(path.join(CLIENT, "index.html"));

  appServer ??= (await import(pathToFileURL(SERVER).href)).default;
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) headers.set(name, String(value));
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(url, { method: req.method, headers, body });
  const response = await appServer.fetch(request, {}, { waitUntil() {}, passThroughOnException() {} });
  const responseHeaders = new Headers(response.headers);
  for (const name of ["content-encoding", "content-length", "transfer-encoding"]) responseHeaders.delete(name);
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}

const server = http.createServer(async (req, res) => {
  const site = req.headers["sec-fetch-site"];
  const navigation =
    req.method === "GET" && req.headers["sec-fetch-mode"] === "navigate" && req.headers["sec-fetch-dest"] === "document";
  if (req.headers.host !== HOST || (site && site !== "same-origin" && site !== "none" && !navigation)) {
    return res.writeHead(403).end();
  }
  try {
    const response = await respond(req);
    const headers = Object.fromEntries(response.headers);
    const cookies = response.headers.getSetCookie();
    if (cookies.length) headers["set-cookie"] = cookies;
    res.writeHead(response.status, headers);
    if (response.body) pipeline(Readable.fromWeb(response.body), res, () => {});
    else res.end();
  } catch (error) {
    console.error(error);
    res.writeHead(500).end(String(error));
  }
});

const isFizz = (d) => d?.vendorId === 0x258a && d?.productId === 0x0049;
const isOwn = (url) => typeof url === "string" && url.startsWith(`${ORIGIN}/`);

function allowDevices() {
  const ses = session.defaultSession;
  const allowed = new Set(["hid", "media", "display-capture"]);
  ses.setPermissionCheckHandler(
    (_contents, permission, origin) => allowed.has(permission) && isOwn(`${origin}/`.replace(/\/+$/, "/")),
  );
  ses.setPermissionRequestHandler((contents, permission, done) => done(allowed.has(permission) && isOwn(contents.getURL())));
  ses.setDevicePermissionHandler(
    (details) => details.deviceType === "hid" && isFizz(details.device) && isOwn(`${details.origin}/`.replace(/\/+$/, "/")),
  );

  const hasLiveReport = (node) =>
    Boolean(node) &&
    typeof node === "object" &&
    ((Array.isArray(node.featureReports) && node.featureReports.some((r) => r?.reportId === 8)) ||
      Object.values(node).some((v) => (Array.isArray(v) ? v.some(hasLiveReport) : hasLiveReport(v))));

  ses.on("select-hid-device", (event, details, callback) => {
    event.preventDefault();
    const list = (details.deviceList ?? []).filter(isFizz);
    const pick = list.find((d) => hasLiveReport(d.collections)) ?? list[0];
    callback(pick?.deviceId ?? "");
  });

  ses.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer
      .getSources({ types: ["screen"] })
      .then((sources) => {
        if (!sources.length) return callback({});
        for (const win of BrowserWindow.getAllWindows()) win.setContentProtection(true);
        const streams = { video: sources[0] };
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
      label: "Reload Lighting Studio",
      click: () => {
        showMainWindow();
        mainWindow?.reload();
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
      contextIsolation: true,
      nodeIntegration: false,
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

  mainWindow.loadURL(`${ORIGIN}/`);
}

app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    const own = `${URL.parse(contents.getURL())?.origin}/`;
    if (url === "about:blank" || url.startsWith(own) || url.startsWith(`blob:${own}`)) return { action: "allow" };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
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
    keyHook?.stop();
  } catch {
    // Ignore cleanup errors on exit.
  }
  if (tray && !tray.isDestroyed()) tray.destroy();
  server.close();
});

app.whenReady().then(() => {
  allowDevices();
  server.once("error", (error) => {
    dialog.showErrorBox(app.getName(), `Could not start: port ${PORT} is in use (${error.code}).`);
    isQuitting = true;
    app.quit();
  });
  server.listen(PORT, "127.0.0.1", async () => {
    await session.defaultSession.cookies
      .set({ url: ORIGIN, name: KEYS_COOKIE, value: KEYS_TOKEN, httpOnly: true, sameSite: "strict" })
      .catch(() => {});
    createTray();
    createWindow();
  });
});
