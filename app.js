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

const ALLOWED_IMAGE_DATA_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const ALLOWED_EXTERNAL_URL_RE = /^https?:\/\//i;

const isSafeImageSrc = (src, { allowBlob = true } = {}) => {
  if (typeof src !== "string") return false;
  const trimmed = src.trim();
  if (!trimmed || trimmed.length > MAX_IMAGE_DATA_URL_CHARS) return false;
  if (ALLOWED_IMAGE_DATA_RE.test(trimmed)) {
    const payload = trimmed.split(",")[1] || "";
    return payload.length % 4 !== 1;
  }
  if (allowBlob && /^blob:https?:\/\//i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch (_) {
    return false;
  }
};

const fallbackMarkdownHolder = (text, onCopyCode) => {
  const normalized = String(text || "").replace(/\r\n?/g, "\n");
  const holder = document.createElement("div");

  if (window.marked && window.DOMPurify) {
    const rawHtml = window.marked.parse(normalized, { gfm: true, breaks: true });
    holder.innerHTML = window.DOMPurify.sanitize(rawHtml, {
      ALLOWED_TAGS: [
        "p", "br", "hr", "h1", "h2", "h3", "ul", "ol", "li",
        "blockquote", "code", "pre", "strong", "em", "a",
        "table", "thead", "tbody", "tr", "th", "td",
      ],
      ALLOWED_ATTR: ["href", "target", "rel", "class"],
      ALLOW_DATA_ATTR: false,
      FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form", "input"],
    });
  } else {
    holder.textContent = normalized;
  }

  holder.querySelectorAll("a").forEach((a) => {
    const href = a.getAttribute("href") || "";
    if (!ALLOWED_EXTERNAL_URL_RE.test(href)) {
      a.replaceWith(document.createTextNode(a.textContent || ""));
      return;
    }
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
  });

  holder.querySelectorAll("pre").forEach((pre) => {
    if (pre.parentElement?.classList.contains("code-block")) return;
    const codeEl = pre.querySelector("code");
    const codeText = codeEl ? codeEl.textContent || "" : pre.textContent || "";
    const block = document.createElement("div");
    block.className = "code-block";
    const header = document.createElement("div");
    header.className = "code-header";
    const lang = document.createElement("span");
    lang.textContent = (codeEl?.className?.match(/language-([a-zA-Z0-9_-]+)/)?.[1]) || "code";
    header.appendChild(lang);
    if (typeof onCopyCode === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "code-copy-btn";
      btn.innerHTML = `${COPY_ICON_SVG}<span>Copy</span>`;
      btn.addEventListener("click", async () => {
        if (await onCopyCode(codeText)) {
          btn.classList.add("copied");
          btn.innerHTML = `${CHECK_ICON_SVG}<span>Copied</span>`;
          setTimeout(() => {
            btn.classList.remove("copied");
            btn.innerHTML = `${COPY_ICON_SVG}<span>Copy</span>`;
          }, 1600);
        }
      });
      header.appendChild(btn);
    }
    pre.replaceWith(block);
    block.append(header, pre);
  });

  return holder;
};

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

  let sanitizeMarkdownFn = null;
  import("./markdown.js")
    .then((mod) => {
      if (typeof mod.sanitizeMarkdown === "function") {
        sanitizeMarkdownFn = mod.sanitizeMarkdown;
        renderMessages();
      }
    })
    .catch(() => {
      sanitizeMarkdownFn = null;
    });

  const setStatus = (msg) => {
    if (statusEl) statusEl.textContent = msg || "";
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

  const renderMarkdownInto = (container, text) => {
    if (!container) return;
    const holder = sanitizeMarkdownFn
      ? sanitizeMarkdownFn(text, {
          copyIconSvg: COPY_ICON_SVG,
          checkIconSvg: CHECK_ICON_SVG,
          onCopyCode: copyTextFallback,
        })
      : fallbackMarkdownHolder(text, copyTextFallback);
    container.replaceChildren(...holder.childNodes);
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

  const sanitizeHistoryEntry = (entry, { persistSafe = true } = {}) => {
    if (!entry || typeof entry !== "object") return null;
    const role = entry.role === "user" || entry.role === "assistant" ? entry.role : null;
    if (!role || typeof entry.content !== "string") return null;
    const content = entry.content.slice(0, MAX_MESSAGE_CHARS * 4);
    const safeImage =
      role === "user" &&
      typeof entry.imageDataUrl === "string" &&
      isSafeImageSrc(entry.imageDataUrl, { allowBlob: !persistSafe })
        ? entry.imageDataUrl
        : null;
    return { role, content, ...(safeImage ? { imageDataUrl: safeImage } : {}) };
  };

  const loadChats = () => {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(SESSION_CHATS_KEY) || "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((chat) => {
          if (!chat || typeof chat !== "object") return null;
          const history = Array.isArray(chat.history)
            ? chat.history.map((m) => sanitizeHistoryEntry(m, { persistSafe: true })).filter(Boolean).slice(-MAX_HISTORY_TURNS * 2)
            : [];
          if (!history.length) return null;
          return {
            id: typeof chat.id === "string" && chat.id.trim() ? chat.id.slice(0, 80) : `chat_${Date.now()}`,
            title: typeof chat.title === "string" && chat.title.trim() ? chat.title.trim().slice(0, 60) : "New chat",
            updatedAt: Number.isFinite(Number(chat.updatedAt)) ? Number(chat.updatedAt) : Date.now(),
            history,
          };
        })
        .filter(Boolean)
        .slice(0, MAX_STORED_CHATS);
    } catch (_) {
      return [];
    }
  };

  const saveChats = () => {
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

  const syncCurrentChat = () => {
    const snapshot = state.history.map((m) => sanitizeHistoryEntry(m, { persistSafe: true })).filter(Boolean);
    if (!snapshot.length) return;
    const title = String(snapshot[0]?.content || "New chat").replace(/\s+/g, " ").trim().slice(0, 34) || "New chat";
    const idx = state.chats.findIndex((c) => c.id === state.activeChatId);
    const record = { id: state.activeChatId, title, updatedAt: Date.now(), history: snapshot };
    if (idx >= 0) state.chats[idx] = record;
    else state.chats.unshift(record);
    state.chats.sort((a, b) => b.updatedAt - a.updatedAt);
    saveChats();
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

  const renderAttachments = () => {
    if (!attachmentBarEl) return;
    attachmentBarEl.replaceChildren();
    const chips = [];
    if (state.pdfAttached || state.documentContext) {
      chips.push({ kind: "PDF", name: state.pdfName || "Attached PDF", onRemove: () => { clearAttachmentsState(); setStatus(""); } });
    }
    if (state.pendingImageDataUrl && isSafeImageSrc(state.pendingImageDataUrl)) {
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
        const icon = document.createElement("span");
        icon.className = "attachment-doc-icon";
        icon.innerHTML = PDF_ICON_SVG;
        chip.appendChild(icon);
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

  const appendRow = (role, content, { imageDataUrl = null, thinkingLabel = "" } = {}) => {
    if (!messagesEl) return null;
    const row = document.createElement("div");
    row.className = `row ${role}`;

    if (role === "user" && imageDataUrl && isSafeImageSrc(imageDataUrl)) {
      const img = document.createElement("img");
      img.className = "msg-image";
      img.src = imageDataUrl;
      img.alt = "Attached image";
      row.appendChild(img);
    }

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
      setPartial(partial) { renderMarkdownInto(textDiv, partial); messagesEl.scrollTop = messagesEl.scrollHeight; },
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
      appendRow(m.role, m.content, { imageDataUrl: m.imageDataUrl || null });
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
        state.activeRequestChatId = null;
        state.activePendingRow = null;
        state.activeChatId = chat.id;
        state.history = Array.isArray(chat.history) ? chat.history.slice() : [];
        clearAttachmentsState();
        setStatus("");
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
        saveChats();
        if (state.activeChatId === chat.id) {
          if (state.activeAbort) state.activeAbort.abort();
          state.activeRequestChatId = null;
          state.activePendingRow = null;
          state.activeChatId = `chat_${Date.now()}`;
          state.history = [];
          clearAttachmentsState();
          setStatus("");
          renderMessages();
        }
        renderHistoryList();
      });
      row.append(openBtn, delBtn);
      historyListEl.appendChild(row);
    }
  };

  const syncSendButton = () => {
    if (!sendBtn) return;
    if (state.isGenerating) {
      sendBtn.type = "button";
      sendBtn.classList.add("stopping");
      sendBtn.innerHTML = STOP_ICON_SVG;
    } else {
      sendBtn.type = "submit";
      sendBtn.classList.remove("stopping");
      sendBtn.innerHTML = SEND_ICON_SVG;
    }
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

  newChatBtn?.addEventListener("click", () => {
    if (state.activeAbort) state.activeAbort.abort();
    state.activeRequestChatId = null;
    state.activePendingRow = null;
    syncCurrentChat();
    state.activeChatId = `chat_${Date.now()}`;
    state.history = [];
    clearAttachmentsState();
    if (promptEl) { promptEl.value = ""; autoResizeTextarea(); }
    setStatus("");
    renderMessages();
    renderHistoryList();
    setMenuOpen(false);
  });

  clearHistoryBtn?.addEventListener("click", () => {
    if (state.activeAbort) state.activeAbort.abort();
    state.activeRequestChatId = null;
    state.activePendingRow = null;
    state.chats = [];
    state.history = [];
    state.activeChatId = `chat_${Date.now()}`;
    clearAttachmentsState();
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

  shareBtn?.addEventListener("click", async () => {
    if (!state.history.length) return;
    const transcript = state.history.map((m) => `${m.role === "user" ? "You" : "LLUMEN AI"}: ${m.content}`).join("\n\n");
    if (navigator.share) {
      try { await navigator.share({ title: "LLUMEN AI Conversation", text: transcript }); return; } catch (_) {}
    }
    const ok = await copyTextFallback(transcript);
    setStatus(ok ? "Conversation copied to clipboard." : "Unable to share.");
  });

  fileInputEl?.addEventListener("change", async () => {
    const file = fileInputEl.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setStatus("File too large (10 MB max).");
      fileInputEl.value = "";
      return;
    }
    const fd = new FormData();
    fd.append("file", file);
    setStatus("Uploading...");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ATTACH_TIMEOUT_MS);
    try {
      const res = await fetch(`${BACKEND_URL}/api/attach`, { method: "POST", body: fd, signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Upload failed (${res.status})`);
      if (data.kind === "pdf") {
        state.documentContext = String(data.document_context || "").slice(0, MAX_DOCUMENT_CONTEXT_CHARS);
        state.pdfAttached = true;
        state.pdfName = String(data.filename || file.name).slice(0, 140);
      } else if (data.image_data_url && isSafeImageSrc(data.image_data_url)) {
        state.pendingImageDataUrl = data.image_data_url;
        state.pendingImageName = String(data.filename || file.name).slice(0, 140);
      }
      renderAttachments();
      setStatus(data.status || "Attached.");
    } catch (err) {
      setStatus(err?.name === "AbortError" ? "Upload timed out." : (err?.message || "Upload error."));
    } finally {
      clearTimeout(timer);
      fileInputEl.value = "";
    }
  });

  promptEl?.addEventListener("input", autoResizeTextarea);
  promptEl?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (typeof formEl?.requestSubmit === "function") formEl.requestSubmit();
      else formEl?.dispatchEvent(new Event("submit", { cancelable: true }));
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

    const userPrompt = text || "Describe and analyze this image.";
    const imageToSend = state.pendingImageDataUrl && isSafeImageSrc(state.pendingImageDataUrl) ? state.pendingImageDataUrl : null;
    state.pendingImageDataUrl = null;
    state.pendingImageName = "";
    renderAttachments();
    if (promptEl) { promptEl.value = ""; autoResizeTextarea(); }

    const requestChatId = state.activeChatId;
    state.activeRequestChatId = requestChatId;
    const priorHistory = state.history.slice(-MAX_HISTORY_TURNS).map((m) => ({ role: m.role, content: String(m.content || "").slice(0, MAX_MESSAGE_CHARS) }));
    state.history.push({ role: "user", content: userPrompt, imageDataUrl: imageToSend });
    appendRow("user", userPrompt, { imageDataUrl: imageToSend });
    syncCurrentChat();
    if (shareBtn) shareBtn.hidden = false;

    const pending = appendRow("assistant", "", { thinkingLabel: "Thinking" });
    state.activePendingRow = pending;
    state.isGenerating = true;
    syncSendButton();
    setStatus("");

    const controller = new AbortController();
    state.activeAbort = controller;
    let fullReply = "";
    const coldTimer = setTimeout(() => {
      if (state.isGenerating && state.activeRequestChatId === requestChatId && !fullReply) {
        pending?.setLabel("Waking up Render backend");
      }
    }, COLD_START_HINT_MS);
    const hardTimer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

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
        pending?.setPartial(revealed);
        await sleep(22);
      }
      if (state.activeRequestChatId === requestChatId) {
        const finalDisplay = controller.signal.aborted && !fullReply ? "Generation stopped." : fullReply;
        pending?.finish(finalDisplay);
        state.history.push({ role: "assistant", content: finalDisplay });
        syncCurrentChat();
      }
    } catch (err) {
      if (state.activeRequestChatId === requestChatId) {
        const msg = err?.name === "AbortError" ? (fullReply ? `${fullReply}\n\n*(Stopped)*` : "Request timed out or was stopped.") : (err?.message || "Unable to reach the model right now.");
        pending?.finish(msg);
        state.history.push({ role: "assistant", content: msg });
        syncCurrentChat();
      }
    } finally {
      clearTimeout(coldTimer);
      clearTimeout(hardTimer);
      if (state.activeRequestChatId === requestChatId) {
        state.isGenerating = false;
        state.activeAbort = null;
        state.activeRequestChatId = null;
        state.activePendingRow = null;
        syncSendButton();
        if (shareBtn) shareBtn.hidden = state.history.length === 0;
      }
    }
  });

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  let listening = false;
  micBtn?.addEventListener("click", () => {
    if (!window.isSecureContext) { setStatus("Voice input requires HTTPS or localhost."); return; }
    if (!SpeechRec) { setStatus("Voice input is not supported in this browser."); return; }
    if (listening && rec) { rec.stop(); return; }
    const baseText = (promptEl?.value || "").trim();
    rec = new SpeechRec();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = true;
    rec.onstart = () => { listening = true; micBtn.classList.add("listening"); setStatus("Listening..."); };
    rec.onresult = (ev) => {
      let transcript = "";
      for (let i = 0; i < ev.results.length; i += 1) transcript += ev.results[i][0].transcript;
      if (promptEl) { promptEl.value = baseText ? `${baseText} ${transcript.trim()}` : transcript.trim(); autoResizeTextarea(); }
    };
    rec.onerror = (ev) => {
      const code = ev?.error || "error";
      setStatus(code === "not-allowed" ? "Microphone permission denied." : code === "no-speech" ? "No speech detected." : `Voice error (${code}).`);
    };
    rec.onend = () => {
      listening = false;
      rec = null;
      micBtn.classList.remove("listening");
      if (statusEl?.textContent === "Listening...") setStatus("");
    };
    try { rec.start(); } catch (_) { listening = false; micBtn.classList.remove("listening"); setStatus("Could not start microphone."); }
  });

  state.chats = loadChats();
  if (state.chats.length > 0) {
    state.activeChatId = state.chats[0].id;
    state.history = Array.isArray(state.chats[0].history) ? state.chats[0].history.slice() : [];
    renderMessages();
  }
  renderHistoryList();
  autoResizeTextarea();
  syncSendButton();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp, { once: true });
} else {
  initApp();
}
