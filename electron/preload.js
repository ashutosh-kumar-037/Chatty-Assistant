const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("chattyAPI", {
  onWakeWord: (callback) => ipcRenderer.on("wake-word", callback),
  resumeWakeWord: () => ipcRenderer.send("resume-wake-word"),
  stopWakeWord: () => ipcRenderer.send("stop-wake-word"),

  // 🔥 NEW: open link in system browser (Chrome)
  openExternal: (url) => ipcRenderer.send("open-external", url)
});
