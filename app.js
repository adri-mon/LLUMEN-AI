import { isSafeImageSrc, sanitizeMarkdown } from "./markdown.js";

const BACKEND_URL = "https://llumen-ai.onrender.com";
const SESSION_CHATS_KEY = "llumen_tab_chats_v1";
const THEME_STORAGE_KEY = "llumen_theme";
const MAX_STORED_CHATS = 20;
const MAX_HISTORY_TURNS = 24;
const MAX_MESSAGE_CHARS = 8000;
const MAX_DOCUMENT_CONTEXT_CHARS = 30000;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_DATA_URL_CHARS = 3_500_000;
const ATTACH_TIMEOUT_MS = 30000;
const CHAT_TIMEOUT_MS = 90000;
const COLD_START_HINT_MS = 4500;

const COPY_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const CHECK_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
const SEND_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21.4 3.2a1.2 1.2 0 0 1 1.4 1.4L17.9 20.6a1.2 1.2 0 0 1-2.2.2l-3.6-6.9-6.9-3.6a1.2 1.2 0 0 1 .2-2.2L21.4 3.2Z" fill="currentColor" /><path d="M21.6 3.4 11.4 13.6" stroke="#6366f1" stroke-width="2.2" stroke-linecap="round" /></svg>`;
const STOP_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2.5" /></svg>`;
const PDF_ICON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;

const htmlEl = document.documentElement;
const menuWrap = document.querySelector(".menu-wrap");
const menuToggle = document.getElementById("menu-toggle");
const menuPopover = document.getElementById("menu-popover");
const themeBtn = document.getElementById("theme-toggle");
const themeLabel = document.getElementById("theme-label");
const themeIcon = document.getElementById("theme-icon");
const newChatBtn = document.getElementById("new-chat-btn");
const clearHistoryBtn = document.getElementById("clear-history-btn");
const historyListEl = document.getElementById("history-list");
const shareBtn = document.getElementById("share-btn");
const messagesEl = document.getElementById("messages");
const attachmentBarEl = document.getElementById("attachment-bar");
const formEl = document.getElementById("chat-form");
const promptEl = document.getElementById("prompt");
const sendBtn = document.getElementById("send-btn");
const fileInputEl = document.getElementById("file-input");
const statusEl = document.getElementById("status");
const micBtn = document.getElementById("mic-btn");

const state = {
  activeChatId: `chat_${Date.now()}`,
  activeRequestChatId: null,
  activePendingRow: null,
  chats: [],
  history: [],
  documentContext: "",
  pdfAttached: false,
  pdfName: "",
  pendingImageDataUrl: null,
  pendingImageName: "",
  isGenerating: false,
  activeAbort: null,
};

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let listening = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const stopSpeechRecognition = () => {
  if (rec && listening) {
    try { rec.stop(); } catch (_) {}
  }
  listening = false;
  rec = null;
  micBtn?.classList.remove("listening");
};

const isBoundedSafeImageSrc = (src, { allowBlob = true } = {}) =>
  typeof src === "string" &&
  src.length <= MAX_IMAGE_DATA_URL_CHARS &&
  isSafeImageSrc(src, { allowBlob });

const deriveChatTitle = (history) => {
  const firstUser = history.find((m) => m.role === "user");
  if (!firstUser) return "New chat";
  const clean = String(firstUser.content || "").replace(/\s+/g, " ").trim();
  return clean.length > 34 ? `${clean.slice(0, 34)}…` : (clean || "New chat");
};

const sanitizeHistoryEntry = (entry, { persistSafe = true } = {}) => {
  if (!entry || typeof entry !== "object") return null;
  const role = entry.role === "user" || entry.role === "assistant" ? entry.role : null;
  if (!role || typeof entry.content !== "string") return null;
  const content = entry.content.slice(0, MAX_MESSAGE_CHARS * 4);
  const safeImage =
    role === "user" &&
    typeof entry.imageDataUrl === "string" &&
    isBoundedSafeImageSrc(entry.imageDataUrl, { allowBlob: !persistSafe })
      ? entry.imageDataUrl
      : null;
  return { role, content, ...(safeImage ? { imageDataUrl: safeImage } : {}) };
};

const sanitizeChatRecord = (chat) => {
  if (!chat || typeof chat !== "object") return null;
  const id = typeof chat.id === "string" && chat.id.trim() ? chat.id.slice(0, 80) : `chat_${Date.now()}`;
  const history = Array.isArray(chat.history)
    ? chat.history.map((m) => sanitizeHistoryEntry(m, { persistSafe: true })).filter(Boolean).slice(-MAX_HISTORY_TURNS * 2)
    : [];
  if (!history.length) return null;
  const title = typeof chat.title === "string" && chat.title.trim() ? chat.title.trim().slice(0, 60) : deriveChatTitle(history);
  const updatedAt = Number.isFinite(Number(chat.updatedAt)) ? Number(chat.updatedAt) : Date.now();
  return { id, title, updatedAt, history };
};

const buildBoundedPayloadHistory = (history) =>
  history.slice(-MAX_HISTORY_TURNS).map((m) => ({
    role: m.role,
    content: String(m.content || "").slice(0, MAX_MESSAGE_CHARS),
  }));

const autoResizeTextarea = () => {
  if (!promptEl) return;
  promptEl.style.height = "auto";
  promptEl.style.height = `${Math.min(promptEl.scrollHeight, 160)}px`;
};

const copyTextFallback = async (text) => {
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
  document.body.removeChild(ta);
  return ok;
};

const renderMarkdownInto = (container, markdownText) => {
  const safeContent = sanitizeMarkdown(markdownText, {
    copyIconSvg: COPY_ICON_SVG,
    checkIconSvg: CHECK_ICON_SVG,
    onCopyCode: copyTextFallback,
  });
  container.replaceChildren(...safeContent.childNodes);
};

const assertMarkdownDeps = () => {
  const missing = [];
  if (!window.marked) missing.push("marked");
  if (!window.DOMPurify) missing.push("DOMPurify");
  if (missing.length && statusEl) {
    statusEl.textContent = `Warning: ${missing.join(" & ")} failed to load; using safe plain-text fallback.`;
  }
};

const loadSessionChats = () => {
  try {
    const raw = sessionStorage.getItem(SESSION_CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeChatRecord).filter(Boolean).slice(0, MAX_STORED_CHATS);
  } catch (_) {
    return [];
  }
};

const saveSessionChats = () => {
  try {
    let list = state.chats.slice(0, MAX_STORED_CHATS);
    while (list.length > 0) {
      try {
        sessionStorage.setItem(SESSION_CHATS_KEY, JSON.stringify(list));
        return;
      } catch (err) {
        if (err?.name === "QuotaExceededError") list = list.slice(0, -1);
        else return;
      }
    }
    sessionStorage.removeItem(SESSION_CHATS_KEY);
  } catch (_) {}
};

const syncCurrentChatToSession = () => {
  const snapshot = state.history.map((m) => sanitizeHistoryEntry(m, { persistSafe: true })).filter(Boolean);
  if (!snapshot.length) {
    state.chats = state.chats.filter((c) => c.id !== state.activeChatId);
    saveSessionChats();
    renderHistoryList();
    return;
  }
  const existingIdx = state.chats.findIndex((c) => c.id === state.activeChatId);
  const entry = { id: state.activeChatId, title: deriveChatTitle(snapshot), updatedAt: Date.now(), history: snapshot };
  if (existingIdx >= 0) state.chats[existingIdx] = entry;
  else state.chats.unshift(entry);
  state.chats.sort((a, b) => b.updatedAt - a.updatedAt);
  saveSessionChats();
  renderHistoryList();
};

const clearAttachmentsState = () => {
  state.documentContext = "";
  state.pdfAttached = false;
  state.pdfName = "";
  state.pendingImageDataUrl = null;
  state.pendingImageName = "";
  renderAttachments();
};

const setMenuOpen = (open) => {
  if (!menuPopover || !menuToggle) return;
  menuPopover.hidden = !open;
  menuToggle.setAttribute("aria-expanded", String(open));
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
      stopSpeechRecognition();
      state.activeRequestChatId = null;
      state.activePendingRow = null;
      state.activeChatId = chat.id;
      state.history = Array.isArray(chat.history)
        ? chat.history.map((m) => sanitizeHistoryEntry(m, { persistSafe: false })).filter(Boolean)
        : [];
      clearAttachmentsState();
      if (statusEl) statusEl.textContent = "";
      renderMessages();
      renderHistoryList();
      setMenuOpen(false);
    });
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "history-del-btn";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.chats = state.chats.filter((c) => c.id !== chat.id);
      saveSessionChats();
      if (state.activeChatId === chat.id) {
        if (state.activeAbort) state.activeAbort.abort();
        stopSpeechRecognition();
        state.activeRequestChatId = null;
        state.activePendingRow = null;
        state.activeChatId = `chat_${Date.now()}`;
        state.history = [];
        clearAttachmentsState();
        if (statusEl) statusEl.textContent = "";
        renderMessages();
      }
      renderHistoryList();
    });
    row.appendChild(openBtn);
    row.appendChild(delBtn);
    historyListEl.appendChild(row);
  }
};

const syncSendButtonState = () => {
  if (!sendBtn) return;
  if (state.isGenerating) {
    sendBtn.type = "button";
    sendBtn.classList.add("stopping");
    sendBtn.setAttribute("aria-label", "Stop generating");
    sendBtn.innerHTML = STOP_ICON_SVG;
  } else {
    sendBtn.type = "submit";
    sendBtn.classList.remove("stopping");
    sendBtn.setAttribute("aria-label", "Send");
    sendBtn.innerHTML = SEND_ICON_SVG;
  }
};

const renderAttachments = () => {
  if (!attachmentBarEl) return;
  attachmentBarEl.replaceChildren();
  const chips = [];
  if (state.pdfAttached || state.documentContext) {
    chips.push({ kind: "PDF", name: state.pdfName || "Attached PDF", onRemove: () => { clearAttachmentsState(); if (statusEl) statusEl.textContent = ""; } });
  }
  if (state.pendingImageDataUrl && isBoundedSafeImageSrc(state.pendingImageDataUrl)) {
    chips.push({ kind: "IMAGE", name: state.pendingImageName || "Attached image", imageDataUrl: state.pendingImageDataUrl, onRemove: () => { state.pendingImageDataUrl = null; state.pendingImageName = ""; renderAttachments(); } });
  }
  attachmentBarEl.hidden = chips.length === 0;
  for (const c of chips) {
    const chip = document.createElement("div");
    chip.className = c.kind === "PDF" ? "attachment-chip pdf" : "attachment-chip";
    if (c.imageDataUrl) {
      const thumb = document.createElement("img");
      thumb.className = "attachment-thumb";
      thumb.src = c.imageDataUrl;
      thumb.alt = c.name;
      chip.appendChild(thumb);
    } else if (c.kind === "PDF") {
      const docIcon = document.createElement("span");
      docIcon.className = "attachment-doc-icon";
      docIcon.innerHTML = PDF_ICON_SVG;
      chip.appendChild(docIcon);
    }
    const name = document.createElement("span");
    name.className = "attachment-name";
    name.textContent = c.name;
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "attachment-remove";
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", c.onRemove);
    chip.append(name, removeBtn);
    attachmentBarEl.appendChild(chip);
  }
};

const syncShareVisibility = () => {
  if (shareBtn) shareBtn.hidden = state.history.length === 0;
};

const setTheme = (dark) => {
  htmlEl.classList.toggle("dark-mode", dark);
  if (themeIcon) themeIcon.textContent = dark ? "☀️" : "🌙";
  if (themeLabel) themeLabel.textContent = dark ? "Light mode" : "Dark mode";
  try { localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light"); } catch (_) {}
};

const buildCopyButton = (content) => {
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "copy-mini";
  copyBtn.innerHTML = COPY_ICON_SVG;
  copyBtn.addEventListener("click", async () => {
    const ok = await copyTextFallback(content);
    if (ok) {
      copyBtn.classList.add("copied");
      copyBtn.innerHTML = CHECK_ICON_SVG;
      setTimeout(() => { copyBtn.classList.remove("copied"); copyBtn.innerHTML = COPY_ICON_SVG; }, 1600);
    }
  });
  return copyBtn;
};

const appendUserRow = (content, imageDataUrl = null) => {
  if (!messagesEl) return;
  const row = document.createElement("div");
  row.className = "row user";
  if (imageDataUrl && isBoundedSafeImageSrc(imageDataUrl)) {
    const img = document.createElement("img");
    img.className = "msg-image";
    img.src = imageDataUrl;
    img.alt = "Attached image";
    row.appendChild(img);
  }
  const textDiv = document.createElement("div");
  textDiv.className = "msg-text";
  textDiv.textContent = content;
  row.appendChild(textDiv);
  messagesEl.appendChild(row);
  messagesEl.scrollTop = messagesEl.scrollHeight;
};

const createAssistantRow = (initialText = "", { withSkeleton = false, initialLabel = "Thinking" } = {}) => {
  const row = document.createElement("div");
  row.className = "row assistant";
  let thinkingWrap = null;
  let labelTextEl = null;
  let stack = null;
  if (withSkeleton) {
    thinkingWrap = document.createElement("div");
    thinkingWrap.className = "thinking-wrap";
    const label = document.createElement("div");
    label.className = "thinking-label";
    labelTextEl = document.createElement("span");
    labelTextEl.textContent = initialLabel;
    const dotsEl = document.createElement("span");
    dotsEl.className = "thinking-dots";
    label.append(labelTextEl, dotsEl);
    stack = document.createElement("div");
    stack.className = "skeleton-stack";
    stack.innerHTML = `<div class="skeleton-line w-92"></div><div class="skeleton-line w-78"></div><div class="skeleton-line w-54"></div>`;
    thinkingWrap.append(label, stack);
    row.appendChild(thinkingWrap);
  }
  const textDiv = document.createElement("div");
  textDiv.className = "msg-text";
  if (initialText) renderMarkdownInto(textDiv, initialText);
  row.appendChild(textDiv);
  messagesEl?.appendChild(row);
  if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
  return {
    row,
    setThinkingLabel(text) { if (labelTextEl) labelTextEl.textContent = text; },
    setPartial(text) { if (stack) stack.classList.add("compact"); renderMarkdownInto(textDiv, text); if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight; },
    finish(finalText) {
      if (thinkingWrap) thinkingWrap.classList.add("done");
      renderMarkdownInto(textDiv, finalText);
      if (!row.querySelector(".copy-mini")) row.appendChild(buildCopyButton(finalText));
      if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
    },
  };
};

const setStreamActivity = (text, requestChatId) => {
  if (state.activeRequestChatId !== requestChatId || !state.activePendingRow) return;
  state.activePendingRow.setThinkingLabel(text || "Thinking");
  if (statusEl) statusEl.textContent = "";
};

const renderMessages = () => {
  if (!messagesEl) return;
  messagesEl.replaceChildren();
  for (const item of state.history) {
    if (item.role === "user") appendUserRow(item.content, item.imageDataUrl || null);
    else {
      const assistantRow = createAssistantRow(item.content, { withSkeleton: false });
      assistantRow.row.appendChild(buildCopyButton(item.content));
    }
  }
  messagesEl.scrollTop = messagesEl.scrollHeight;
  syncShareVisibility();
};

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

window.addEventListener("beforeunload", () => {
  if (state.activeAbort) state.activeAbort.abort();
  stopSpeechRecognition();
});

try { setTheme(localStorage.getItem(THEME_STORAGE_KEY) === "dark"); } catch (_) { setTheme(false); }

themeBtn?.addEventListener("click", () => {
  setTheme(!htmlEl.classList.contains("dark-mode"));
  setMenuOpen(false);
});

clearHistoryBtn?.addEventListener("click", () => {
  if (state.activeAbort) state.activeAbort.abort();
  stopSpeechRecognition();
  state.activeRequestChatId = null;
  state.activePendingRow = null;
  state.chats = [];
  state.history = [];
  state.activeChatId = `chat_${Date.now()}`;
  clearAttachmentsState();
  try { sessionStorage.removeItem(SESSION_CHATS_KEY); } catch (_) {}
  renderMessages();
  renderHistoryList();
  if (statusEl) statusEl.textContent = "Cleared tab chat history.";
  setMenuOpen(false);
});

newChatBtn?.addEventListener("click", () => {
  if (state.activeAbort) state.activeAbort.abort();
  stopSpeechRecognition();
  state.activeRequestChatId = null;
  state.activePendingRow = null;
  syncCurrentChatToSession();
  state.activeChatId = `chat_${Date.now()}`;
  state.history = [];
  clearAttachmentsState();
  if (promptEl) { promptEl.value = ""; autoResizeTextarea(); }
  if (statusEl) statusEl.textContent = "";
  renderMessages();
  renderHistoryList();
  setMenuOpen(false);
});

shareBtn?.addEventListener("click", async () => {
  if (!state.history.length) return;
  const transcript = state.history.map((m) => `${m.role === "user" ? "You" : "LLUMEN AI"}: ${m.content}`).join("\n\n");
  if (navigator.share) {
    try { await navigator.share({ title: "LLUMEN AI Conversation", text: transcript }); return; } catch (_) {}
  }
  const copied = await copyTextFallback(transcript);
  if (statusEl) statusEl.textContent = copied ? "Conversation copied to clipboard." : "Unable to share.";
});

fileInputEl?.addEventListener("change", async () => {
  const file = fileInputEl.files?.[0];
  if (!file) return;
  if (file.size > MAX_UPLOAD_BYTES) {
    if (statusEl) statusEl.textContent = "File too large (10 MB max).";
    fileInputEl.value = "";
    return;
  }
  const fd = new FormData();
  fd.append("file", file);
  if (statusEl) statusEl.textContent = "Uploading...";
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ATTACH_TIMEOUT_MS);
  try {
    const res = await fetch(`${BACKEND_URL}/api/attach`, { method: "POST", body: fd, signal: controller.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || `Upload failed (${res.status})`);
    if (data.kind === "pdf") {
      state.documentContext = String(data.document_context || "").slice(0, MAX_DOCUMENT_CONTEXT_CHARS);
      state.pdfAttached = true;
      state.pdfName = String(data.filename || file.name).slice(0, 140);
    } else if (data.image_data_url && isBoundedSafeImageSrc(data.image_data_url)) {
      state.pendingImageDataUrl = data.image_data_url;
      state.pendingImageName = String(data.filename || file.name).slice(0, 140);
    }
    renderAttachments();
    if (statusEl) statusEl.textContent = data.status || "Attached.";
  } catch (err) {
    if (statusEl) statusEl.textContent = err?.name === "AbortError" ? "Upload timed out." : (err?.message || "Upload error.");
  } finally {
    clearTimeout(timeoutId);
    fileInputEl.value = "";
  }
});

sendBtn?.addEventListener("click", () => {
  if (state.isGenerating && state.activeAbort) state.activeAbort.abort();
});

formEl?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (state.isGenerating) return;
  const text = (promptEl?.value || "").trim().slice(0, MAX_MESSAGE_CHARS);
  if (!text && !state.pendingImageDataUrl) return;
  stopSpeechRecognition();
  const userPrompt = text || "Describe and analyze this image.";
  const imageToSend = state.pendingImageDataUrl && isBoundedSafeImageSrc(state.pendingImageDataUrl) ? state.pendingImageDataUrl : null;
  state.pendingImageDataUrl = null;
  state.pendingImageName = "";
  renderAttachments();
  if (promptEl) { promptEl.value = ""; autoResizeTextarea(); }
  const requestChatId = state.activeChatId;
  state.activeRequestChatId = requestChatId;
  const priorHistory = buildBoundedPayloadHistory(state.history);
  state.history.push({ role: "user", content: userPrompt, imageDataUrl: imageToSend });
  syncShareVisibility();
  syncCurrentChatToSession();
  appendUserRow(userPrompt, imageToSend);
  const pending = createAssistantRow("", { withSkeleton: true, initialLabel: "Thinking" });
  state.activePendingRow = pending;
  state.isGenerating = true;
  syncSendButtonState();
  if (statusEl) statusEl.textContent = "";
  const controller = new AbortController();
  const coldStartHintId = setTimeout(() => {
    if (state.isGenerating && state.activeRequestChatId === requestChatId && !fullReply) {
      setStreamActivity("Waking up Render backend", requestChatId);
    }
  }, COLD_START_HINT_MS);
  const timeoutId = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  state.activeAbort = controller;
  let fullReply = "";
  try {
    const res = await fetch(`${BACKEND_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        message: userPrompt,
        history: priorHistory,
        document_context: String(state.documentContext || "").slice(0, MAX_DOCUMENT_CONTEXT_CHARS),
        image_data_url: imageToSend,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || "Request failed");
    fullReply = data.reply || "";
    const tokens = fullReply.match(/\S+\s*/g) || [];
    let revealed = "";
    for (let i = 0; i < tokens.length; i += (tokens.length > 180 ? 6 : 3)) {
      if (controller.signal.aborted || state.activeRequestChatId !== requestChatId) break;
      revealed += tokens.slice(i, i + (tokens.length > 180 ? 6 : 3)).join("");
      pending.setPartial(revealed);
      await sleep(22);
    }
    if (state.activeRequestChatId === requestChatId) {
      const finalDisplay = controller.signal.aborted && !fullReply ? "Generation stopped." : fullReply;
      pending.finish(finalDisplay);
      state.history.push({ role: "assistant", content: finalDisplay });
      syncCurrentChatToSession();
    }
  } catch (err) {
    if (state.activeRequestChatId === requestChatId) {
      const msg = err?.name === "AbortError" ? (fullReply ? `${fullReply}\n\n*(Stopped)*` : "Request timed out or was stopped.") : (err?.message || "Unable to reach the model right now.");
      pending.finish(msg);
      state.history.push({ role: "assistant", content: msg });
      syncCurrentChatToSession();
    }
  } finally {
    clearTimeout(coldStartHintId);
    clearTimeout(timeoutId);
    if (state.activeRequestChatId === requestChatId) {
      state.isGenerating = false;
      state.activeAbort = null;
      state.activeRequestChatId = null;
      state.activePendingRow = null;
      syncSendButtonState();
      syncShareVisibility();
    }
  }
});

promptEl?.addEventListener("input", autoResizeTextarea);
promptEl?.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    formEl?.requestSubmit();
  }
});

micBtn?.addEventListener("click", () => {
  if (!SR) {
    if (statusEl) statusEl.textContent = "Voice-to-text is not supported in this browser.";
    return;
  }
  if (listening && rec) { stopSpeechRecognition(); return; }
  rec = new SR();
  rec.lang = navigator.language || "en-US";
  rec.interimResults = true;
  const baseText = (promptEl?.value || "").trim();
  rec.onstart = () => { listening = true; micBtn.classList.add("listening"); if (statusEl) statusEl.textContent = "Listening..."; };
  rec.onresult = (ev) => {
    let out = "";
    for (let i = 0; i < ev.results.length; i++) out += ev.results[i][0].transcript;
    if (promptEl) { promptEl.value = baseText ? `${baseText} ${out.trim()}` : out.trim(); autoResizeTextarea(); }
  };
  rec.onerror = (ev) => {
    if (statusEl) {
      statusEl.textContent = ev?.error === "not-allowed" ? "Microphone permission denied." : (ev?.error === "no-speech" ? "No speech detected." : `Voice input error (${ev?.error || "error"}).`);
    }
  };
  rec.onend = () => {
    listening = false;
    rec = null;
    micBtn.classList.remove("listening");
    if (statusEl?.textContent === "Listening...") statusEl.textContent = "";
  };
  rec.start();
});

state.chats = loadSessionChats();
if (state.chats.length > 0) {
  state.activeChatId = state.chats[0].id;
  state.history = Array.isArray(state.chats[0].history)
    ? state.chats[0].history.map((m) => sanitizeHistoryEntry(m, { persistSafe: false })).filter(Boolean)
    : [];
  renderMessages();
}
assertMarkdownDeps();
renderHistoryList();
autoResizeTextarea();
syncSendButtonState();
syncShareVisibility();
