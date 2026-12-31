import { isSafeImageSrc, sanitizeMarkdown } from "./markdown.js";

const BACKEND_URL = "https://llumen-ai.onrender.com";
const SESSION_CHATS_KEY = "llumen_tab_chats_v1";
const THEME_STORAGE_KEY = "llumen_theme";
const PROFILE_STORAGE_KEY = "llumen_profile_state_v1";
const MAX_STORED_CHATS = 20;
const MAX_HISTORY_TURNS = 24;
const MAX_MESSAGE_CHARS = 8000;
const MAX_DOCUMENT_CONTEXT_CHARS = 30000;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_DATA_URL_CHARS = 3_500_000;
const ATTACH_TIMEOUT_MS = 30000;
const CHAT_TIMEOUT_MS = 90000;
const COLD_START_HINT_MS = 4500;

const INTRO_SNU_COORDS = { lat: 22.5816, lon: 88.4589 };

const COPY_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const CHECK_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
const RETRY_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`;
const SHARE_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"/><polyline points="7 9 12 4 17 9"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>`;
const SEND_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21.4 3.2a1.2 1.2 0 0 1 1.4 1.4L17.9 20.6a1.2 1.2 0 0 1-2.2.2l-3.6-6.9-6.9-3.6a1.2 1.2 0 0 1 .2-2.2L21.4 3.2Z" fill="currentColor" /><path d="M21.6 3.4 11.4 13.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>`;
const STOP_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2.5" /></svg>`;
const PDF_ICON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;

const SHOWCASE_TABS = {
  rss: { tag: "01 / Live News & RSS", title: "Current headlines without stale memory", copy: "Combines Google News RSS, optional Jina Reader excerpts, and Wikipedia summaries grounded to the current date." },
  links: { tag: "02 / Verified Links", title: "Clickable sources with strict sanitization", copy: "Formats reference URLs as safe Markdown links and auto-links bare https:// addresses outside code blocks." },
  vision: { tag: "03 / PDF & Vision", title: "Analyze documents and images in context", copy: "Attach PDFs for grounded Q&A or upload images for vision responses with clean chip controls." },
  maps: { tag: "04 / Map Previews", title: "Embedded Leaflet cards for place queries", copy: "Uses Nominatim with optional Geoapify fallback to render a compact map and OpenStreetMap link." },
  voice: { tag: "05 / Voice Input", title: "Dictate prompts hands-free", copy: "Built-in speech recognition fills the composer directly so you can ask and iterate faster." },
};

const htmlEl = document.documentElement;
const introViewEl = document.getElementById("intro-view");
const heroCanvas = document.getElementById("hero-webgl");
const chatShellEl = document.getElementById("chat-shell");
const introThemeBtn = document.getElementById("intro-theme-toggle");
const introThemeIcon = document.getElementById("intro-theme-icon");
const introPromptForm = document.getElementById("intro-prompt-form");
const introPromptInput = document.getElementById("intro-prompt-input");
const carouselTagEl = document.getElementById("carousel-tag");
const carouselTitleEl = document.getElementById("carousel-title");
const carouselCopyEl = document.getElementById("carousel-copy");
const backToIntroBtn = document.getElementById("back-to-intro-btn");
const incognitoBtn = document.getElementById("incognito-toggle-btn");
const incognitoStateEl = document.getElementById("incognito-state");
const exportBtn = document.getElementById("export-btn");
const exportSubmenuEl = document.getElementById("export-submenu");
const exportPdfBtn = document.getElementById("export-pdf-btn");
const exportTxtBtn = document.getElementById("export-txt-btn");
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

/* Profile UI refs */
const profileAnchorEl = document.querySelector(".profile-anchor");
const profileTriggerBtn = document.getElementById("profile-trigger-btn");
const profilePopoverEl = document.getElementById("profile-popover");
const profileAvatarInitialsEl = document.getElementById("profile-avatar-initials");
const profilePopAvatarEl = document.getElementById("profile-pop-avatar");
const profilePopNameEl = document.getElementById("profile-pop-name");
const profilePopEmailEl = document.getElementById("profile-pop-email");
const profileAccountsListEl = document.getElementById("profile-accounts-list");
const profileAddFormEl = document.getElementById("profile-add-form");
const profileEmailInputEl = document.getElementById("profile-email-input");
const profileEmailSubmitEl = document.getElementById("profile-email-submit");
const profileAddBtn = document.getElementById("profile-add-btn");
const profileAuthBtn = document.getElementById("profile-auth-btn");
const profileAuthLabelEl = document.getElementById("profile-auth-label");

const DEFAULT_PROFILE_STATE = {
  signedIn: true,
  activeEmail: "llumenai06@gmail.com",
  accounts: [
    { name: "FUZZY KERNEL", email: "llumenai06@gmail.com" },
  ],
};

const loadProfileState = () => {
  try {
    const raw = JSON.parse(sessionStorage.getItem(PROFILE_STORAGE_KEY) || "null");
    if (!raw || !Array.isArray(raw.accounts)) return { ...DEFAULT_PROFILE_STATE, accounts: [...DEFAULT_PROFILE_STATE.accounts] };
    const accounts = raw.accounts
      .filter((a) => a && typeof a.email === "string" && a.email.includes("@"))
      .slice(0, 6)
      .map((a) => ({
        name: typeof a.name === "string" && a.name.trim() ? a.name.trim().slice(0, 48) : a.email.split("@")[0],
        email: a.email.trim().toLowerCase().slice(0, 120),
      }));
    if (!accounts.length) return { ...DEFAULT_PROFILE_STATE, accounts: [...DEFAULT_PROFILE_STATE.accounts] };
    const activeEmail = typeof raw.activeEmail === "string" && accounts.some((a) => a.email === raw.activeEmail.toLowerCase())
      ? raw.activeEmail.toLowerCase()
      : accounts[0].email;
    return { signedIn: Boolean(raw.signedIn), activeEmail, accounts };
  } catch (_) {
    return { ...DEFAULT_PROFILE_STATE, accounts: [...DEFAULT_PROFILE_STATE.accounts] };
  }
};

const saveProfileState = (profile) => {
  try { sessionStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile)); } catch (_) {}
};

const initialsFromEmail = (email, name = "") => {
  const src = (name || email || "U").trim();
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase() || "U";
};

const state = {
  activeChatId: `chat_${Date.now()}`,
  activeRequestChatId: null,
  activePendingRow: null,
  chats: [],
  history: [],
  incognito: false,
  profile: loadProfileState(),
  profileAddMode: "add",
  documentContext: "",
  pdfAttached: false,
  pdfName: "",
  pendingImageDataUrl: null,
  pendingImageName: "",
  isGenerating: false,
  activeAbort: null,
  lastFailedSubmission: null,
};

const activeMaps = new Set();
let introMap = null;
let revealObserver = null;
let scrollTicking = false;
let webglStopFn = null;

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let listening = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const sanitizeSources = (rawSources) => {
  if (!Array.isArray(rawSources)) return [];
  const out = [], seen = new Set();
  for (const s of rawSources) {
    if (!s || typeof s !== "object") continue;
    const url = typeof s.url === "string" ? s.url.trim() : "";
    if (!/^https:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({ title: typeof s.title === "string" && s.title.trim() ? s.title.trim().slice(0, 120) : url, url });
    if (out.length >= 5) break;
  }
  return out;
};

const sanitizeMeta = (rawMeta) => {
  if (!rawMeta || typeof rawMeta !== "object") return null;
  return {
    grounded: Boolean(rawMeta.grounded),
    pdf: Boolean(rawMeta.pdf),
    image: Boolean(rawMeta.image),
    geocoded: Boolean(rawMeta.geocoded),
    image_gen: Boolean(rawMeta.image_gen),
  };
};

const sanitizeGeneratedImageUrl = (url) => {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (!isSafeImageSrc(trimmed, { allowBlob: false })) return null;
  return trimmed;
};

const attachTileFallback = (layer, onFallback) => {
  let errors = 0;
  layer.on("tileerror", () => { errors += 1; if (errors >= 3) onFallback(); });
};

const initIntroMap = () => {
  const el = document.getElementById("intro-snu-map");
  const fallbackEl = document.getElementById("intro-snu-fallback");
  if (!el || !window.L || introMap) return;
  if (fallbackEl) fallbackEl.hidden = true;
  el.hidden = false;
  try {
    introMap = window.L.map(el, { center: [INTRO_SNU_COORDS.lat, INTRO_SNU_COORDS.lon], zoom: 15, zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, tap: false });
    const tiles = window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 });
    attachTileFallback(tiles, () => { el.hidden = true; if (fallbackEl) fallbackEl.hidden = false; });
    tiles.addTo(introMap);
    window.L.marker([INTRO_SNU_COORDS.lat, INTRO_SNU_COORDS.lon]).addTo(introMap);
    setTimeout(() => { try { introMap?.invalidateSize(); } catch (_) {} }, 80);
  } catch (_) { el.hidden = true; if (fallbackEl) fallbackEl.hidden = false; }
};

const destroyIntroMap = () => { if (introMap) { try { introMap.remove(); } catch (_) {} introMap = null; } };
const refreshAllMaps = () => { try { introMap?.invalidateSize(); } catch (_) {} for (const m of activeMaps) { try { m.invalidateSize(); } catch (_) {} } };

const initHeroWebGL = () => {
  if (!heroCanvas || webglStopFn || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const gl = heroCanvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) return;
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = compile(gl.VERTEX_SHADER, `attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`);
  const fs = compile(gl.FRAGMENT_SHADER, `precision mediump float; uniform vec2 u_res; uniform float u_time; uniform vec2 u_mouse; uniform float u_dark; void main() { vec2 uv = gl_FragCoord.xy / u_res.xy; vec2 p = uv - 0.5; p.x *= u_res.x / max(u_res.y, 1.0); float d = length(p - (u_mouse - 0.5) * vec2(0.35, -0.35)); float wave = sin(d * 10.0 - u_time * 1.1) * 0.5 + 0.5; float ring = smoothstep(0.62, 0.0, d) * wave; vec3 shade = u_dark > 0.5 ? vec3(0.85,0.85,0.88) : vec3(0.16,0.16,0.18); gl_FragColor = vec4(shade, ring * (u_dark > 0.5 ? 0.18 : 0.12)); }`);
  if (!vs || !fs) return;
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a_pos"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uRes = gl.getUniformLocation(prog, "u_res"), uTime = gl.getUniformLocation(prog, "u_time"), uMouse = gl.getUniformLocation(prog, "u_mouse"), uDark = gl.getUniformLocation(prog, "u_dark");
  let mx = 0.65, my = 0.35, rafId = 0, running = true;
  const resize = () => { const dpr = Math.min(window.devicePixelRatio || 1, 1.5); heroCanvas.width = Math.round((heroCanvas.clientWidth || 1) * dpr); heroCanvas.height = Math.round((heroCanvas.clientHeight || 1) * dpr); gl.viewport(0, 0, heroCanvas.width, heroCanvas.height); };
  const onMove = (e) => { const r = heroCanvas.getBoundingClientRect(); if (r.width && r.height) { mx = (e.clientX - r.left) / r.width; my = (e.clientY - r.top) / r.height; } };
  window.addEventListener("resize", resize); window.addEventListener("pointermove", onMove, { passive: true }); resize();
  const render = (t) => { if (!running) return; gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(uRes, heroCanvas.width, heroCanvas.height); gl.uniform1f(uTime, t * 0.001); gl.uniform2f(uMouse, mx, my); gl.uniform1f(uDark, htmlEl.classList.contains("dark-mode") ? 1.0 : 0.0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); rafId = requestAnimationFrame(render); };
  rafId = requestAnimationFrame(render);
  webglStopFn = () => { running = false; cancelAnimationFrame(rafId); window.removeEventListener("resize", resize); window.removeEventListener("pointermove", onMove); webglStopFn = null; };
};

const updateScrollMotion = () => {
  scrollTicking = false;
  if (introViewEl?.hidden || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const y = window.scrollY || 0;
  document.querySelectorAll("[data-scroll-shift]").forEach((el) => {
    const speed = Number(el.getAttribute("data-scroll-shift")) || 0;
    el.style.transform = `translate3d(0, ${Math.max(-36, Math.min(36, y * speed * -0.15)).toFixed(1)}px, 0)`;
  });
};
window.addEventListener("scroll", () => { if (!scrollTicking) { scrollTicking = true; requestAnimationFrame(updateScrollMotion); } }, { passive: true });
window.addEventListener("resize", refreshAllMaps, { passive: true });

const initScrollReveals = () => {
  const items = document.querySelectorAll("[data-reveal]");
  if (!items.length) return;
  if (revealObserver) revealObserver.disconnect();
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }
  revealObserver = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((entry, i) => {
      entry.target.style.setProperty("--reveal-delay", `${Math.min(i * 70, 280)}ms`);
      entry.target.classList.add("is-visible");
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -4% 0px" });
  items.forEach((el) => { el.classList.add("is-visible"); revealObserver.observe(el); });
};

const showView = (viewName) => {
  const isChat = viewName === "chat";
  if (introViewEl) introViewEl.hidden = isChat;
  if (chatShellEl) chatShellEl.hidden = !isChat;
  if (isChat) {
    if (webglStopFn) webglStopFn();
    htmlEl.classList.toggle("incognito-mode", state.incognito);
    destroyIntroMap(); setMenuOpen(false); setProfileOpen(false); autoResizeTextarea();
    messagesEl.scrollTop = messagesEl.scrollHeight;
    setTimeout(refreshAllMaps, 80); promptEl?.focus({ preventScroll: true });
  } else {
    htmlEl.classList.remove("incognito-mode");
    window.scrollTo({ top: 0, behavior: "auto" });
    initHeroWebGL(); initIntroMap(); initScrollReveals(); updateScrollMotion();
    setTimeout(refreshAllMaps, 100);
  }
};

const wakeBackend = () => { fetch(`${BACKEND_URL}/health`, { method: "GET", mode: "cors" }).catch(() => {}); };
const destroyActiveMaps = () => { for (const m of activeMaps) { try { m.remove(); } catch (_) {} } activeMaps.clear(); };

const sanitizeLocation = (loc) => {
  if (!loc || typeof loc !== "object") return null;
  const lat = Number(loc.lat), lon = Number(loc.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const name = typeof loc.name === "string" && loc.name.trim() ? loc.name.trim().slice(0, 220) : `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  const fallbackUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}`;
  const osmUrl = typeof loc.osm_url === "string" && /^https:\/\/www\.openstreetmap\.org\//i.test(loc.osm_url.trim()) ? loc.osm_url.trim() : fallbackUrl;
  return { name, lat, lon, osm_url: osmUrl };
};

const stopSpeechRecognition = () => {
  if (rec && listening) { try { rec.stop(); } catch (_) {} }
  listening = false; rec = null;
  if (micBtn) { micBtn.classList.remove("listening"); micBtn.setAttribute("aria-pressed", "false"); }
};

const isBoundedSafeImageSrc = (src, { allowBlob = true } = {}) => typeof src === "string" && src.length <= MAX_IMAGE_DATA_URL_CHARS && isSafeImageSrc(src, { allowBlob });
const deriveChatTitle = (history) => { const u = history.find((m) => m.role === "user"); if (!u) return "New chat"; const c = String(u.content || "").replace(/\s+/g, " ").trim(); return c.length > 34 ? `${c.slice(0, 34)}…` : (c || "New chat"); };

const sanitizeHistoryEntry = (entry, { persistSafe = true } = {}) => {
  if (!entry || typeof entry !== "object") return null;
  const role = entry.role === "user" || entry.role === "assistant" ? entry.role : null;
  if (!role || typeof entry.content !== "string") return null;
  const safeImage = role === "user" && typeof entry.imageDataUrl === "string" && isBoundedSafeImageSrc(entry.imageDataUrl, { allowBlob: !persistSafe }) ? entry.imageDataUrl : null;
  const safeLocation = role === "assistant" ? sanitizeLocation(entry.location) : null;
  const safeSources = role === "assistant" ? sanitizeSources(entry.sources) : [];
  const safeMeta = role === "assistant" ? sanitizeMeta(entry.meta) : null;
  const safeGenImageUrl = role === "assistant" ? sanitizeGeneratedImageUrl(entry.imageUrl) : null;
  return {
    role,
    content: entry.content.slice(0, MAX_MESSAGE_CHARS * 4),
    ...(safeImage ? { imageDataUrl: safeImage } : {}),
    ...(safeLocation ? { location: safeLocation } : {}),
    ...(safeSources.length ? { sources: safeSources } : {}),
    ...(safeMeta ? { meta: safeMeta } : {}),
    ...(safeGenImageUrl ? { imageUrl: safeGenImageUrl } : {}),
  };
};

const sanitizeChatRecord = (chat) => {
  if (!chat || typeof chat !== "object") return null;
  const history = Array.isArray(chat.history) ? chat.history.map((m) => sanitizeHistoryEntry(m, { persistSafe: true })).filter(Boolean).slice(-MAX_HISTORY_TURNS * 2) : [];
  if (!history.length) return null;
  return {
    id: typeof chat.id === "string" && chat.id.trim() ? chat.id.slice(0, 80) : `chat_${Date.now()}`,
    title: typeof chat.title === "string" && chat.title.trim() ? chat.title.trim().slice(0, 60) : deriveChatTitle(history),
    updatedAt: Number.isFinite(Number(chat.updatedAt)) ? Number(chat.updatedAt) : Date.now(),
    history,
  };
};

const buildBoundedPayloadHistory = (history) => history.slice(-MAX_HISTORY_TURNS).map((m) => ({ role: m.role, content: String(m.content || "").slice(0, MAX_MESSAGE_CHARS) }));
const autoResizeTextarea = () => { promptEl.style.height = "auto"; promptEl.style.height = `${Math.min(promptEl.scrollHeight, 160)}px`; };

const copyTextFallback = async (text) => {
  if (navigator.clipboard && window.isSecureContext) { try { await navigator.clipboard.writeText(text); return true; } catch (_) {} }
  const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;";
  document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, ta.value.length);
  let ok = false; try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
  document.body.removeChild(ta); return ok;
};

const renderMarkdownInto = (container, markdownText) => {
  const safeContent = sanitizeMarkdown(markdownText, { copyIconSvg: COPY_ICON_SVG, checkIconSvg: CHECK_ICON_SVG, onCopyCode: copyTextFallback });
  container.replaceChildren(...safeContent.childNodes);
};

const assertMarkdownDeps = () => {
  const missing = [!window.marked && "marked", !window.DOMPurify && "DOMPurify"].filter(Boolean);
  if (missing.length) statusEl.textContent = `Warning: ${missing.join(" & ")} failed to load; using safe plain-text fallback.`;
};

const loadSessionChats = () => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(SESSION_CHATS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.map(sanitizeChatRecord).filter(Boolean).slice(0, MAX_STORED_CHATS) : [];
  } catch (_) { return []; }
};

const stripImagesFromChats = (list) => list.map((chat) => ({ ...chat, history: chat.history.map(({ imageDataUrl, ...rest }) => rest) }));

const saveSessionChats = () => {
  if (state.incognito) return;
  try {
    let list = state.chats.slice(0, MAX_STORED_CHATS), stripped = false;
    while (list.length > 0) {
      try { sessionStorage.setItem(SESSION_CHATS_KEY, JSON.stringify(list)); return; }
      catch (err) {
        if (err?.name === "QuotaExceededError") { if (!stripped) { list = stripImagesFromChats(list); stripped = true; } else list = list.slice(0, -1); }
        else return;
      }
    }
    sessionStorage.removeItem(SESSION_CHATS_KEY);
  } catch (_) {}
};

const syncCurrentChatToSession = () => {
  if (state.incognito) return;
  const snapshot = state.history.map((m) => sanitizeHistoryEntry(m, { persistSafe: true })).filter(Boolean);
  if (!snapshot.length) { state.chats = state.chats.filter((c) => c.id !== state.activeChatId); saveSessionChats(); renderHistoryList(); return; }
  const idx = state.chats.findIndex((c) => c.id === state.activeChatId);
  const entry = { id: state.activeChatId, title: deriveChatTitle(snapshot), updatedAt: Date.now(), history: snapshot };
  if (idx >= 0) state.chats[idx] = entry; else state.chats.unshift(entry);
  state.chats.sort((a, b) => b.updatedAt - a.updatedAt);
  saveSessionChats(); renderHistoryList();
};

const clearAttachmentsState = () => { state.documentContext = ""; state.pdfAttached = false; state.pdfName = ""; state.pendingImageDataUrl = null; state.pendingImageName = ""; renderAttachments(); };

const setExportSubmenuOpen = (open) => {
  if (!exportSubmenuEl || !exportBtn) return;
  exportSubmenuEl.hidden = !open;
  exportBtn.setAttribute("aria-expanded", String(open));
};

const setMenuOpen = (open) => {
  if (!menuPopover || !menuToggle) return;
  if (!open) setExportSubmenuOpen(false);
  menuPopover.hidden = !open; menuPopover.style.display = open ? "" : "none"; menuPopover.style.pointerEvents = open ? "auto" : "none";
  menuToggle.setAttribute("aria-expanded", String(open));
};

const setProfileOpen = (open) => {
  if (!profilePopoverEl || !profileTriggerBtn) return;
  profilePopoverEl.hidden = !open;
  profileTriggerBtn.setAttribute("aria-expanded", String(open));
  if (!open && profileAddFormEl) profileAddFormEl.hidden = true;
};

const renderProfileUI = () => {
  const { signedIn, activeEmail, accounts } = state.profile;
  const activeAccount = accounts.find((a) => a.email === activeEmail) || accounts[0] || { name: "Guest", email: "" };
  const initials = signedIn ? initialsFromEmail(activeAccount.email, activeAccount.name) : "IN";

  if (profileAvatarInitialsEl) profileAvatarInitialsEl.textContent = initials;
  if (profilePopAvatarEl) profilePopAvatarEl.textContent = initials;
  if (profilePopNameEl) profilePopNameEl.textContent = signedIn ? activeAccount.name : "Signed out";
  if (profilePopEmailEl) profilePopEmailEl.textContent = signedIn ? activeAccount.email : "Tap Sign in to link email";
  if (profileAuthLabelEl) profileAuthLabelEl.textContent = signedIn ? "Sign out" : "Sign in";

  if (profileAccountsListEl) {
    profileAccountsListEl.replaceChildren();
    const otherAccounts = signedIn ? accounts.filter((a) => a.email !== activeAccount.email) : accounts;
    for (const acc of otherAccounts) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "profile-account-row";
      const av = document.createElement("span");
      av.className = "profile-account-avatar";
      av.textContent = initialsFromEmail(acc.email, acc.name);
      const em = document.createElement("span");
      em.className = "profile-account-email";
      em.textContent = acc.email;
      btn.append(av, em);
      btn.addEventListener("click", () => {
        state.profile.signedIn = true;
        state.profile.activeEmail = acc.email;
        saveProfileState(state.profile);
        renderProfileUI();
        statusEl.textContent = `Switched to ${acc.email}`;
      });
      profileAccountsListEl.appendChild(btn);
    }
  }
};

const setIncognitoMode = (enabled) => {
  state.incognito = Boolean(enabled);
  htmlEl.classList.toggle("incognito-mode", state.incognito && !chatShellEl?.hidden);
  chatShellEl?.classList.toggle("is-incognito", state.incognito);
  incognitoBtn?.setAttribute("aria-pressed", String(state.incognito));
  if (incognitoStateEl) incognitoStateEl.textContent = state.incognito ? "ON" : "OFF";

  if (state.activeAbort) state.activeAbort.abort();
  stopSpeechRecognition();
  state.activeRequestChatId = state.activePendingRow = state.lastFailedSubmission = null;
  state.activeChatId = `chat_${Date.now()}`;
  state.history = [];
  clearAttachmentsState();
  renderMessages();
  renderHistoryList();
  statusEl.textContent = state.incognito
    ? "Incognito chat active — local history is not saved."
    : "Exited incognito chat.";
};

const renderHistoryList = () => {
  historyListEl.replaceChildren();
  if (state.incognito) {
    const e = document.createElement("div");
    e.className = "history-empty";
    e.textContent = "History paused in incognito.";
    historyListEl.appendChild(e);
    return;
  }
  if (!state.chats.length) { const e = document.createElement("div"); e.className = "history-empty"; e.textContent = "No chats yet in this tab."; historyListEl.appendChild(e); return; }
  for (const chat of state.chats) {
    const row = document.createElement("div"); row.className = `history-row${chat.id === state.activeChatId ? " active" : ""}`;
    const openBtn = document.createElement("button"); openBtn.type = "button"; openBtn.className = "history-open-btn"; openBtn.textContent = chat.title || "New chat";
    openBtn.addEventListener("click", () => {
      if (state.activeAbort) state.activeAbort.abort(); stopSpeechRecognition();
      state.activeRequestChatId = null; state.activePendingRow = null; state.activeChatId = chat.id;
      state.history = (chat.history || []).map((m) => sanitizeHistoryEntry(m, { persistSafe: false })).filter(Boolean);
      clearAttachmentsState(); statusEl.textContent = ""; renderMessages(); renderHistoryList(); setMenuOpen(false);
    });
    const delBtn = document.createElement("button"); delBtn.type = "button"; delBtn.className = "history-del-btn"; delBtn.textContent = "×";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation(); state.chats = state.chats.filter((c) => c.id !== chat.id); saveSessionChats();
      if (state.activeChatId === chat.id) {
        if (state.activeAbort) state.activeAbort.abort(); stopSpeechRecognition();
        state.activeRequestChatId = null; state.activePendingRow = null; state.activeChatId = `chat_${Date.now()}`; state.history = [];
        clearAttachmentsState(); statusEl.textContent = ""; renderMessages();
      }
      renderHistoryList();
    });
    row.append(openBtn, delBtn); historyListEl.appendChild(row);
  }
};

const syncSendButtonState = () => {
  sendBtn.type = state.isGenerating ? "button" : "submit";
  sendBtn.classList.toggle("stopping", state.isGenerating);
  sendBtn.setAttribute("aria-label", state.isGenerating ? "Stop generating" : "Send");
  sendBtn.innerHTML = state.isGenerating ? STOP_ICON_SVG : SEND_ICON_SVG;
};

const renderAttachments = () => {
  attachmentBarEl.replaceChildren();
  const chips = [];
  if (state.pdfAttached || state.documentContext) chips.push({ kind: "PDF", name: state.pdfName || "Attached PDF", imageDataUrl: null, onRemove: () => { state.documentContext = ""; state.pdfAttached = false; state.pdfName = ""; statusEl.textContent = ""; renderAttachments(); } });
  if (state.pendingImageDataUrl && isBoundedSafeImageSrc(state.pendingImageDataUrl)) chips.push({ kind: "IMAGE", name: state.pendingImageName || "Attached image", imageDataUrl: state.pendingImageDataUrl, onRemove: () => { state.pendingImageDataUrl = null; state.pendingImageName = ""; statusEl.textContent = ""; renderAttachments(); } });
  attachmentBarEl.hidden = chips.length === 0;
  for (const c of chips) {
    const chip = document.createElement("div"); chip.className = "attachment-chip";
    if (c.imageDataUrl) { const thumb = document.createElement("img"); thumb.className = "attachment-thumb"; thumb.src = c.imageDataUrl; thumb.alt = c.name; chip.appendChild(thumb); }
    else if (c.kind === "PDF") { const i = document.createElement("span"); i.className = "attachment-doc-icon"; i.innerHTML = PDF_ICON_SVG; chip.appendChild(i); }
    const kind = document.createElement("span"); kind.className = "attachment-kind"; kind.textContent = c.kind;
    const name = document.createElement("span"); name.className = "attachment-name"; name.textContent = c.name;
    const rm = document.createElement("button"); rm.type = "button"; rm.className = "attachment-remove"; rm.textContent = "×"; rm.addEventListener("click", c.onRemove);
    chip.append(kind, name, rm); attachmentBarEl.appendChild(chip);
  }
};

const syncShareVisibility = () => { shareBtn.hidden = state.history.length === 0; };

const setTheme = (dark) => {
  htmlEl.classList.toggle("dark-mode", dark);
  const icon = dark ? "☀️" : "🌙";
  if (themeIcon) themeIcon.textContent = icon;
  if (introThemeIcon) introThemeIcon.textContent = icon;
  if (themeLabel) themeLabel.textContent = dark ? "Light mode" : "Dark mode";
  try { localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light"); } catch (_) {}
};

const buildCopyButton = (content) => {
  const copyBtn = document.createElement("button");
  copyBtn.type = "button"; copyBtn.className = "copy-mini"; copyBtn.setAttribute("aria-label", "Copy answer"); copyBtn.title = "Copy"; copyBtn.innerHTML = COPY_ICON_SVG;
  copyBtn.addEventListener("click", async () => {
    if (await copyTextFallback(content)) {
      copyBtn.classList.add("copied"); copyBtn.innerHTML = CHECK_ICON_SVG;
      setTimeout(() => { copyBtn.classList.remove("copied"); copyBtn.innerHTML = COPY_ICON_SVG; }, 1600);
    }
  });
  return copyBtn;
};

const findPrecedingUserTurn = (assistantIndex) => {
  if (typeof assistantIndex !== "number" || assistantIndex <= 0) return null;
  for (let i = assistantIndex - 1; i >= 0; i -= 1) {
    if (state.history[i]?.role === "user") return state.history[i];
  }
  return null;
};

const resendPromptDirect = (userTurn) => {
  if (!userTurn || state.isGenerating) return;
  if (userTurn.imageDataUrl && isBoundedSafeImageSrc(userTurn.imageDataUrl)) {
    state.pendingImageDataUrl = userTurn.imageDataUrl;
    state.pendingImageName = "Attached image";
    renderAttachments();
  }
  promptEl.value = userTurn.content;
  autoResizeTextarea();
  formEl.requestSubmit();
};

const shareSingleExchange = async (userTurn, assistantContent) => {
  const parts = [];
  if (userTurn?.content) parts.push(`You: ${userTurn.content}`);
  parts.push(`LLUMEN AI: ${assistantContent}`);
  const payloadText = parts.join("\n\n");
  if (navigator.share) {
    try { await navigator.share({ title: "LLUMEN AI Response", text: payloadText }); return; }
    catch (err) { if (err?.name === "AbortError") return; }
  }
  const ok = await copyTextFallback(payloadText);
  statusEl.textContent = ok ? "Response & question copied." : "Unable to share.";
};

const buildAssistantActionsBar = (content, getHistoryIndex) => {
  const bar = document.createElement("div");
  bar.className = "msg-actions";

  const copyBtn = buildCopyButton(content);

  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.className = "msg-action-btn msg-retry-btn";
  retryBtn.setAttribute("aria-label", "Retry answer");
  retryBtn.setAttribute("title", "Retry");
  retryBtn.innerHTML = RETRY_ICON_SVG;
  retryBtn.addEventListener("click", () => {
    const priorUser = findPrecedingUserTurn(getHistoryIndex());
    if (!priorUser) { statusEl.textContent = "No prior question found to retry."; return; }
    resendPromptDirect(priorUser);
  });

  const shareTurnBtn = document.createElement("button");
  shareTurnBtn.type = "button";
  shareTurnBtn.className = "msg-action-btn msg-share-btn";
  shareTurnBtn.setAttribute("aria-label", "Share answer and question");
  shareTurnBtn.setAttribute("title", "Share");
  shareTurnBtn.innerHTML = SHARE_ICON_SVG;
  shareTurnBtn.addEventListener("click", async () => {
    const priorUser = findPrecedingUserTurn(getHistoryIndex());
    await shareSingleExchange(priorUser, content);
  });

  bar.append(copyBtn, retryBtn, shareTurnBtn);
  return bar;
};

const buildRoutingStrip = (meta) => {
  const m = sanitizeMeta(meta); if (!m) return null;
  const labels = [
    m.image_gen && "Image Gen",
    m.grounded && "Live web",
    m.pdf && "PDF",
    m.image && "Image",
    m.geocoded && "Map",
  ].filter(Boolean);
  if (!labels.length) return null;
  const strip = document.createElement("div"); strip.className = "routing-strip";
  for (const label of labels) { const b = document.createElement("span"); b.className = "routing-badge"; b.textContent = label; strip.appendChild(b); }
  return strip;
};

const buildGeneratedImageCard = (imageUrl) => {
  const safeUrl = sanitizeGeneratedImageUrl(imageUrl);
  if (!safeUrl) return null;
  const card = document.createElement("div");
  card.className = "gen-image-card";
  const statusNote = document.createElement("div");
  statusNote.className = "gen-image-status";
  statusNote.textContent = "Rendering image…";
  const img = document.createElement("img");
  img.className = "gen-image-preview is-loading";
  img.alt = "Generated by LLUMEN AI";
  img.loading = "eager";
  img.decoding = "async";
  img.referrerPolicy = "no-referrer";
  img.src = safeUrl;
  img.addEventListener("load", () => { img.classList.remove("is-loading"); statusNote.remove(); }, { once: true });
  img.addEventListener("error", () => { statusNote.textContent = "Pollinations rate-limited or unavailable. Tap Retry."; img.remove(); }, { once: true });

  const actions = document.createElement("div");
  actions.className = "gen-image-actions";
  const link = document.createElement("a");
  link.className = "source-chip";
  link.href = safeUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Open full image ↗";
  actions.appendChild(link);

  card.append(statusNote, img, actions);
  return card;
};

const buildSourceChips = (sources) => {
  const list = sanitizeSources(sources); if (!list.length) return null;
  const wrap = document.createElement("div"); wrap.className = "source-chips";
  for (const s of list) { const a = document.createElement("a"); a.className = "source-chip"; a.href = s.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = `${s.title} ↗`; wrap.appendChild(a); }
  return wrap;
};

const buildLocationCard = (rawLocation) => {
  const loc = sanitizeLocation(rawLocation); if (!loc) return null;
  const card = document.createElement("div"); card.className = "map-card";
  const header = document.createElement("div"); header.className = "map-card-header";
  const titleEl = document.createElement("div"); titleEl.className = "map-card-title"; titleEl.textContent = loc.name;
  const coordsEl = document.createElement("div"); coordsEl.className = "map-card-coords"; coordsEl.textContent = `${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)}`;
  header.append(titleEl, coordsEl);
  const mapCanvas = document.createElement("div"); mapCanvas.className = "map-canvas";
  const fallback = document.createElement("div"); fallback.className = "map-fallback"; fallback.hidden = true;
  fallback.innerHTML = `<span>${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)} · Tiles unavailable</span><a href="${loc.osm_url}" target="_blank" rel="noopener noreferrer">Open in OpenStreetMap ↗</a>`;
  const footer = document.createElement("div"); footer.className = "map-card-footer";
  footer.innerHTML = `<a href="${loc.osm_url}" target="_blank" rel="noopener noreferrer">Open in OpenStreetMap ↗</a>`;
  card.append(header, mapCanvas, fallback, footer);
  requestAnimationFrame(() => {
    if (!window.L || !mapCanvas.isConnected) return;
    try {
      const map = window.L.map(mapCanvas, { zoomControl: false, attributionControl: false, scrollWheelZoom: false }).setView([loc.lat, loc.lon], 14);
      const tiles = window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 });
      attachTileFallback(tiles, () => { mapCanvas.hidden = true; fallback.hidden = false; });
      tiles.addTo(map); window.L.marker([loc.lat, loc.lon]).addTo(map); activeMaps.add(map);
      setTimeout(() => { try { map.invalidateSize(); } catch (_) {} }, 60);
    } catch (_) { mapCanvas.hidden = true; fallback.hidden = false; }
  });
  return card;
};

const appendUserRow = (content, imageDataUrl = null) => {
  const row = document.createElement("div"); row.className = "row user";
  if (imageDataUrl && isBoundedSafeImageSrc(imageDataUrl)) { const img = document.createElement("img"); img.className = "msg-image"; img.src = imageDataUrl; img.alt = "Attached image"; row.appendChild(img); }
  const textDiv = document.createElement("div"); textDiv.className = "msg-text"; textDiv.textContent = content; row.appendChild(textDiv);
  messagesEl.appendChild(row); messagesEl.scrollTop = messagesEl.scrollHeight;
};

const createAssistantRow = (initialText = "", { withSkeleton = false, initialLabel = "Thinking", location = null, sources = [], meta = null, imageUrl = null, historyIndex = null } = {}) => {
  const row = document.createElement("div"); row.className = "row assistant";
  let thinkingWrap = null, labelTextEl = null, stack = null;
  if (withSkeleton) {
    thinkingWrap = document.createElement("div"); thinkingWrap.className = "thinking-wrap";
    const label = document.createElement("div"); label.className = "thinking-label";
    labelTextEl = document.createElement("span"); labelTextEl.textContent = initialLabel;
    const dots = document.createElement("span"); dots.className = "thinking-dots";
    label.append(labelTextEl, dots);
    stack = document.createElement("div"); stack.className = "skeleton-stack";
    stack.innerHTML = `<div class="skeleton-line w-92"></div><div class="skeleton-line w-78"></div><div class="skeleton-line w-54"></div>`;
    thinkingWrap.append(label, stack); row.appendChild(thinkingWrap);
  }
  let routingEl = buildRoutingStrip(meta); if (routingEl) row.appendChild(routingEl);
  const textDiv = document.createElement("div"); textDiv.className = "msg-text";
  if (initialText) renderMarkdownInto(textDiv, initialText);
  row.appendChild(textDiv);
  let imageCardEl = buildGeneratedImageCard(imageUrl); if (imageCardEl) row.appendChild(imageCardEl);
  let sourcesEl = buildSourceChips(sources); if (sourcesEl) row.appendChild(sourcesEl);
  let mapEl = null;
  const attachLocation = (loc) => {
    if (mapEl) return;
    const card = buildLocationCard(loc); if (!card) return;
    mapEl = card;
    const actionsBar = row.querySelector(".msg-actions");
    if (actionsBar) row.insertBefore(card, actionsBar); else row.appendChild(card);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  };
  if (location) attachLocation(location);
  messagesEl.appendChild(row); messagesEl.scrollTop = messagesEl.scrollHeight;

  return {
    row,
    setThinkingLabel(text) { if (labelTextEl) labelTextEl.textContent = text; },
    setPartial(text) { if (stack) stack.classList.add("compact"); renderMarkdownInto(textDiv, text); messagesEl.scrollTop = messagesEl.scrollHeight; },
    finish(finalText, finalLocation = null, finalSources = [], finalMeta = null, finalIndex = historyIndex, finalImageUrl = null) {
      if (thinkingWrap) thinkingWrap.classList.add("done");
      const nextRouting = buildRoutingStrip(finalMeta);
      if (nextRouting && !routingEl) { routingEl = nextRouting; row.insertBefore(routingEl, textDiv); }
      renderMarkdownInto(textDiv, finalText);
      const nextImageCard = buildGeneratedImageCard(finalImageUrl);
      if (nextImageCard && !imageCardEl) { imageCardEl = nextImageCard; textDiv.insertAdjacentElement("afterend", imageCardEl); }
      const nextSources = buildSourceChips(finalSources);
      if (nextSources && !sourcesEl) { sourcesEl = nextSources; (imageCardEl || textDiv).insertAdjacentElement("afterend", sourcesEl); }
      if (finalLocation) attachLocation(finalLocation);
      if (!row.querySelector(".msg-actions")) row.appendChild(buildAssistantActionsBar(finalText, () => finalIndex ?? state.history.length - 1));
      messagesEl.scrollTop = messagesEl.scrollHeight;
    },
  };
};

const renderMessages = () => {
  destroyActiveMaps(); messagesEl.replaceChildren();
  state.history.forEach((item, index) => {
    if (item.role === "user") appendUserRow(item.content, item.imageDataUrl || null);
    else {
      const assistantRow = createAssistantRow(item.content, { withSkeleton: false, location: item.location || null, sources: item.sources || [], meta: item.meta || null, imageUrl: item.imageUrl || null, historyIndex: index });
      assistantRow.row.appendChild(buildAssistantActionsBar(item.content, () => index));
    }
  });
  messagesEl.scrollTop = messagesEl.scrollHeight; syncShareVisibility();
};

const launchChatWithPrompt = (initialPrompt = "") => {
  showView("chat");
  const clean = String(initialPrompt || "").trim().slice(0, MAX_MESSAGE_CHARS);
  if (clean) { promptEl.value = clean; autoResizeTextarea(); formEl.requestSubmit(); }
};

document.querySelectorAll("[data-open-chat]").forEach((b) => b.addEventListener("click", () => launchChatWithPrompt("")));
document.querySelectorAll("[data-starter-prompt]").forEach((b) => b.addEventListener("click", () => launchChatWithPrompt(b.getAttribute("data-starter-prompt") || "")));
introPromptForm?.addEventListener("submit", (e) => { e.preventDefault(); launchChatWithPrompt(introPromptInput?.value || ""); });
document.querySelectorAll(".tab-btn").forEach((tab) => {
  tab.addEventListener("click", () => {
    const info = SHOWCASE_TABS[tab.getAttribute("data-tab") || "rss"]; if (!info) return;
    document.querySelectorAll(".tab-btn").forEach((t) => { const a = t === tab; t.classList.toggle("is-active", a); t.setAttribute("aria-selected", String(a)); });
    if (carouselTagEl) carouselTagEl.textContent = info.tag;
    if (carouselTitleEl) carouselTitleEl.textContent = info.title;
    if (carouselCopyEl) carouselCopyEl.textContent = info.copy;
  });
});

backToIntroBtn?.addEventListener("click", () => { setMenuOpen(false); showView("intro"); });
incognitoBtn?.addEventListener("click", () => { setMenuOpen(false); setIncognitoMode(!state.incognito); });
exportBtn?.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); setExportSubmenuOpen(exportSubmenuEl?.hidden ?? false); });

exportTxtBtn?.addEventListener("click", () => {
  if (!state.history.length) { statusEl.textContent = "Nothing to export yet."; setMenuOpen(false); return; }
  const txt = state.history.map((m) => `${m.role === "user" ? "You" : "LLUMEN AI"}:\n${m.content}`).join("\n\n---\n\n");
  const blob = new Blob([txt], { type: "text/plain;charset=utf-8" }); const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = `llumen-${state.activeChatId}.txt`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); statusEl.textContent = "Exported as text."; setMenuOpen(false);
});

exportPdfBtn?.addEventListener("click", () => {
  if (!state.history.length) { statusEl.textContent = "Nothing to export yet."; setMenuOpen(false); return; }
  setMenuOpen(false);
  let printRoot = document.getElementById("llumen-print-root");
  if (!printRoot) { printRoot = document.createElement("div"); printRoot.id = "llumen-print-root"; printRoot.hidden = true; document.body.appendChild(printRoot); }
  const h1 = document.createElement("h1"); h1.textContent = "LLUMEN AI Conversation"; printRoot.replaceChildren(h1);
  for (const m of state.history) {
    const turn = document.createElement("div"); turn.className = "print-turn";
    const role = document.createElement("div"); role.className = "print-role"; role.textContent = m.role === "user" ? "You" : "LLUMEN AI";
    const body = document.createElement("div"); body.className = "print-body"; body.textContent = m.content;
    turn.append(role, body); printRoot.appendChild(turn);
  }
  printRoot.hidden = false;
  const cleanup = () => { printRoot.hidden = true; window.removeEventListener("afterprint", cleanup); };
  window.addEventListener("afterprint", cleanup); window.print(); setTimeout(cleanup, 1500);
});

/* Profile popover handlers */
profileTriggerBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  setMenuOpen(false);
  setProfileOpen(profilePopoverEl?.hidden ?? true);
});

profileAddBtn?.addEventListener("click", () => {
  state.profileAddMode = "add";
  if (profileAddFormEl) {
    profileAddFormEl.hidden = false;
    profileEmailInputEl?.focus();
  }
});

profileAuthBtn?.addEventListener("click", () => {
  if (state.profile.signedIn) {
    state.profile.signedIn = false;
    saveProfileState(state.profile);
    renderProfileUI();
    statusEl.textContent = "Signed out.";
  } else {
    state.profileAddMode = "signin";
    if (profileAddFormEl) {
      profileAddFormEl.hidden = false;
      profileEmailInputEl?.focus();
    }
  }
});

const submitProfileEmail = () => {
  const email = (profileEmailInputEl?.value || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    statusEl.textContent = "Enter a valid email address.";
    return;
  }
  const name = email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const exists = state.profile.accounts.some((a) => a.email === email);
  if (!exists) state.profile.accounts.push({ name, email });
  state.profile.activeEmail = email;
  state.profile.signedIn = true;
  saveProfileState(state.profile);
  if (profileEmailInputEl) profileEmailInputEl.value = "";
  if (profileAddFormEl) profileAddFormEl.hidden = true;
  renderProfileUI();
  statusEl.textContent = state.profileAddMode === "signin" ? `Signed in as ${email}` : `Added ${email}`;
};

profileEmailSubmitEl?.addEventListener("click", submitProfileEmail);
profileEmailInputEl?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); submitProfileEmail(); }
});

if (menuToggle && menuPopover) {
  setMenuOpen(!menuPopover.hidden);
  menuToggle.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); setProfileOpen(false); setMenuOpen(menuPopover.hidden || menuPopover.style.display === "none"); });
}
document.addEventListener("click", (e) => {
  if (!(e.target instanceof Node)) return;
  if (!menuWrap?.contains(e.target) && !menuPopover?.contains(e.target)) setMenuOpen(false);
  if (!profileAnchorEl?.contains(e.target) && !profilePopoverEl?.contains(e.target)) setProfileOpen(false);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { setMenuOpen(false); setProfileOpen(false); } });
window.addEventListener("beforeunload", () => { if (state.activeAbort) state.activeAbort.abort(); stopSpeechRecognition(); destroyActiveMaps(); destroyIntroMap(); revealObserver?.disconnect(); webglStopFn?.(); });

try { setTheme(localStorage.getItem(THEME_STORAGE_KEY) === "dark"); } catch (_) { setTheme(false); }
themeBtn?.addEventListener("click", () => { setTheme(!htmlEl.classList.contains("dark-mode")); setMenuOpen(false); });
introThemeBtn?.addEventListener("click", () => { setTheme(!htmlEl.classList.contains("dark-mode")); });

clearHistoryBtn.addEventListener("click", () => {
  if (state.activeAbort) state.activeAbort.abort(); stopSpeechRecognition();
  state.activeRequestChatId = state.activePendingRow = state.lastFailedSubmission = null;
  state.chats = state.history = []; state.activeChatId = `chat_${Date.now()}`;
  clearAttachmentsState(); try { sessionStorage.removeItem(SESSION_CHATS_KEY); } catch (_) {}
  renderMessages(); renderHistoryList(); statusEl.textContent = "Cleared tab chat history."; setMenuOpen(false);
});

newChatBtn.addEventListener("click", () => {
  if (state.activeAbort) state.activeAbort.abort(); stopSpeechRecognition();
  state.activeRequestChatId = state.activePendingRow = state.lastFailedSubmission = null;
  syncCurrentChatToSession(); state.activeChatId = `chat_${Date.now()}`; state.history = [];
  clearAttachmentsState(); promptEl.value = ""; autoResizeTextarea(); statusEl.textContent = "";
  renderMessages(); renderHistoryList(); setMenuOpen(false);
});

shareBtn.addEventListener("click", async () => {
  if (!state.history.length) return;
  const transcript = state.history.map((m) => `${m.role === "user" ? "You" : "LLUMEN AI"}: ${m.content}`).join("\n\n");
  if (navigator.share) { try { await navigator.share({ title: "LLUMEN AI Conversation", text: transcript }); return; } catch (err) { if (err?.name === "AbortError") return; } }
  statusEl.textContent = (await copyTextFallback(transcript)) ? "Conversation copied to clipboard." : "Unable to share or copy.";
});

fileInputEl.addEventListener("change", async () => {
  const file = fileInputEl.files?.[0]; if (!file) return;
  if (file.size > MAX_UPLOAD_BYTES) { statusEl.textContent = "File too large (10 MB max)."; fileInputEl.value = ""; return; }
  const fd = new FormData(); fd.append("file", file); statusEl.textContent = "Uploading...";
  const controller = new AbortController(); const timeoutId = setTimeout(() => controller.abort(), ATTACH_TIMEOUT_MS);
  try {
    const res = await fetch(`${BACKEND_URL}/api/attach`, { method: "POST", body: fd, signal: controller.signal });
    const data = JSON.parse((await res.text()) || "{}");
    if (!res.ok) throw new Error(data.detail || `Upload failed (${res.status})`);
    const kind = String(data.kind || "").toLowerCase();
    if (kind === "pdf" || file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      state.documentContext = String(data.document_context || data.text || data.context || state.documentContext).slice(0, MAX_DOCUMENT_CONTEXT_CHARS);
      state.pdfAttached = true; state.pdfName = String(data.filename || data.name || file.name).slice(0, 140);
    }
    if ((kind === "image" || data.image_data_url || file.type.startsWith("image/")) && data.image_data_url && isBoundedSafeImageSrc(data.image_data_url)) {
      state.pendingImageDataUrl = data.image_data_url; state.pendingImageName = String(data.filename || data.name || file.name).slice(0, 140);
    }
    renderAttachments(); statusEl.textContent = data.status || "Attached.";
  } catch (err) { statusEl.textContent = err?.name === "AbortError" ? "Upload timed out." : (err?.message || "Upload error."); }
  finally { clearTimeout(timeoutId); fileInputEl.value = ""; }
});

sendBtn.addEventListener("click", () => { if (state.isGenerating && state.activeAbort) state.activeAbort.abort(); });

formEl.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (state.isGenerating) return;
  const text = promptEl.value.trim().slice(0, MAX_MESSAGE_CHARS);
  if (!text && !state.pendingImageDataUrl) return;
  stopSpeechRecognition();

  const userPrompt = text || "Describe and analyze this image.";
  const imageToSend = state.pendingImageDataUrl && isBoundedSafeImageSrc(state.pendingImageDataUrl) ? state.pendingImageDataUrl : null;
  const docContextToSend = String(state.documentContext || "").slice(0, MAX_DOCUMENT_CONTEXT_CHARS);
  state.pendingImageDataUrl = null; state.pendingImageName = ""; renderAttachments();
  promptEl.value = ""; autoResizeTextarea();

  const requestChatId = state.activeChatId; state.activeRequestChatId = requestChatId;
  const priorHistory = buildBoundedPayloadHistory(state.history);
  state.history.push({ role: "user", content: userPrompt, imageDataUrl: imageToSend });
  syncShareVisibility(); syncCurrentChatToSession(); appendUserRow(userPrompt, imageToSend);

  const pending = createAssistantRow("", { withSkeleton: true, initialLabel: "Thinking" });
  state.activePendingRow = pending; state.isGenerating = true; syncSendButtonState(); statusEl.textContent = "";

  const controller = new AbortController();
  let fullReply = "", responseLocation = null, responseSources = [], responseImageUrl = null;
  let responseMeta = sanitizeMeta({ grounded: false, pdf: Boolean(docContextToSend), image: Boolean(imageToSend), geocoded: false, image_gen: false });
  const coldStartHintId = setTimeout(() => { if (state.isGenerating && state.activeRequestChatId === requestChatId && !fullReply) pending.setThinkingLabel("Waking up Render backend"); }, COLD_START_HINT_MS);
  const timeoutId = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  state.activeAbort = controller;

  try {
    const res = await fetch(`${BACKEND_URL}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
      body: JSON.stringify({ message: userPrompt, history: priorHistory, document_context: docContextToSend, image_data_url: imageToSend }),
    });
    if (!res.ok) { const errData = await res.json().catch(() => ({})); throw new Error(errData.detail || `Request failed (${res.status})`); }
    const data = await res.json();
    fullReply = data.reply || "";
    responseLocation = sanitizeLocation(data.location);
    responseSources = sanitizeSources(data.sources);
    responseImageUrl = data.is_image_generation ? sanitizeGeneratedImageUrl(data.image_url) : null;
    responseMeta = sanitizeMeta(data.meta) || sanitizeMeta({
      grounded: Boolean(data.used_web_search),
      pdf: Boolean(docContextToSend),
      image: Boolean(imageToSend),
      geocoded: Boolean(responseLocation),
      image_gen: Boolean(responseImageUrl),
    });
    const tokens = fullReply.match(/\S+\s*/g) || [];
    let revealed = "";
    for (let i = 0; i < tokens.length; i += (tokens.length > 180 ? 6 : 3)) {
      if (controller.signal.aborted || state.activeRequestChatId !== requestChatId) break;
      revealed += tokens.slice(i, i + (tokens.length > 180 ? 6 : 3)).join("");
      pending.setPartial(revealed); await sleep(22);
    }
    if (state.activeRequestChatId === requestChatId) {
      const finalDisplay = controller.signal.aborted && !fullReply ? "Generation stopped." : fullReply;
      const assistantIndex = state.history.length;
      state.history.push({
        role: "assistant",
        content: finalDisplay,
        ...(responseLocation ? { location: responseLocation } : {}),
        ...(responseSources.length ? { sources: responseSources } : {}),
        ...(responseMeta ? { meta: responseMeta } : {}),
        ...(responseImageUrl ? { imageUrl: responseImageUrl } : {}),
      });
      pending.finish(finalDisplay, responseLocation, responseSources, responseMeta, assistantIndex, responseImageUrl);
      syncCurrentChatToSession();
      statusEl.textContent = state.incognito
        ? "Incognito chat — not saved."
        : ((state.pdfAttached || state.documentContext) ? "PDF context active." : "");
    }
  } catch (err) {
    if (state.activeRequestChatId === requestChatId) {
      const msg = err?.name === "AbortError" ? (fullReply ? `${fullReply}\n\n*(Stopped)*` : "Request timed out or was stopped.") : (err?.message || "Unable to reach the model right now.");
      const assistantIndex = state.history.length;
      state.history.push({ role: "assistant", content: msg });
      pending.finish(msg, responseLocation, responseSources, responseMeta, assistantIndex, responseImageUrl);
      syncCurrentChatToSession(); statusEl.textContent = "";
    }
  } finally {
    clearTimeout(coldStartHintId); clearTimeout(timeoutId);
    if (state.activeRequestChatId === requestChatId) { state.isGenerating = false; state.activeAbort = state.activeRequestChatId = state.activePendingRow = null; syncSendButtonState(); syncShareVisibility(); }
  }
});

promptEl.addEventListener("input", autoResizeTextarea);
promptEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); formEl.requestSubmit(); } });

if (micBtn) {
  micBtn.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!window.isSecureContext) { statusEl.textContent = "Voice input requires HTTPS."; return; }
    if (!SR) { statusEl.textContent = "Voice-to-text is not supported in this browser."; return; }
    if (listening && rec) { stopSpeechRecognition(); return; }
    rec = new SR(); rec.lang = navigator.language || "en-US"; rec.interimResults = true;
    const baseText = promptEl.value.trim();
    rec.onstart = () => { listening = true; micBtn.classList.add("listening"); micBtn.setAttribute("aria-pressed", "true"); statusEl.textContent = "Listening..."; };
    rec.onresult = (ev) => { let out = ""; for (let i = 0; i < ev.results.length; i++) out += ev.results[i][0].transcript; promptEl.value = baseText ? `${baseText} ${out.trim()}` : out.trim(); autoResizeTextarea(); };
    rec.onerror = () => { statusEl.textContent = "Voice input error."; };
    rec.onend = () => { const was = statusEl.textContent === "Listening..."; stopSpeechRecognition(); if (was) statusEl.textContent = ""; };
    try { rec.start(); } catch (_) { stopSpeechRecognition(); statusEl.textContent = "Could not start microphone."; }
  });
}

state.chats = loadSessionChats();
if (state.chats.length > 0) {
  state.activeChatId = state.chats[0].id;
  state.history = (state.chats[0].history || []).map((m) => sanitizeHistoryEntry(m, { persistSafe: false })).filter(Boolean);
  renderMessages(); showView("chat");
} else { showView("intro"); wakeBackend(); }
renderProfileUI();
assertMarkdownDeps(); renderHistoryList(); autoResizeTextarea(); syncSendButtonState(); syncShareVisibility();
