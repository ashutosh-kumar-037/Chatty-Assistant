process.on("uncaughtException", (err) => {
  console.error("Main process error (suppressed):", err.message);
  // ❌ Electron ka scary popup yahin mar jaayega
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection (suppressed):", reason);
});


const { app, BrowserWindow, shell, ipcMain } = require("electron");
const path = require("path");
const { spawn } = require("child_process");


require("dotenv").config({
  path: require("path").join(__dirname, "..", "server", ".env")
});

console.log("Electron GROK:", !!process.env.GROK_API_KEY);
console.log("Electron PICOVOICE:", !!process.env.PICOVOICE_ACCESS_KEY);

const { startWakeWord } = require("./wakeword");


let serverProcess = null;

function startServer() {
  const serverPath = path.join(__dirname, "..", "server", "index.js");

  serverProcess = spawn("node", [serverPath], {
    stdio: "inherit",
  });

  serverProcess.on("close", (code) => {
    console.log("Server stopped with code:", code);
  });
}

let mainWindow = null;

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      devTools: false
    }
  });

  mainWindow = win;

  // Load your UI from client folder
  win.loadFile(path.join(__dirname, "client/index.html"));

  // Disable developer tools and refresh shortcuts
  win.webContents.on("before-input-event", (event, input) => {
    // Block F5 refresh
    if (input.keyCode === 116) { // F5
      event.preventDefault();
    }
    // Block Ctrl+R or Cmd+R refresh
    if ((input.control || input.meta) && input.key === "r") {
      event.preventDefault();
    }
    // Block Ctrl+Shift+R or Cmd+Shift+R hard refresh
    if ((input.control || input.meta) && input.shift && input.key === "r") {
      event.preventDefault();
    }
    // Block F12 dev tools
    if (input.keyCode === 123) {
      event.preventDefault();
    }
  });

  // 🔥 Disabled auto-start to keep mic OFF by default
  // startWakeWord(win);
}

app.whenReady().then(() => {
  startServer();   // 🔥 AUTO START SERVER
  createWindow();
});

app.on("before-quit", () => {
  if (serverProcess) {
    serverProcess.kill();
  }
});

// 🔥 NEW: Handle opening URLs in system browser
ipcMain.on("open-external", (event, url) => {
  if (url) {
    shell.openExternal(url);
  }
});

