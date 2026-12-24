const BACKEND_URL = "https://llumen-ai.onrender.com";
const SESSION_CHATS_KEY = "llumen_tab_chats_v1";
const THEME_STORAGE_KEY = "llumen_theme";

let sanitizeMarkdownFn = null;
try {
  const mod = await import("./markdown.js");
  if (typeof mod.sanitizeMarkdown === "function") {
    sanitizeMarkdownFn = mod.sanitizeMarkdown;
  }
} catch (_) {
  sanitizeMarkdownFn = null;
}

const initApp = () => {
  const htmlEl = document.documentElement;
  const menuWrap = document.querySelector(".menu-wrap");
  const menuToggle = document.getElementById("menu-toggle");
  const menuPopover = document.getElementById("menu-popover");
  const newChatBtn = document.getElementById("new-chat-btn");
  const clearHistoryBtn = document.getElementById("clear-history-btn");
  const themeBtn = document.getElementById("theme-toggle");
  const themeLabel = document.getElementById("theme-label");
  const themeIcon = document.getElementById("theme-icon");
  const historyListEl = document.getElementById("history-list");
  const shareBtn = document.getElementById("share-btn");
  const messagesEl = document.getElementById("messages");
  const formEl = document.getElementById("chat-form");
  const promptEl = document.getElementById("prompt");
  const sendBtn = document.getElementById("send-btn");
  const statusEl = document.getElementById("status");
  const micBtn = document.getElementById("mic-btn");

  const state = {
    activeChatId: `chat_${Date.now()}`,
    chats: [],
    history: [],
    isGenerating: false,
    activeAbort: null,
  };

  const setStatus = (msg) => {
    if (statusEl) statusEl.textContent = msg || "";
  };

  const setMenuOpen = (open) => {
    if (!menuPopover || !menuToggle) return;
    menuPopover.hidden = !open;
    menuToggle.setAttribute("aria-expanded", String(open));
  };

  const setTheme = (dark) => {
    htmlEl.classList.toggle("dark-mode", dark);
    if (themeIcon) themeIcon.textContent = dark ? "☀️" : "🌙";
    if (themeLabel) themeLabel.textContent = dark ? "Light mode" : "Dark mode";
    try { localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light"); } catch (_) {}
  };

  const autoResizeTextarea = () => {
    if (!promptEl) return;
    promptEl.style.height = "auto";
    promptEl.style.height = `${Math.min(promptEl.scrollHeight, 160)}px`;
  };

  const saveChats = () => {
    try { sessionStorage.setItem(SESSION_CHATS_KEY, JSON.stringify(state.chats.slice(0, 20))); } catch (_) {}
  };

  const loadChats = () => {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(SESSION_CHATS_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  };

  const syncCurrentChat = () => {
    if (!state.history.length) return;
    const title = String(state.history[0]?.content || "New chat").trim().slice(0, 34) || "New chat";
    const idx = state.chats.findIndex((c) => c.id === state.activeChatId);
    const record = { id: state.activeChatId, title, updatedAt: Date.now(), history: state.history.slice() };
    if (idx >= 0) state.chats[idx] = record;
    else state.chats.unshift(record);
    state.chats.sort((a, b) => b.updatedAt - a.updatedAt);
    saveChats();
    renderHistoryList();
  };

  const renderMarkdownInto = (target, text) => {
    if (!target) return;
    if (sanitizeMarkdownFn && window.marked && window.DOMPurify) {
      const safe = sanitizeMarkdownFn(text, {});
      target.replaceChildren(...safe.childNodes);
    } else {
      target.textContent = text;
    }
  };

  const appendRow = (role, content, { thinkingLabel = "" } = {}) => {
    if (!messagesEl) return null;
    const row = document.createElement("div");
    row.className = `row ${role}`;

    let labelSpan = null;
    let wrap = null;
    if (role === "assistant" && thinkingLabel) {
      wrap = document.createElement("div");
      wrap.className = "thinking-wrap";
      const label = document.createElement("div");
      label.className = "thinking-label";
      labelSpan = document.createElement("span");
      labelSpan.textContent = thinkingLabel;
      const dots = document.createElement("span");
      dots.className = "thinking-dots";
      label.append(labelSpan, dots);
      wrap.appendChild(label);
      row.appendChild(wrap);
    }

    const textDiv = document.createElement("div");
    textDiv.className = "msg-text";
    if (role === "user") textDiv.textContent = content;
    else if (content) renderMarkdownInto(textDiv, content);
    row.appendChild(textDiv);

    messagesEl.appendChild(row);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    return {
      setLabel(next) { if (labelSpan) labelSpan.textContent = next; },
      finish(finalText) {
        if (wrap) wrap.classList.add("done");
        renderMarkdownInto(textDiv, finalText);
        messagesEl.scrollTop = messagesEl.scrollHeight;
      },
    };
  };

  const renderMessages = () => {
    if (!messagesEl) return;
    messagesEl.replaceChildren();
    for (const m of state.history) {
      appendRow(m.role, m.content);
    }
    if (shareBtn) shareBtn.hidden = state.history.length === 0;
  };

  const renderHistoryList = () => {
    if (!historyListEl) return;
    historyListEl.replaceChildren();
    if (!state.chats.length) {
      const empty = document.createElement("div");
      empty.className = "history-empty";
      empty.textContent = "No chats yet in this tab.";
      historyListEl.appendChild(empty);
      return;
    }
    for (const chat of state.chats) {
      const row = document.createElement("div");
      row.className = `history-row${chat.id === state.activeChatId ? " active" : ""}`;

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "history-open-btn";
      openBtn.textContent = chat.title || "New chat";
      openBtn.addEventListener("click", () => {
        if (state.activeAbort) state.activeAbort.abort();
        state.activeChatId = chat.id;
        state.history = Array.isArray(chat.history) ? chat.history.slice() : [];
        renderMessages();
        renderHistoryList();
        setMenuOpen(false);
        setStatus("");
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "history-del-btn";
      delBtn.textContent = "×";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.chats = state.chats.filter((c) => c.id !== chat.id);
        saveChats();
        if (state.activeChatId === chat.id) {
          state.activeChatId = `chat_${Date.now()}`;
          state.history = [];
          renderMessages();
        }
        renderHistoryList();
      });

      row.append(openBtn, delBtn);
      historyListEl.appendChild(row);
    }
  };

  // Menu bar controls
  menuToggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    setMenuOpen(Boolean(menuPopover?.hidden));
  });

  document.addEventListener("click", (e) => {
    if (menuWrap && !menuWrap.contains(e.target)) setMenuOpen(false);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setMenuOpen(false);
  });

  newChatBtn?.addEventListener("click", () => {
    if (state.activeAbort) state.activeAbort.abort();
    syncCurrentChat();
    state.activeChatId = `chat_${Date.now()}`;
    state.history = [];
    if (promptEl) { promptEl.value = ""; autoResizeTextarea(); }
    renderMessages();
    renderHistoryList();
    setMenuOpen(false);
    setStatus("");
  });

  clearHistoryBtn?.addEventListener("click", () => {
    if (state.activeAbort) state.activeAbort.abort();
    state.chats = [];
    state.history = [];
    state.activeChatId = `chat_${Date.now()}`;
    try { sessionStorage.removeItem(SESSION_CHATS_KEY); } catch (_) {}
    renderMessages();
    renderHistoryList();
    setMenuOpen(false);
    setStatus("Cleared tab chat history.");
  });

  try { setTheme(localStorage.getItem(THEME_STORAGE_KEY) === "dark"); } catch (_) { setTheme(false); }
  themeBtn?.addEventListener("click", () => {
    setTheme(!htmlEl.classList.contains("dark-mode"));
    setMenuOpen(false);
  });

  // Enter sends; Shift+Enter inserts newline
  promptEl?.addEventListener("input", autoResizeTextarea);
  promptEl?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (typeof formEl?.requestSubmit === "function") {
        formEl.requestSubmit();
      } else {
        formEl?.dispatchEvent(new Event("submit", { cancelable: true }));
      }
    }
  });

  sendBtn?.addEventListener("click", () => {
    if (state.isGenerating && state.activeAbort) {
      state.activeAbort.abort();
    }
  });

  formEl?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (state.isGenerating) return;
    const text = (promptEl?.value || "").trim();
    if (!text) return;

    if (promptEl) { promptEl.value = ""; autoResizeTextarea(); }
    const priorHistory = state.history.slice(-12);
    state.history.push({ role: "user", content: text });
    appendRow("user", text);
    syncCurrentChat();
    if (shareBtn) shareBtn.hidden = false;

    const pending = appendRow("assistant", "", { thinkingLabel: "Thinking" });
    state.isGenerating = true;
    const controller = new AbortController();
    state.activeAbort = controller;
    const timer = setTimeout(() => {
      if (state.isGenerating) pending?.setLabel("Waking up Render backend");
    }, 4500);

    try {
      const res = await fetch(`${BACKEND_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ message: text, history: priorHistory, document_context: "" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Request failed");
      const reply = data.reply || "";
      pending?.finish(reply);
      state.history.push({ role: "assistant", content: reply });
      syncCurrentChat();
    } catch (err) {
      const msg = err?.name === "AbortError" ? "Stopped." : (err?.message || "Unable to reach the model.");
      pending?.finish(msg);
      state.history.push({ role: "assistant", content: msg });
      syncCurrentChat();
    } finally {
      clearTimeout(timer);
      state.isGenerating = false;
      state.activeAbort = null;
    }
  });

  // Mic button (Web Speech API)
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  let listening = false;

  micBtn?.addEventListener("click", () => {
    if (!window.isSecureContext) {
      setStatus("Voice input requires HTTPS or localhost.");
      return;
    }
    if (!SpeechRec) {
      setStatus("Voice input is not supported in this browser.");
      return;
    }
    if (listening && rec) {
      rec.stop();
      return;
    }

    const baseText = (promptEl?.value || "").trim();
    rec = new SpeechRec();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = true;

    rec.onstart = () => {
      listening = true;
      micBtn.classList.add("listening");
      setStatus("Listening...");
    };
    rec.onresult = (ev) => {
      let transcript = "";
      for (let i = 0; i < ev.results.length; i += 1) {
        transcript += ev.results[i][0].transcript;
      }
      if (promptEl) {
        promptEl.value = baseText ? `${baseText} ${transcript.trim()}` : transcript.trim();
        autoResizeTextarea();
      }
    };
    rec.onerror = (ev) => {
      const code = ev?.error || "error";
      setStatus(
        code === "not-allowed"
          ? "Microphone permission denied."
          : code === "no-speech"
            ? "No speech detected."
            : `Voice error (${code}).`
      );
    };
    rec.onend = () => {
      listening = false;
      rec = null;
      micBtn.classList.remove("listening");
      if (statusEl?.textContent === "Listening...") setStatus("");
    };

    try {
      rec.start();
    } catch (_) {
      listening = false;
      micBtn.classList.remove("listening");
      setStatus("Could not start microphone.");
    }
  });

  state.chats = loadChats();
  if (state.chats.length > 0) {
    state.activeChatId = state.chats[0].id;
    state.history = Array.isArray(state.chats[0].history) ? state.chats[0].history.slice() : [];
    renderMessages();
  }
  renderHistoryList();
  autoResizeTextarea();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp, { once: true });
} else {
  initApp();
}
