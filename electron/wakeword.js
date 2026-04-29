const { Porcupine } = require("@picovoice/porcupine-node");
const record = require("node-record-lpcm16");
const { ipcMain } = require("electron");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

let micInstance = null;
let porcupine = null;
let currentWindow = null;

function isSoxAvailable() {
  try {
    execSync("sox --version", { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function startWakeWord(win) {
  console.log("🎤 startWakeWord called...");
  if (!isSoxAvailable()) {
    console.warn("⚠️ sox not found. Wake-word disabled.");
    return;
  }

  currentWindow = win;

  // stop old mic if running
  if (micInstance) {
    console.log("🛑 Stopping existing micInstance before restart...");
    try { micInstance.stop(); } catch { }
    micInstance = null;
  }

  // keyword path
  const keywordPath =
    process.platform === "darwin"
      ? path.join(__dirname, "hey-chatty_mac.ppn")
      : process.platform === "win32"
        ? path.join(__dirname, "hey-chatty_windows.ppn")
        : path.join(__dirname, "hey-chatty_linux.ppn");

  if (!fs.existsSync(keywordPath)) {
    console.error("❌ Wake-word file missing:", keywordPath);
    return;
  }

  if (!process.env.PICOVOICE_ACCESS_KEY) {
    console.error("❌ PICOVOICE_ACCESS_KEY missing");
    return;
  }

  if (!porcupine) {
    try {
      porcupine = new Porcupine(
        process.env.PICOVOICE_ACCESS_KEY,
        [keywordPath],
        [0.75]
      );
      console.log("✅ Porcupine engine initialized");
    } catch (err) {
      console.error("❌ Failed to initialize Porcupine:", err.message);
      return;
    }
  }

  const FRAME_LENGTH = porcupine.frameLength;
  const BYTES = FRAME_LENGTH * 2;
  let audioBuffer = Buffer.alloc(0);

  micInstance = record.record({
    sampleRate: 16000,
    channels: 1,
    audioType: "wav",
    silence: "0.0",
  });

  const micStream = micInstance.stream();

  console.log("🎧 Wake-word engine active. Say: Hey Chatty");

  let chunksHeard = 0;
  micStream.on("data", (data) => {
    chunksHeard++;
    if (chunksHeard % 100 === 0) console.log("🎙️ Wake-word listening... (audio data receiving)");

    audioBuffer = Buffer.concat([audioBuffer, data]);

    while (audioBuffer.length >= BYTES) {
      const frame = audioBuffer.slice(0, BYTES);
      audioBuffer = audioBuffer.slice(BYTES);

      const pcm = new Int16Array(
        frame.buffer,
        frame.byteOffset,
        FRAME_LENGTH
      );

      const keywordIndex = porcupine.process(pcm);

      if (keywordIndex >= 0) {
        console.log("🔥 Hey Chatty detected");

        try { micInstance.stop(); } catch { }
        micInstance = null;

        currentWindow?.webContents.send("wake-word");
        return;
      }
    }
  });

  micStream.on("error", (err) => {
    console.error("🎤 Mic error:", err);
  });

  micInstance.start();
}

// renderer bolta hai: wapas wake-word suno
ipcMain.on("resume-wake-word", () => {
  if (currentWindow) startWakeWord(currentWindow);
});

// renderer bolta hai: mic band karo
ipcMain.on("stop-wake-word", () => {
  if (micInstance) {
    console.log("🛑 Wake-word mic STOPPED manually via IPC");
    try { micInstance.stop(); } catch { }
    micInstance = null;
  }
});

module.exports = { startWakeWord };
