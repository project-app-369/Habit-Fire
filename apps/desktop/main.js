// Habit Fire desktop shell. Serves the static export through a private app:// scheme (so localStorage,
// where the app keeps its data, has one stable origin), and adds tray, launch at startup and a daily reminder.
const { app, BrowserWindow, Menu, Notification, Tray, ipcMain, nativeImage, net, protocol, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const APP_DIR = path.join(__dirname, "app");
const ICON = path.join(__dirname, "build", "icon.png");
const DEFAULTS = {
  launchAtStartup: false,
  startMinimized: true, // when started by Windows, stay in the tray
  closeToTray: true,
  reminderEnabled: false,
  reminderTime: "20:00",
  reminderTitle: "Habit Fire",
  reminderBody: "Đừng quên các thói quen và việc cần làm hôm nay.",
  lastReminderDay: "",
};

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
let tray = null;
let quitting = false;
let settings = { ...DEFAULTS };
const settingsFile = () => path.join(app.getPath("userData"), "desktop-settings.json");

function loadSettings() {
  try {
    settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsFile(), "utf8")) };
  } catch {
    settings = { ...DEFAULTS };
  }
}
function saveSettings() {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
}
const publicSettings = () => ({ ...settings, available: true, platform: process.platform });

function applyLoginItem() {
  app.setLoginItemSettings({ openAtLogin: settings.launchAtStartup, args: settings.launchAtStartup ? ["--hidden"] : [] });
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".txt": "text/plain", ".data": "application/octet-stream" };

/** app://habitfire/<path> -> file in app/, with folder/index.html and the 404 page as fallbacks (static export, trailingSlash). */
function serve(request) {
  const url = new URL(request.url);
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  let file = path.normalize(path.join(APP_DIR, rel));
  if (!file.startsWith(APP_DIR)) return new Response("Forbidden", { status: 403 });
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) {
    const notFound = path.join(APP_DIR, "404.html");
    if (!fs.existsSync(notFound)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(notFound).toString()).then((r) => new Response(r.body, { status: 404, headers: { "content-type": "text/html" } }));
  }
  return net.fetch(pathToFileURL(file).toString()).then((r) => {
    const headers = new Headers(r.headers);
    headers.set("content-type", MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream");
    return new Response(r.body, { status: r.status, headers });
  });
}

function createWindow(show) {
  win = new BrowserWindow({
    width: 1100,
    height: 780,
    minWidth: 360,
    minHeight: 560,
    show,
    backgroundColor: "#0b0c0f",
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadURL("app://habitfire/");
  // Links to other sites open in the browser, not in the app window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.on("close", (e) => {
    if (!quitting && settings.closeToTray) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on("closed", () => (win = null));
}

function showWindow() {
  if (!win) createWindow(true);
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip("Habit Fire");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open Habit Fire", click: showWindow },
      { type: "separator" },
      { label: "Quit", click: () => { quitting = true; app.quit(); } },
    ]),
  );
  tray.on("click", showWindow);
}

const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function notify(title, body) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: ICON });
  n.on("click", showWindow);
  n.show();
}

/** Checked every 30 s while the app (or its tray icon) runs: fires once a day, up to 2 h late (e.g. PC was asleep). */
function checkReminder() {
  if (!settings.reminderEnabled) return;
  const now = new Date();
  const today = todayKey(now);
  if (settings.lastReminderDay === today) return;
  const [h, m] = settings.reminderTime.split(":").map(Number);
  const due = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
  const late = now.getTime() - due.getTime();
  if (late >= 0 && late <= 2 * 60 * 60 * 1000) {
    settings.lastReminderDay = today;
    saveSettings();
    notify(settings.reminderTitle, settings.reminderBody);
  }
}

ipcMain.handle("hf:get-settings", () => publicSettings());
ipcMain.handle("hf:set-settings", (_e, patch) => {
  const allowed = ["launchAtStartup", "startMinimized", "closeToTray", "reminderEnabled", "reminderTime", "reminderTitle", "reminderBody"];
  for (const k of allowed) if (patch && k in patch) settings[k] = patch[k];
  if (!/^\d{2}:\d{2}$/.test(settings.reminderTime)) settings.reminderTime = DEFAULTS.reminderTime;
  // Changing the time or turning it on again lets today's reminder fire if it is still ahead.
  if (patch && ("reminderTime" in patch || "reminderEnabled" in patch)) settings.lastReminderDay = "";
  saveSettings();
  applyLoginItem();
  checkReminder();
  return publicSettings();
});
ipcMain.handle("hf:test-reminder", (_e, text) => notify(text?.title || settings.reminderTitle, text?.body || settings.reminderBody));

app.on("second-instance", showWindow);
app.on("before-quit", () => (quitting = true));
app.on("window-all-closed", () => {
  if (quitting) app.quit();
});

app.whenReady().then(() => {
  app.setAppUserModelId("com.habitfire.desktop"); // needed for Windows toasts
  loadSettings();
  applyLoginItem();
  protocol.handle("app", serve);
  createTray();
  const hidden = process.argv.includes("--hidden") && settings.startMinimized;
  createWindow(!hidden);
  setInterval(checkReminder, 30 * 1000);
  checkReminder();
});
