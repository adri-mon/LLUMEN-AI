/**
 * LLUMEN AI — Chat Viewport Lock, Mobile Keyboard Docking & Centered Brand Fade
 * Works seamlessly alongside app.js without requiring inline scripts (CSP-safe).
 */
(() => {
  const root = document.documentElement;
  const chatShell = document.getElementById("chat-shell");
  const heroBrand = document.getElementById("chat-hero-brand");
  const messagesEl = document.getElementById("messages");
  const promptEl = document.getElementById("prompt");
  const chatForm = document.getElementById("chat-form");

  if (!chatShell || !messagesEl || !promptEl) return;

  let rafId = 0;
  let baselineHeight = window.innerHeight;
  let isComposingText = false;

  const isChatVisible = () => !chatShell.hidden;

  const isNearBottom = (el, threshold = 96) => {
    if (!el) return false;
    return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
  };

  /**
   * 1. Centered "LLUMEN AI" heading fades out and vanishes as soon as
   *    the user starts typing or any chat messages exist.
   */
  const syncBrandVisibility = () => {
    const hasTyped = promptEl.value.trim().length > 0 || isComposingText;
    const hasMessages = messagesEl.children.length > 0;
    const engaged = hasTyped || hasMessages;

    chatShell.classList.toggle("has-activity", engaged);
    if (heroBrand) {
      heroBrand.classList.toggle("is-hidden", engaged);
      heroBrand.setAttribute("aria-hidden", engaged ? "true" : "false");
    }
  };

  /**
   * 2. Lock the chat workspace strictly to the live Visual Viewport so:
   *    - On desktop: search bar stays fixed at the bottom while only #messages scrolls.
   *    - On mobile: search bar glides up/down strictly with the virtual keyboard
   *      and never scrolls when reading answers.
   */
  const syncViewportNow = () => {
    rafId = 0;
    const chatOpen = isChatVisible();
    root.classList.toggle("chat-open", chatOpen);

    if (!chatOpen) {
      root.classList.remove("keyboard-open");
      root.style.removeProperty("--vv-height");
      root.style.removeProperty("--vv-top");
      return;
    }

    const vv = window.visualViewport;
    // Ignore pinch-zoom gestures so zooming doesn't collapse the workspace
    if (vv && vv.scale > 1.01) return;

    const wasNearBottom = isNearBottom(messagesEl);
    const height = vv ? Math.round(vv.height) : window.innerHeight;
    const offsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;

    if (height > baselineHeight) {
      baselineHeight = height;
    }

    root.style.setProperty("--vv-height", `${height}px`);
    root.style.setProperty("--vv-top", `${offsetTop}px`);

    const layoutH = Math.max(window.innerHeight, baselineHeight);
    const keyboardInset = layoutH - height;
    const keyboardOpen =
      keyboardInset > 120 ||
      (document.activeElement === promptEl && keyboardInset > 60);
    root.classList.toggle("keyboard-open", keyboardOpen);

    // Prevent mobile browsers from drifting the outer document scroll behind the fixed shell
    if (window.scrollY !== 0) {
      window.scrollTo(0, 0);
    }

    // Keep the newest message anchored directly above the composer when the keyboard opens
    if (wasNearBottom && messagesEl.children.length > 0) {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }
  };

  const scheduleViewportSync = () => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(syncViewportNow);
  };

  // Prompt typing & mobile IME (Gboard / iOS predictive text) listeners
  promptEl.addEventListener("input", () => {
    if (promptEl.value.trim().length === 0) isComposingText = false;
    syncBrandVisibility();
  });

  promptEl.addEventListener("compositionstart", () => {
    isComposingText = true;
    syncBrandVisibility();
  });

  promptEl.addEventListener("compositionupdate", (e) => {
    isComposingText = Boolean(e.data && e.data.trim().length > 0);
    syncBrandVisibility();
  });

  promptEl.addEventListener("compositionend", () => {
    isComposingText = false;
    syncBrandVisibility();
  });

  promptEl.addEventListener("keyup", syncBrandVisibility);
  promptEl.addEventListener("change", syncBrandVisibility);
  promptEl.addEventListener("paste", () => {
    window.requestAnimationFrame(syncBrandVisibility);
  });

  promptEl.addEventListener("focus", () => {
    scheduleViewportSync();
    setTimeout(scheduleViewportSync, 120);
    setTimeout(scheduleViewportSync, 320);
  });

  promptEl.addEventListener("blur", () => {
    isComposingText = false;
    syncBrandVisibility();
    scheduleViewportSync();
    setTimeout(scheduleViewportSync, 180);
  });

  if (chatForm) {
    chatForm.addEventListener("submit", () => {
      isComposingText = false;
      window.requestAnimationFrame(syncBrandVisibility);
    });
    chatForm.addEventListener("reset", () => {
      isComposingText = false;
      window.requestAnimationFrame(syncBrandVisibility);
    });
  }

  // Observe chat messages being added or cleared (e.g. "Start a new chat", switching history)
  const messagesObserver = new MutationObserver(() => {
    syncBrandVisibility();
  });
  messagesObserver.observe(messagesEl, { childList: true });

  // Observe switching between Intro View and Chat Workspace
  const shellObserver = new MutationObserver(() => {
    baselineHeight = window.innerHeight;
    syncBrandVisibility();
    scheduleViewportSync();
  });
  shellObserver.observe(chatShell, { attributes: true, attributeFilter: ["hidden"] });

  // Visual Viewport & Window resize listeners for smooth keyboard tracking
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", scheduleViewportSync);
    window.visualViewport.addEventListener("scroll", scheduleViewportSync);
  }
  window.addEventListener("resize", scheduleViewportSync);
  window.addEventListener("orientationchange", () => {
    baselineHeight = 0;
    setTimeout(scheduleViewportSync, 180);
  });

  // Initial sync on load
  syncBrandVisibility();
  syncViewportNow();
})();
