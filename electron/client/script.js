// --------------- Global ---------------

let authToken = "";
let currentChatId = null;
let chatHistoryData = [];
let interactionMode = "text";

// ------- SPEECH RECOGNITION -------

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

let recognition = null;
let assistantActive = false;
let isSpeaking = false;


if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "en-US";
  recognition.interimResults = true; // 🔥 Set to TRUE to hear user while AI is speaking
  recognition.continuous = true;
}

// 🎧 IPC Wake-word Listener (Moved from renderer.js)
if (window.chattyAPI?.onWakeWord) {
  window.chattyAPI.onWakeWord(() => {
    console.log("🌊 Wake-word signal received from Main");
    startAssistant("Wake-word signal");
  });
}


if (recognition) {
  // 🎤 RESULT HANDLER (MERGED)
  recognition.onresult = (event) => {
    if (!assistantActive) return;

    const last = event.results.length - 1;
    const isFinal = event.results[last].isFinal;
    const text = event.results[last][0].transcript.toLowerCase().trim();

    // 🛑 STOP COMMAND (Standalone)
    if (text === "stop" || text === "stop listening" || text === "chatty stop" || text === "cancel" || text === "band karo" || text === "bye") {
      console.log("🛑 Voice-triggered full stop");
      stopAssistant("Voice command stop");
      return;
    }

    // 🛑 INTERRUPTION LOGIC (While speaking)
    if (isSpeaking && (text.includes("wait") || text.includes("chup") || text.length > 20)) {
      console.log("🤫 Interruption detected, stopping AI speech...");
      window.speechSynthesis.cancel();
      isSpeaking = false;
      updateOrbState("listening");
    }

    if (!isFinal) return; // Only process final results for chat

    // 🚀 QUICK LOCAL COMMANDS
    const cmd = handleOpenCommands(text);
    if (cmd) {
      appendMessage(text, "user");
      // handleOpenCommands ab window.open khud karega, hum bas reply dikhayenge
      appendMessage(cmd, "ai");
      speak(cmd, null, true); // shouldStopAfter = true
      return;
    }

    // 🤖 SEND TO AI
    const input = document.getElementById("chatbot-input");
    if (input) {
      input.value = text;
      handleUserMessage();
    }
  };


  // 🔁 AUTO-RESTART (ONLY PLACE)
  recognition.onend = () => {
    console.log("🎙️ Recognition ended. assistantActive =", assistantActive);

    // Restart ONLY if assistant is active AND we are NOT speaking
    if (assistantActive && !isSpeaking) {
      setTimeout(() => {
        if (assistantActive && !isSpeaking) {
          try {
            recognition.start();
            console.log("🔄 Recognition auto-restarted");
          } catch (e) {
            console.warn("Restart failed:", e.message);
          }
        }
      }, 600);
    }
  };


  // ⚠️ ERROR HANDLER (SAFE)
  recognition.onerror = (event) => {
    console.error("🎙️ Recognition error:", event.error);

    if (event.error === "not-allowed") {
      assistantActive = false;
      alert("Microphone permission denied.");
      return;
    }

    if (
      assistantActive &&
      !isSpeaking &&
      (event.error === "no-speech" ||
        event.error === "aborted" ||
        event.error === "audio-capture")
    ) {
      setTimeout(() => {
        if (assistantActive && !isSpeaking) {
          try {
            recognition.start();
          } catch { }
        }
      }, 800);
    }
  };

}

async function ensureMicPermission() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // 🔥 CRITICAL: Close tracks immediately after permission check
    // If tracks are left open, the system mic icon stays ON forever!
    stream.getTracks().forEach(track => track.stop());
    console.log("✅ Mic permission verified and stream closed");
    return true;
  } catch (err) {
    console.error("❌ Mic permission denied", err);
    alert("Microphone access is required for voice assistant.");
    return false;
  }
}


async function startAssistant(reason = "") {
  if (!recognition || assistantActive) return;

  const micOk = await ensureMicPermission();
  if (!micOk) return;

  // 🔥 Explicitly kill background mic if running
  window.chattyAPI?.stopWakeWord?.();

  assistantActive = true;
  interactionMode = "voice";

  document.getElementById("mic-btn")?.classList.add("active");
  showVoiceOverlay();

  // 1. First, make sure recognition is definitely stopped
  try { recognition.stop(); } catch (e) { }

  // 2. Say the greeting
  speak("Haan, bolo. Main sun rahi hoon.", () => {
    // 3. ONLY after greeting finishes, start listening
    if (!assistantActive) return;

    setTimeout(() => {
      try {
        if (assistantActive && !isSpeaking) {
          recognition.start();
          console.log("🎙 Assistant Listening now...");
          updateOrbState("listening");
        }
      } catch (e) {
        console.error("Recognition start failed after greeting:", e);
      }
    }, 400);
  }, false);
}





function stopAssistant(reason = "") {
  console.log("🛑 Requesting Assistant STOP:", reason);
  if (!assistantActive) {
    console.log("⚠️ Assistant already inactive.");
    return;
  }

  assistantActive = false;
  interactionMode = "text";

  try {
    recognition.abort(); // 🔥 Force stop the browser mic IMMEDIATELY
    console.log("🎙️ Browser Recognition ABORTED");
  } catch (e) {
    console.warn("Error aborting recognition:", e.message);
  }

  document.getElementById("mic-btn")?.classList.remove("active");
  hideVoiceOverlay();

  // 🛑 Stop any ongoing speech immediately
  window.speechSynthesis.cancel();
  isSpeaking = false;

  // 🔥 Kill EVERYTHING mic-related
  window.chattyAPI?.stopWakeWord?.();

  // 🧹 Extra safety: ensure synth is canceled
  window.speechSynthesis.cancel();

  // 🚪 CLEANUP: Recognition stays dead until manually triggered again
  console.log("🛑 Assistant STOPPED and Mic Released:", reason);
}






function startVoiceInput() {
  if (!recognition) {
    alert("Your browser does not support Voice Input.");
    return;
  }

  // 🔥 Same behavior as voice assistant start
  if (assistantActive) return;

  assistantActive = true;
  interactionMode = "voice";

  document.getElementById("mic-btn")?.classList.add("active");
  showVoiceOverlay();

  // 🔥 KILL background mic before starting manual recognition
  window.chattyAPI?.stopWakeWord?.();

  speak("Haan, bolo. Main sun rahi hoon.");

  // 🔥 Reset once
  try {
    recognition.stop();
  } catch { }

  // 🔥 Give mic time to stabilize
  setTimeout(() => {
    try {
      if (assistantActive) {
        recognition.start();
        console.log("🎙 Voice input started (manual)");
        updateOrbState("listening");
      }
    } catch (e) {
      console.error("Voice input start failed:", e);
      // Restart if it says already started
      if (e.message.includes("already started")) {
        try { recognition.abort(); recognition.start(); } catch { }
      }
    }
  }, 500);
}


// -------- FEMALE / INDIAN VOICE SETUP --------
let selectedFemaleVoice = null;

function loadBestFemaleVoice() {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return;

  // 🔥 Strict Female-Only Hierarchy (Macho voices strictly BANNED 🚫)
  selectedFemaleVoice =
    // 1. Google Indian English Female (Premium)
    voices.find(v => v.lang === "en-IN" && v.name.includes("Google") && /female|woman/i.test(v.name)) ||

    // 2. Local Indian Female (Microsoft Kanya/Neerja, macOS voices)
    voices.find(v => v.lang === "en-IN" && /female|woman|kanya|neerja|vaishali|heera/i.test(v.name) && !/male|man/i.test(v.name)) ||

    // 3. Any English voice that is EXPLICITLY Female (Samantha, Zira, etc.)
    voices.find(v => /female|woman|samantha|zira|siri/i.test(v.name) && v.lang.startsWith("en")) ||

    // 4. Google Generic Female
    voices.find(v => v.name.includes("Google") && v.name.includes("Female")) ||

    // 5. Microsoft Female Fallback
    voices.find(v => v.name.includes("Female") || v.name.includes("Woman")) ||

    null;


  console.log("🎙️ SELECTED FEMALE VOICE:", selectedFemaleVoice?.name, selectedFemaleVoice?.lang);
}

// Hook to voice loading event
if (window.speechSynthesis.onvoiceschanged !== undefined) {
  window.speechSynthesis.onvoiceschanged = loadBestFemaleVoice;
}
loadBestFemaleVoice(); // Try immediate load


function speak(textToSpeak, onEndCallback, shouldStopAfter = false) {
  if (!textToSpeak) return;

  window.speechSynthesis.cancel();
  isSpeaking = true;

  const utterance = new SpeechSynthesisUtterance(textToSpeak);

  if (selectedFemaleVoice) {
    utterance.voice = selectedFemaleVoice;
    utterance.lang = selectedFemaleVoice.lang;
  } else {
    utterance.lang = "en-IN";
  }

  utterance.rate = 1.0;
  utterance.pitch = 1.3; // ⬆️ Higher pitch for a clearer feminine tone
  utterance.volume = 1;


  utterance.onstart = () => {
    updateOrbState("speaking");
  };

  utterance.onend = () => {
    console.log("🔊 Speech finished");
    isSpeaking = false;
    if (onEndCallback) onEndCallback();
  };

  utterance.onerror = (e) => {
    console.error("Speech Error:", e);
    isSpeaking = false;
  };

  window.speechSynthesis.speak(utterance);
}





window.addEventListener("keydown", (e) => {
  // Block F5 refresh
  if (e.key === "F5") {
    e.preventDefault();
    return false;
  }

  // Block Ctrl+R refresh
  if ((e.ctrlKey || e.metaKey) && e.key === "r") {
    e.preventDefault();
    return false;
  }

  if (e.key === "F8") {  // press F8 to activate wake mode
    recognition.start();
  }
});

// If running inside Electron with the native wake-word, start assistant
if (window.chattyAPI) {
  window.chattyAPI.onWakeWord(() => {
    startAssistant("Wake-word");
  });
}


// Redundant onresult removed



document.getElementById("mic-btn").addEventListener("click", () => {
  if (assistantActive) {
    stopAssistant("Mic button OFF");
  } else {
    startAssistant("Mic button ON");
  }
});




// -------------------- Utility: localStorage helpers --------------------
const LS_KEYS = {
  USERS: "users",         // stores array of registered users [{name,email,password}]
  USER_DATA: "userData",  // stores current session {name,email,loggedIn}
  CHAT_HISTORY: "chatHistory" // chat histories persisted
};

function getUsers() {
  try {
    const raw = localStorage.getItem(LS_KEYS.USERS);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error("Error reading users from localStorage", e);
    return [];
  }
}

function saveUsers(users) {
  localStorage.setItem(LS_KEYS.USERS, JSON.stringify(users));
}

function findUserByEmail(email) {
  if (!email) return null;
  const users = getUsers();
  return users.find((u) => u.email.toLowerCase() === email.toLowerCase()) || null;
}

function getCurrentUser() {
  try {
    const raw = localStorage.getItem(LS_KEYS.USER_DATA);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setCurrentUser(userData) {
  if (userData) {
    localStorage.setItem(LS_KEYS.USER_DATA, JSON.stringify(userData));
  } else {
    localStorage.removeItem(LS_KEYS.USER_DATA);
  }
}

// -------------------- CHAT HISTORY MANAGEMENT --------------------

// -------------------- Save chat to history (store full messages + owner) --------------------
function saveChatToHistory(title) {
  // Collect all shown messages (user + ai) — store full history of this chat
  const messages = Array.from(document.querySelectorAll(".chat-message")).map((el) => ({
    text: el.textContent,
    sender: el.classList.contains("chat-user") ? "user" : "ai",
  }));

  const chatId = Date.now().toString();
  const currentUser = getCurrentUser();
  const owner = currentUser ? currentUser.email : null;

  const chat = {
    id: chatId,
    title: title || "New Chat",
    // remove timestamp if you don't want it saved; if you still want it internally you can keep it,
    // but since you asked "time nhi chahiye" we won't save or show it.
    messages,
    owner,
  };

  chatHistoryData.push(chat);

  // 🔥 PERSISTENCE RULE: Only save to localStorage if there is a logged-in owner
  if (owner) {
    localStorage.setItem(LS_KEYS.CHAT_HISTORY, JSON.stringify(chatHistoryData));
  } else {
    console.log("ℹ️ Guest Chat: Not persisting to localStorage.");
  }

  currentChatId = chatId;
  updateChatHistoryUI();
}

// -------------------- Load chat history from localStorage (keeps all but UI will filter) --------------------
function loadChatHistory() {
  const saved = localStorage.getItem(LS_KEYS.CHAT_HISTORY);
  if (saved) {
    try {
      chatHistoryData = JSON.parse(saved);
    } catch {
      chatHistoryData = [];
    }
  } else {
    chatHistoryData = [];
  }
  updateChatHistoryUI(); // will filter by current user
}

// -------------------- Update chat history UI: show only current user's chats and no time --------------------
// -------------------- Update chat history UI: show only current user's chats with 3-dots menu --------------------
function updateChatHistoryUI() {
  const historyContainer = document.getElementById("chat-history");
  if (!historyContainer) return;

  const currentUser = getCurrentUser();
  if (!currentUser) {
    historyContainer.innerHTML = '<p class="empty-history">Login karke apni chat history dekhein.</p>';
    return;
  }

  // 🔥 Sort: Newer chats (higher ID/timestamp) should be at the top
  const userChats = chatHistoryData
    .filter((c) => c.owner && c.owner.toLowerCase() === currentUser.email.toLowerCase())
    .reverse();

  if (userChats.length === 0) {
    historyContainer.innerHTML = '<p class="empty-history">No chats yet for this account</p>';
    return;
  }

  // Build HTML: include a menu button (three dots) per chat item
  historyContainer.innerHTML = userChats
    .map(
      (chat) => `
    <div class="chat-item ${chat.id === currentChatId ? "active" : ""}" data-chat-id="${chat.id}">
      <div class="chat-item-left" onclick="loadChat('${chat.id}')">
        ${escapeHtml(chat.title)}
      </div>
      <div class="chat-item-right">
        <button class="chat-menu-btn" data-chat-id="${chat.id}" aria-label="Chat menu">⋯</button>
      </div>
    </div>
  `
    )
    .join("");

  // Attach event listeners for menu buttons
  document.querySelectorAll(".chat-menu-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const chatId = btn.getAttribute("data-chat-id");
      toggleChatMenu(chatId, btn);
    });
  });

  // close any open menus if user clicks outside
  document.addEventListener("click", closeAllChatMenus);
}

// -------------------- Menu / Modal helpers --------------------
function toggleChatMenu(chatId, anchorBtn) {
  // close existing menus
  closeAllChatMenus();

  // create menu element
  const menu = document.createElement("div");
  menu.classList.add("chat-menu-popup");
  menu.setAttribute("data-for-chat", chatId);
  menu.innerHTML = `
    <button class="chat-menu-action rename" data-chat-id="${chatId}">Rename</button>
    <button class="chat-menu-action delete" data-chat-id="${chatId}">Delete</button>
  `;

  // position menu near the anchor button (simple absolute placement)
  const rect = anchorBtn.getBoundingClientRect();
  menu.style.position = "absolute";
  // place it a little below and to the left of the button
  menu.style.top = `${rect.bottom + window.scrollY + 6}px`;
  menu.style.left = `${rect.left + window.scrollX - 80}px`; // adjust left offset as needed
  menu.style.zIndex = 9999;

  document.body.appendChild(menu);

  // event listeners for rename / delete
  menu.querySelectorAll(".chat-menu-action").forEach((el) => {
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const action = el.classList.contains("rename") ? "rename" : "delete";
      const id = el.getAttribute("data-chat-id");
      closeAllChatMenus();
      if (action === "rename") openRenameModal(id);
      else openDeleteConfirmModal(id);
    });
  });

  // stop clicks inside menu from bubbling and closing it
  menu.addEventListener("click", (ev) => ev.stopPropagation());
}

function closeAllChatMenus() {
  document.querySelectorAll(".chat-menu-popup").forEach((m) => m.remove());
}

// -------------------- Rename Modal --------------------
function openRenameModal(chatId) {
  const chat = chatHistoryData.find((c) => c.id === chatId);
  if (!chat) return;

  // ensure current user owns the chat
  const currentUser = getCurrentUser();
  if (!currentUser || chat.owner.toLowerCase() !== currentUser.email.toLowerCase()) {
    alert("You cannot rename this chat.");
    return;
  }

  // create modal container if not present
  let modal = document.getElementById("rename-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "rename-modal";
    modal.className = "modal-overlay";
    modal.innerHTML = `
      <div class="modal-card">
        <h3>Rename chat</h3>
        <input id="rename-input" type="text" placeholder="New chat title" />
        <div class="modal-actions">
          <button id="rename-cancel-btn">Cancel</button>
          <button id="rename-save-btn">Save</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // wire buttons
    document.getElementById("rename-cancel-btn").addEventListener("click", closeRenameModal);
    document.getElementById("rename-save-btn").addEventListener("click", () => {
      const newTitle = document.getElementById("rename-input").value.trim();
      if (!newTitle) {
        alert("Title cannot be empty");
        return;
      }
      performRename(chatId, newTitle);
      closeRenameModal();
    });

    // close when overlay clicked
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeRenameModal();
    });
  }

  // set current value and show modal
  document.getElementById("rename-input").value = chat.title;
  modal.style.display = "flex";
  document.getElementById("rename-input").focus();
}

function closeRenameModal() {
  const modal = document.getElementById("rename-modal");
  if (modal) modal.style.display = "none";
}

function performRename(chatId, newTitle) {
  const chat = chatHistoryData.find((c) => c.id === chatId);
  if (!chat) return;

  // security check owner
  const currentUser = getCurrentUser();
  if (!currentUser || chat.owner.toLowerCase() !== currentUser.email.toLowerCase()) {
    alert("You cannot rename this chat.");
    return;
  }

  chat.title = newTitle;
  localStorage.setItem(LS_KEYS.CHAT_HISTORY, JSON.stringify(chatHistoryData));
  updateChatHistoryUI();

  // if currently open chat is the same, update the messages area title if you show it somewhere
  // (optional) you can show a toast or small success message
}

// -------------------- Delete Confirm Modal --------------------
function openDeleteConfirmModal(chatId) {
  const chat = chatHistoryData.find((c) => c.id === chatId);
  if (!chat) return;

  const currentUser = getCurrentUser();
  if (!currentUser || chat.owner.toLowerCase() !== currentUser.email.toLowerCase()) {
    alert("You cannot delete this chat.");
    return;
  }

  // create modal if missing
  let modal = document.getElementById("delete-confirm-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "delete-confirm-modal";
    modal.className = "modal-overlay";
    modal.innerHTML = `
      <div class="modal-card">
        <h3>Delete chat?</h3>
        <p>Are you sure you want to delete this chat? This action cannot be undone.</p>
        <div class="modal-actions">
          <button id="delete-confirm-btn">Confirm</button>
          <button id="delete-cancel-btn">Cancel</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById("delete-cancel-btn").addEventListener("click", closeDeleteConfirmModal);
    document.getElementById("delete-confirm-btn").addEventListener("click", () => {
      performDeleteModalConfirmed(modal.getAttribute("data-chat-id"));
      closeDeleteConfirmModal();
    });

    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeDeleteConfirmModal();
    });
  }

  modal.setAttribute("data-chat-id", chatId);
  modal.style.display = "flex";
}

function closeDeleteConfirmModal() {
  const modal = document.getElementById("delete-confirm-modal");
  if (modal) modal.style.display = "none";
}

function performDeleteModalConfirmed(chatId) {
  const chatIndex = chatHistoryData.findIndex((c) => c.id === chatId);
  if (chatIndex === -1) return;

  const chat = chatHistoryData[chatIndex];
  const currentUser = getCurrentUser();
  if (!currentUser || chat.owner.toLowerCase() !== currentUser.email.toLowerCase()) {
    alert("You cannot delete this chat.");
    return;
  }

  // remove from array and localStorage
  chatHistoryData.splice(chatIndex, 1);
  localStorage.setItem(LS_KEYS.CHAT_HISTORY, JSON.stringify(chatHistoryData));

  // if deleted chat was currently open, clear message area
  if (currentChatId === chatId) {
    currentChatId = null;
    const msgs = document.getElementById("chatbot-messages");
    if (msgs) msgs.innerHTML = "";
    appendMessage("Hello! I'm your AI chat assistant. How can I help you today?", "ai");
  }

  updateChatHistoryUI();
}

// -------------------- Load a chat: only load if it belongs to current user --------------------
function loadChat(chatId) {
  const chat = chatHistoryData.find((c) => c.id === chatId);
  if (!chat) return;

  const currentUser = getCurrentUser();
  // security: only allow loading if owner matches current user
  if (!currentUser || !chat.owner || chat.owner.toLowerCase() !== currentUser.email.toLowerCase()) {
    // Either not logged in or trying to access someone else's chat — block it
    alert("You cannot open this chat. Please log in with the account that created it.");
    return;
  }

  currentChatId = chatId;
  const container = document.getElementById("chatbot-messages");
  if (!container) return;
  container.innerHTML = "";

  // append full messages stored for that chat
  chat.messages.forEach((msg) => {
    appendMessage(msg.text, msg.sender);
  });

  updateChatHistoryUI();
}

function startNewChat() {
  currentChatId = null;
  const container = document.getElementById("chatbot-messages");
  if (container) container.innerHTML = "";
  appendMessage("Hello! I'm your AI chat assistant. How can I help you today?", "ai");
  updateChatHistoryUI();
}

// -------------------- UI Helpers --------------------
function appendMessage(content, sender) {
  const msgElem = document.createElement("div");
  msgElem.classList.add("chat-message", sender === "user" ? "chat-user" : "chat-ai");

  if (sender === "ai") {
    // Render markdown for AI messages using marked.js
    msgElem.innerHTML = marked.parse(content);
  } else {
    msgElem.textContent = content;
  }

  const msgs = document.getElementById("chatbot-messages");
  if (!msgs) return;
  msgs.appendChild(msgElem);
  msgs.scrollTop = msgs.scrollHeight;
}

function escapeHtml(text) {
  if (!text) return "";
  return text.replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

// -------------------- CHAT / AI CALL (demo) --------------------
async function aiReply(userText) {
  try {
    const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    // Replace the URL below with your actual Render deployment URL after deploying the backend
    const backendBaseUrl = isLocalhost ? "http://localhost:5001" : "https://your-render-backend-url.onrender.com"; 
    const serverUrl = `${backendBaseUrl}/chat`;
    const selectedModel = document.getElementById("model-select")?.value || "gemini-flash-latest";
    const payload = {
      message: userText,
      model: selectedModel,
      interactionMode: interactionMode // 🔥 Pass mode to server
    };

    const response = await fetch(serverUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + authToken,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      return { reply: "I couldn't reach the brain server." };
    }

    const data = await response.json();

    // Handle special actions (like opening URLs)
    if (data.action && data.action.action === "open_url") {
      if (window.chattyAPI?.openExternal) {
        window.chattyAPI.openExternal(data.action.url);
      } else {
        window.open(data.action.url, "_blank");
      }
    }

    return data;
  } catch (error) {
    console.error("AI Error:", error);
    return { reply: "Server is offline. Please make sure the backend is running." };
  }
}


async function handleUserMessage() {
  const isVoice = assistantActive;
  if (isVoice) {
    interactionMode = "voice";
  } else {
    interactionMode = "text";
    hideVoiceOverlay();
  }


  const input = document.getElementById("chatbot-input");
  if (!input) return;

  const userText = input.value.trim();
  if (!userText) return;

  // show user message
  if (interactionMode === "text") {
    appendMessage(userText, "user");
  }

  input.value = "";

  // show loading bubble
  appendMessage("...", "ai");

  // ---------- CHECK FOR COMMAND ----------
  // -------- COMMAND CHECK --------
  const commandResult = handleOpenCommands(userText);

  if (commandResult) {

    // remove "..." loader
    const msgs = document.getElementById("chatbot-messages");
    const last = msgs.lastChild;
    if (last && last.textContent === "...") last.remove();

    // show AI command response
    appendMessage(commandResult, "ai");
    speak(commandResult); // AI speak



    // ---------- SAVE CHAT (FOR COMMANDS ALSO) ----------
    if (!currentChatId) {
      // new chat
      const title = userText.substring(0, 30) + (userText.length > 30 ? "..." : "");
      saveChatToHistory(title);

      const chat = chatHistoryData.find(c => c.id === currentChatId);
      chat.messages.push(
        { text: userText, sender: "user" },
        { text: commandResult, sender: "ai" }
      );

    } else {
      // existing chat
      const chat = chatHistoryData.find(c => c.id === currentChatId);
      if (chat) {
        chat.messages.push(
          { text: userText, sender: "user" },
          { text: commandResult, sender: "ai" }
        );
      }
    }

    // save back
    localStorage.setItem(LS_KEYS.CHAT_HISTORY, JSON.stringify(chatHistoryData));
    updateChatHistoryUI();

    return; // stop AI API call
  }


  // ---------- AI REPLY ----------
  if (interactionMode === "voice") {
    updateOrbState("thinking");
  }

  let aiResponse = null;
  try {
    aiResponse = await aiReply(userText);
  } catch (err) {
    console.error("Critical AI Reply Error:", err);
    aiResponse = { reply: "I couldn't reach the server. Make sure the backend is running." };
  }


  const aiText = aiResponse.reply || "Sorry, I couldn't understand.";

  // remove "..." loader
  const msgs = document.getElementById("chatbot-messages");
  const last = msgs.lastChild;
  if (last && last.textContent === "...") last.remove();

  appendMessage(aiText, "ai");

  if (interactionMode === "voice") {
    speak(aiText, () => {
      // 🔥 Continuous Listening: Start listening again after AI finishes speaking
      if (assistantActive) {
        try {
          recognition.start();
          console.log("🔄 Continuous Listening resumed...");
          updateOrbState("listening");
        } catch (e) { console.warn("Auto-restart failed:", e.message); }
      }
    });
  } else {
    updateOrbState("hidden");
  }




  // ---------- SAVE CHAT ----------
  if (!currentChatId) {
    const firstUserMsg = userText.substring(0, 30) + (userText.length > 30 ? "..." : "");
    saveChatToHistory(firstUserMsg);
  } else {
    // update the existing chat object in memory + localStorage (append message) 
    const chat = chatHistoryData.find((c) => c.id === currentChatId);
    if (chat) {
      chat.messages.push({ text: userText, sender: "user" }, { text: aiText, sender: "ai" });

      // 🔥 PERSISTENCE RULE: Only update localStorage if there is a logged-in owner
      const currentUser = getCurrentUser();
      if (currentUser && chat.owner && chat.owner.toLowerCase() === currentUser.email.toLowerCase()) {
        localStorage.setItem(LS_KEYS.CHAT_HISTORY, JSON.stringify(chatHistoryData));
      }

      updateChatHistoryUI();
    }
  }
}


// -------------------- SIDEBAR / INIT --------------------
function toggleSidebar() {
  const sb = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebar-overlay");
  if (sb) sb.classList.toggle("active");
  if (overlay) overlay.classList.toggle("active");
}

function closeSidebar() {
  const sb = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebar-overlay");
  if (sb) sb.classList.remove("active");
  if (overlay) overlay.classList.remove("active");
}

function initChat() {
  const chatbotSendBtn = document.getElementById("chatbot-send-btn");
  const chatbotInput = document.getElementById("chatbot-input");

  if (chatbotSendBtn) chatbotSendBtn.onclick = handleUserMessage;
  if (chatbotInput)
    chatbotInput.onkeypress = (e) => {
      if (e.key === "Enter") handleUserMessage();
    };

  // If messages area empty, show greeting
  const msgs = document.getElementById("chatbot-messages");
  if (msgs && msgs.children.length === 0) {
    appendMessage("Hello! I'm your AI chat assistant. How can I help you today?", "ai");
  }
}

// -------------------- AUTH MODAL MANAGEMENT --------------------
function setupAuthModal() {
  // Ensure DOM is ready
  setTimeout(() => {
    const accountSection = document.getElementById("account-section-btn");
    const modal = document.getElementById("auth-modal");
    const overlay = document.getElementById("auth-modal-overlay");
    const closeBtn = document.getElementById("auth-modal-close");

    const loginForm = document.getElementById("login-form");
    const signupForm = document.getElementById("signup-form");
    const logoutView = document.getElementById("logout-view");

    const toggleSignupLink = document.getElementById("toggle-signup-link");
    const toggleLoginLink = document.getElementById("toggle-login-link");

    const loginBtn = document.getElementById("login-btn");
    const signupBtn = document.getElementById("signup-btn");
    const logoutBtn = document.getElementById("logout-btn");

    if (!accountSection || !modal) {
      console.error("Auth modal elements not found - check HTML IDs.");
      return;
    }

    // Load auth state from localStorage
    loadAuthState();

    // Open modal on account section click
    accountSection.addEventListener("click", (e) => {
      e.stopPropagation();
      modal.classList.add("active");
      if (overlay) overlay.classList.add("active");
    });

    // Close modal
    function closeModal() {
      modal.classList.remove("active");
      if (overlay) overlay.classList.remove("active");
    }

    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    if (overlay) overlay.addEventListener("click", closeModal);

    // Toggle forms safely (check existence first)
    if (toggleSignupLink) toggleSignupLink.addEventListener("click", (e) => { e.preventDefault(); if (loginForm) loginForm.classList.remove("active"); if (signupForm) signupForm.classList.add("active"); });
    if (toggleLoginLink) toggleLoginLink.addEventListener("click", (e) => { e.preventDefault(); if (signupForm) signupForm.classList.remove("active"); if (loginForm) loginForm.classList.add("active"); });

    // -------- Login handler --------
    if (loginBtn) {
      loginBtn.addEventListener("click", () => {
        const email = (document.getElementById("login-email") || {}).value || "";
        const password = (document.getElementById("login-password") || {}).value || "";

        if (!email.trim() || !password.trim()) {
          alert("Please fill in all fields");
          return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          alert("Please enter a valid email");
          return;
        }

        const user = findUserByEmail(email);
        if (!user) {
          alert("No account found with this email. Please sign up first.");
          return;
        }

        if (user.password !== password) {
          alert("Incorrect password. Please try again.");
          return;
        }

        // successful login
        const userData = { name: user.name || email.split("@")[0], email: user.email, loggedIn: true };
        setCurrentUser(userData);
        updateAuthState(userData);
        closeModal();
        alert("Login successful! Welcome back 👋");
      });
    }

    // -------- Signup handler --------
    if (signupBtn) {
      signupBtn.addEventListener("click", () => {
        const name = (document.getElementById("signup-name") || {}).value || "";
        const email = (document.getElementById("signup-email") || {}).value || "";
        const password = (document.getElementById("signup-password") || {}).value || "";
        const confirmPassword = (document.getElementById("signup-confirm-password") || {}).value || "";

        if (!name.trim() || !email.trim() || !password.trim() || !confirmPassword.trim()) {
          alert("Please fill in all fields");
          return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          alert("Please enter a valid email");
          return;
        }

        if (password.length < 6) {
          alert("Password must be at least 6 characters");
          return;
        }

        if (password !== confirmPassword) {
          alert("Passwords do not match");
          return;
        }

        if (findUserByEmail(email)) {
          alert("An account with this email already exists. Please login.");
          return;
        }

        // create and save new user (demo uses plaintext password)
        const users = getUsers();
        users.push({ name: name.trim(), email: email.trim().toLowerCase(), password });
        saveUsers(users);

        // log in immediately after signup
        const userData = { name: name.trim(), email: email.trim().toLowerCase(), loggedIn: true };
        setCurrentUser(userData);
        updateAuthState(userData);
        closeModal();
        alert("Sign up successful! Welcome to AI Agent & Chatbot 🎉");
      });
    }

    // -------- Logout (session only) --------
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        setCurrentUser(null); // clear session only; keep users list
        updateAuthState(null);
        closeModal();
        alert("You have been logged out");
      });
    }
  }, 100);
}

function loadAuthState() {
  const userData = getCurrentUser();
  if (userData) {
    updateAuthState(userData);
  } else {
    updateAuthState(null);
  }
}

function updateAuthState(userData) {
  const loginForm = document.getElementById("login-form");
  const signupForm = document.getElementById("signup-form");
  const logoutView = document.getElementById("logout-view");

  const accountName = document.getElementById("account-name");
  const accountEmail = document.getElementById("account-email");

  if (userData && userData.loggedIn) {
    if (loginForm) loginForm.classList.remove("active");
    if (signupForm) signupForm.classList.remove("active");
    if (logoutView) logoutView.classList.add("active");

    const displayName = userData.name || (userData.email || "").split("@")[0];
    if (accountName) accountName.textContent = displayName;
    if (accountEmail) accountEmail.textContent = userData.email || "";

    const loggedInName = document.getElementById("logged-in-name");
    const loggedInEmail = document.getElementById("logged-in-email");
    if (loggedInName) loggedInName.textContent = displayName;
    if (loggedInEmail) loggedInEmail.textContent = userData.email || "";
  } else {
    if (loginForm) loginForm.classList.add("active");
    if (signupForm) signupForm.classList.remove("active");
    if (logoutView) logoutView.classList.remove("active");

    if (accountName) accountName.textContent = "User Account";
    if (accountEmail) accountEmail.textContent = "user@example.com";

    // clear inputs
    const inputs = ["login-email", "login-password", "signup-name", "signup-email", "signup-password", "signup-confirm-password"];
    inputs.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
  }

  // 🔥 IMPORTANT: Always reload history when login/logout happens
  loadChatHistory();
}

// -------------------- INITIALIZE ON LOAD --------------------
document.addEventListener("DOMContentLoaded", () => {
  loadChatHistory();
  initChat();

  // Sidebar events
  const newChatBtn = document.getElementById("new-chat-btn");
  if (newChatBtn) newChatBtn.onclick = startNewChat;

  const menuToggle = document.getElementById("menu-toggle");
  if (menuToggle) menuToggle.onclick = toggleSidebar;

  // Close sidebar when clicking overlay
  const sidebarOverlay = document.getElementById("sidebar-overlay");
  if (sidebarOverlay) sidebarOverlay.onclick = closeSidebar;

  // Close sidebar when clicking on a chat item
  document.addEventListener("click", (e) => {
    if (e.target.closest(".chat-item-left")) {
      closeSidebar();
    }
  });

  const settingsBtn = document.getElementById("settings-btn");
  if (settingsBtn) settingsBtn.onclick = () => alert("Settings coming soon! 🎨");

  const helpBtn = document.getElementById("help-btn");
  if (helpBtn) helpBtn.onclick = () => alert("Help & Documentation 📚\n\n• Type your message and press Enter\n• Click on previous chats to reload\n• New Chat button starts fresh conversations");

  // Auth Modal Events
  setupAuthModal();

  // Voice Overlay Close
  const closeVoiceBtn = document.getElementById("close-voice-btn");
  if (closeVoiceBtn) {
    closeVoiceBtn.onclick = () => {
      stopAssistant("Manual Close");
    };
  }
});


// ================== COMMAND DETECTOR ==================
function handleOpenCommands(userText) {
  let text = userText.toLowerCase().trim();
  if (text.endsWith(".")) text = text.slice(0, -1).trim(); // 🔥 Strip trailing period for spoken commands

  const sites = {
    "youtube": "https://www.youtube.com",
    "yt": "https://www.youtube.com",
    "instagram": "https://www.instagram.com",
    "insta": "https://www.instagram.com",
    "facebook": "https://www.facebook.com",
    "fb": "https://www.facebook.com",
    "twitter": "https://twitter.com",
    "x": "https://twitter.com",
    "whatsapp": "https://web.whatsapp.com",
    "amazon": "https://www.amazon.in",
    "flipkart": "https://www.flipkart.com",
    "linkedin": "https://www.linkedin.com",
    "github": "https://github.com",
    "git": "https://github.com",
    "chatgpt": "https://chat.openai.com"
  };

  // detect command
  if (text.startsWith("open ")) {
    const keyword = text.replace("open ", "").trim();

    if (sites[keyword]) {
      console.log("🚀 Manually opening:", sites[keyword]);
      if (window.chattyAPI?.openExternal) {
        window.chattyAPI.openExternal(sites[keyword]);
      } else {
        window.open(sites[keyword], "_blank");
      }
      return `Opening ${keyword} for you.`;   // message chatbot me dikhane ke liye
    } else {
      return "Sorry, I don't recognize that app or website yet.";
    }
  }

  return null; // not a command, normal chat continue
}

function showVoiceOverlay() {
  document.getElementById("voice-overlay")?.classList.remove("hidden");
}

function hideVoiceOverlay() {
  document.getElementById("voice-overlay")?.classList.add("hidden");
  updateOrbState("hidden");
}

function updateOrbState(state) {
  const orb = document.querySelector(".voice-orb");
  const text = document.querySelector(".voice-text");
  if (!orb || !text) return;

  // Remove all states
  orb.classList.remove("listening", "thinking", "speaking");

  if (state === "listening") {
    orb.classList.add("listening");
    text.textContent = "Listening...";
  } else if (state === "thinking") {
    orb.classList.add("thinking");
    text.textContent = "Thinking...";
  } else if (state === "speaking") {
    orb.classList.add("speaking");
    text.textContent = "Speaking...";
  } else if (state === "hidden") {
    text.textContent = "";
  }
}


