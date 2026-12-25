const { contextBridge, ipcRenderer } = require("electron");

// Exposed to the web app as window.habitfireDesktop (see apps/web/src/lib/desktop.ts).
contextBridge.exposeInMainWorld("habitfireDesktop", {
  getSettings: () => ipcRenderer.invoke("hf:get-settings"),
  setSettings: (patch) => ipcRenderer.invoke("hf:set-settings", patch),
  testReminder: (text) => ipcRenderer.invoke("hf:test-reminder", text),
});
