/**
 * LLUMEN AI — Chat Viewport Lock, Mobile Keyboard Docking & Sand-Gravity Brand Collapse
 * CSP-safe standalone module loaded by index.html alongside app.js.
 */
(() => {
  const root = document.documentElement;
  const chatShell = document.getElementById("chat-shell");
  const chatStage = chatShell ? chatShell.querySelector(".chat-stage") : null;
  const heroBrand = document.getElementById("chat-hero-brand");
  const brandTitle = heroBrand ? heroBrand.querySelector("h1") : null;
  const brandSub = heroBrand ? heroBrand.querySelector("p") : null;
  const messagesEl = document.getElementById("messages");
  const promptEl = document.getElementById("prompt");
  const chatForm = document.getElementById("chat-form");

  if (!chatShell || !messagesEl || !promptEl) return;

  // Signal to CSS that JS is active (disables the instant pure-CSS failsafe so sand animation plays)
  root.classList.add("llumen-ui-ready");

  let rafViewportId = 0;
  let baselineHeight = window.innerHeight;
  let isComposingText = false;

  // Sand animation state
  let sandCanvas = null;
  let sandCtx = null;
  let sandRafId = 0;
  let sandAnimating = false;
  let brandDismissed = false;
  let restoreTimerId = 0;

  const isChatVisible = () => !chatShell.hidden;

  const isNearBottom = (el, threshold = 96) => {
    if (!el) return false;
    return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
  };

  const ensureSandCanvas = () => {
    if (!chatStage) return null;
    if (!sandCanvas) {
      sandCanvas = document.createElement("canvas");
      sandCanvas.id = "brand-sand-canvas";
      sandCanvas.className = "brand-sand-canvas";
      sandCanvas.setAttribute("aria-hidden", "true");
      // Inline fallback styles in case cached CSS is missing .brand-sand-canvas
      sandCanvas.style.position = "absolute";
      sandCanvas.style.inset = "0";
      sandCanvas.style.width = "100%";
      sandCanvas.style.height = "100%";
      sandCanvas.style.pointerEvents = "none";
      sandCanvas.style.zIndex = "4";
      sandCanvas.style.display = "none";
      chatStage.appendChild(sandCanvas);
      sandCtx = sandCanvas.getContext("2d");
    }
    return sandCanvas;
  };

  const stopSandAnimation = () => {
    if (sandRafId) {
      window.cancelAnimationFrame(sandRafId);
      sandRafId = 0;
    }
    sandAnimating = false;
    if (sandCanvas && sandCtx) {
      sandCtx.setTransform(1, 0, 0, 1, 0, 0);
      sandCtx.clearRect(0, 0, sandCanvas.width, sandCanvas.height);
      sandCanvas.style.display = "none";
    }
    if (heroBrand) {
      heroBrand.classList.remove("is-sand-animating");
    }
  };

  const hideBrandInstant = () => {
    clearTimeout(restoreTimerId);
    stopSandAnimation();
    brandDismissed = true;
    chatShell.classList.add("has-activity");
    if (heroBrand) {
      heroBrand.classList.add("is-hidden");
      heroBrand.setAttribute("aria-hidden", "true");
    }
  };

  const showBrand = () => {
    clearTimeout(restoreTimerId);
    stopSandAnimation();
    brandDismissed = false;
    chatShell.classList.remove("has-activity");
    if (heroBrand) {
      heroBrand.classList.remove("is-hidden", "is-sand-animating");
      heroBrand.setAttribute("aria-hidden", "false");
    }
  };

  /**
   * Renders a DOM heading's characters onto an offscreen canvas at their exact
   * Range-measured glyph positions so letter-spacing matches pixel-for-pixel.
   */
  const drawElementTextExact = (ctx, el, stageRect) => {
    const cs = window.getComputedStyle(el);
    const rawText = el.textContent || "";
    const rendered = cs.textTransform === "uppercase" ? rawText.toUpperCase() : rawText;

    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    ctx.fillStyle = cs.color;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    const textNode = Array.from(el.childNodes).find(
      (n) => n.nodeType === Node.TEXT_NODE && n.nodeValue && n.nodeValue.trim().length > 0
    );

    if (textNode && typeof document.createRange === "function") {
      const range = document.createRange();
      const val = textNode.nodeValue;
      const renderedVal = cs.textTransform === "uppercase" ? val.toUpperCase() : val;
      let drewAny = false;

      for (let i = 0; i < val.length; i++) {
        if (/\s/.test(val[i])) continue;
        range.setStart(textNode, i);
        range.setEnd(textNode, i + 1);
        const r = range.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const cx = (r.left + r.right) * 0.5 - stageRect.left;
        const cy = (r.top + r.bottom) * 0.5 - stageRect.top;
        ctx.fillText(renderedVal[i], cx, cy);
        drewAny = true;
      }
      if (typeof range.detach === "function") range.detach();
      if (drewAny) return;
    }

    const rect = el.getBoundingClientRect();
    ctx.fillText(
      rendered.trim(),
      (rect.left + rect.right) * 0.5 - stageRect.left,
      (rect.top + rect.bottom) * 0.5 - stageRect.top
    );
  };

  /**
   * Samples non-transparent ink pixels from an element's exact bounding box
   * into fine sand-grain particles.
   */
  const sampleElementGrains = (el, stageRect, step, grainSizeMin, grainSizeMax) => {
    const W = Math.max(1, Math.ceil(stageRect.width));
    const H = Math.max(1, Math.ceil(stageRect.height));
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const octx = off.getContext("2d", { willReadFrequently: true });
    if (!octx) return [];

    drawElementTextExact(octx, el, stageRect);

    const rect = el.getBoundingClientRect();
    const x0 = Math.max(0, Math.floor(rect.left - stageRect.left - 8));
    const y0 = Math.max(0, Math.floor(rect.top - stageRect.top - 8));
    const x1 = Math.min(W, Math.ceil(rect.right - stageRect.left + 8));
    const y1 = Math.min(H, Math.ceil(rect.bottom - stageRect.top + 8));
    const bw = x1 - x0;
    const bh = y1 - y0;
    if (bw <= 0 || bh <= 0) return [];

    const img = octx.getImageData(x0, y0, bw, bh).data;
    const particles = [];

    for (let py = 0; py < bh; py += step) {
      for (let px = 0; px < bw; px += step) {
        const idx = (py * bw + px) * 4;
        const a = img[idx + 3];
        if (a < 55) continue;

        const r = img[idx];
        const g = img[idx + 1];
        const b = img[idx + 2];
        const normY = py / Math.max(1, bh);

        particles.push({
          x: x0 + px + (Math.random() - 0.5) * 0.6,
          y: y0 + py + (Math.random() - 0.5) * 0.6,
          vx: (Math.random() - 0.5) * 34,
          vy: 25 + Math.random() * 55,
          size: grainSizeMin + Math.random() * (grainSizeMax - grainSizeMin),
          r,
          g,
          b,
          baseAlpha: Math.min(1, (a / 255) * (0.78 + Math.random() * 0.22)),
          normY,
          bounces: 0,
          settled: false,
          fadeOffset: Math.random() * 0.14,
          gravityScale: 0.88 + Math.random() * 0.28,
        });
      }
    }

    return particles;
  };

  /**
   * Two-phase Sand-Gravity Collapse (~0.88s total — wraps up within 0.5–1.0s):
   *   Phase 1 (0.00s -> 0.34s): "LLUMEN AI" turns into fine sand grains and falls
   *     under sudden gravity, landing and piling up right above "BUILT BY FUZZYKERNEL".
   *   Phase 2 (0.34s -> 0.88s): "BUILT BY FUZZYKERNEL" breaks loose into sand too,
   *     and both fall downward together and dissolve completely into nothingness.
   */
  const triggerBrandSandCollapse = () => {
    clearTimeout(restoreTimerId);
    if (brandDismissed || sandAnimating) return;
    if (!isChatVisible() || !chatStage || !heroBrand || !brandTitle || !brandSub) {
      hideBrandInstant();
      return;
    }

    const stageRect = chatStage.getBoundingClientRect();
    const titleRect = brandTitle.getBoundingClientRect();
    const subRect = brandSub.getBoundingClientRect();

    if (stageRect.width < 20 || stageRect.height < 20 || titleRect.width < 4) {
      hideBrandInstant();
      return;
    }

    const canvas = ensureSandCanvas();
    if (!canvas || !sandCtx) {
      hideBrandInstant();
      return;
    }

    const W = stageRect.width;
    const H = stageRect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Sample both headings BEFORE hiding the DOM text
    const titleStep = titleRect.width > 260 ? 2 : 1.5;
    const titleGrains = sampleElementGrains(brandTitle, stageRect, Math.round(titleStep), 1.45, 2.25);
    const subGrains = sampleElementGrains(brandSub, stageRect, 1, 1.05, 1.65);

    if (titleGrains.length === 0) {
      hideBrandInstant();
      return;
    }

    // Prepare subheading release properties (crumble smoothly from center outward at Phase 2)
    const subCenterX = (subRect.left + subRect.right) * 0.5 - stageRect.left;
    const subHalfW = Math.max(1, subRect.width * 0.5);
    const subLeft = subRect.left - stageRect.left - 14;
    const subRight = subRect.right - stageRect.left + 14;
    const shelfY = subRect.top - stageRect.top - 1;

    for (let i = 0; i < titleGrains.length; i++) {
      const p = titleGrains[i];
      // Lower pixels of LLUMEN AI crumble first (0..45ms stagger)
      p.releaseAt = (1 - p.normY) * 0.045 + Math.random() * 0.022;
    }

    for (let i = 0; i < subGrains.length; i++) {
      const p = subGrains[i];
      const distFromCenter = Math.min(1, Math.abs(p.x - subCenterX) / subHalfW);
      p.releaseAt = 0.34 + distFromCenter * 0.045 + Math.random() * 0.025;
      p.vx = (p.x - subCenterX) * 0.45 + (Math.random() - 0.5) * 48;
      p.vy = 20 + Math.random() * 75;
    }

    // 1D heightmap along BUILT BY FUZZYKERNEL so falling sand genuinely piles up on top of it
    const BIN_SIZE = 3;
    const pileBins = new Float32Array(Math.ceil(W / BIN_SIZE) + 2);

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.display = "block";

    // Seamless handoff: hide DOM heading on the exact frame canvas starts drawing
    brandDismissed = true;
    sandAnimating = true;
    heroBrand.classList.add("is-sand-animating", "is-hidden");
    heroBrand.setAttribute("aria-hidden", "true");
    chatShell.classList.add("has-activity");

    const COLLAPSE_AT = 0.34; // 340ms: shelf breaks and both fall
    const FADE_START = 0.44;  // 440ms: grains begin dissolving while falling
    const DURATION = 0.88;    // 880ms: fully vanished (within 0.5s - 1.0s)

    const startTime = performance.now();
    let prevTime = startTime;
    let shelfBroken = false;
    let impactImpulse = 0;

    const tick = (now) => {
      if (!sandAnimating) return;

      const elapsed = (now - startTime) * 0.001;
      const dt = Math.min(0.033, Math.max(0.004, (now - prevTime) * 0.001));
      prevTime = now;

      if (elapsed >= DURATION) {
        stopSandAnimation();
        return;
      }

      sandCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sandCtx.clearRect(0, 0, W, H);

      // Break the shelf at t = 340ms so piled LLUMEN AI sand drops with BUILT BY FUZZYKERNEL
      if (!shelfBroken && elapsed >= COLLAPSE_AT) {
        shelfBroken = true;
        for (let i = 0; i < titleGrains.length; i++) {
          const p = titleGrains[i];
          if (p.settled) {
            p.settled = false;
            p.vy = 55 + Math.random() * 95;
            p.vx += (Math.random() - 0.5) * 65;
          } else {
            p.vy = Math.max(p.vy, 75);
          }
        }
      }

      // Micro-impact sag on BUILT BY FUZZYKERNEL as sand grains land on it in Phase 1
      impactImpulse *= 0.86;
      const subSagY = !shelfBroken ? Math.min(3.5, impactImpulse * 0.12) : 0;

      // 1. Update & render LLUMEN AI sand grains
      for (let i = 0; i < titleGrains.length; i++) {
        const p = titleGrains[i];

        if (elapsed >= p.releaseAt) {
          if (!shelfBroken) {
            if (!p.settled) {
              p.vy += 2650 * p.gravityScale * dt;
              p.vx *= 0.985;
              p.x += p.vx * dt;
              p.y += p.vy * dt;

              // Collide & pile up right above BUILT BY FUZZYKERNEL
              if (p.x >= subLeft && p.x <= subRight) {
                const bin = Math.max(0, Math.min(pileBins.length - 1, Math.floor(p.x / BIN_SIZE)));
                const surfaceY = shelfY + subSagY - pileBins[bin];
                if (p.y >= surfaceY) {
                  p.y = surfaceY;
                  impactImpulse = Math.min(30, impactImpulse + 0.55);
                  if (p.bounces < 1 && Math.abs(p.vy) > 95) {
                    p.vy = -Math.abs(p.vy) * (0.14 + Math.random() * 0.16);
                    p.vx += (Math.random() - 0.5) * 110;
                    p.bounces += 1;
                  } else {
                    p.settled = true;
                    p.vy = 0;
                    p.vx = 0;
                    // Build a natural little dune above BUILT BY FUZZYKERNEL
                    pileBins[bin] = Math.min(13, pileBins[bin] + 0.72);
                    if (bin > 0) pileBins[bin - 1] = Math.min(13, pileBins[bin - 1] + 0.28);
                    if (bin + 1 < pileBins.length) {
                      pileBins[bin + 1] = Math.min(13, pileBins[bin + 1] + 0.28);
                    }
                  }
                }
              }
            } else {
              // Follow tiny shelf sag while resting on top of BUILT BY FUZZYKERNEL
              p.y += subSagY * 0.08;
            }
          } else {
            // Phase 2: Strong gravity drop + gentle sand scatter
            p.vy += 3250 * p.gravityScale * dt;
            p.vx *= 0.992;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
          }
        }

        // Smooth organic dissolve to 0 before DURATION
        let alpha = p.baseAlpha;
        if (elapsed > FADE_START) {
          const fadeT = (elapsed - FADE_START + p.fadeOffset) / (DURATION - FADE_START);
          alpha *= Math.max(0, 1 - fadeT * fadeT);
        }
        if (alpha <= 0.01 || p.y > H + 12) continue;

        sandCtx.fillStyle = `rgba(${p.r},${p.g},${p.b},${alpha.toFixed(3)})`;
        sandCtx.fillRect(p.x, p.y, p.size, p.size);
      }

      // 2. Update & render BUILT BY FUZZYKERNEL grains
      for (let i = 0; i < subGrains.length; i++) {
        const p = subGrains[i];
        let drawY = p.y;

        if (!shelfBroken) {
          drawY = p.y + subSagY;
        } else if (elapsed >= p.releaseAt) {
          p.vy += 3150 * p.gravityScale * dt;
          p.vx *= 0.99;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          drawY = p.y;
        }

        let alpha = p.baseAlpha;
        if (elapsed > FADE_START + 0.04) {
          const fadeT = (elapsed - (FADE_START + 0.04) + p.fadeOffset) / (DURATION - (FADE_START + 0.04));
          alpha *= Math.max(0, 1 - fadeT * fadeT);
        }
        if (alpha <= 0.01 || drawY > H + 12) continue;

        sandCtx.fillStyle = `rgba(${p.r},${p.g},${p.b},${alpha.toFixed(3)})`;
        sandCtx.fillRect(p.x, drawY, p.size, p.size);
      }

      sandRafId = window.requestAnimationFrame(tick);
    };

    sandRafId = window.requestAnimationFrame(tick);
  };

  /**
   * Sync brand visibility when messages are added/cleared or chat is switched.
   */
  const syncBrandFromState = () => {
    const hasMessages = messagesEl.children.length > 0;
    const hasTyped = promptEl.value.trim().length > 0 || isComposingText;

    if (hasMessages) {
      // If messages appear while brand is still visible (e.g. loading history), hide cleanly
      if (!brandDismissed && !sandAnimating) {
        hideBrandInstant();
      }
      return;
    }

    if (hasTyped) {
      if (!brandDismissed && !sandAnimating) {
        triggerBrandSandCollapse();
      }
      return;
    }

    // Empty chat & empty input: restore centered heading when user starts a new chat
    // or leaves the empty input box (delayed slightly so tapping Send never flickers)
    if (brandDismissed && !sandAnimating) {
      clearTimeout(restoreTimerId);
      restoreTimerId = window.setTimeout(() => {
        if (
          messagesEl.children.length === 0 &&
          promptEl.value.trim().length === 0 &&
          !isComposingText &&
          document.activeElement !== promptEl
        ) {
          showBrand();
        }
      }, 220);
    }
  };

  /**
   * Lock the chat workspace strictly to the live Visual Viewport so:
   *  - Desktop: search bar stays fixed at the bottom while only #messages scrolls.
   *  - Mobile: search bar glides up/down strictly with the virtual keyboard
   *    and never scrolls while reading answers.
   */
  const syncViewportNow = () => {
    rafViewportId = 0;
    const chatOpen = isChatVisible();
    root.classList.toggle("chat-open", chatOpen);

    if (!chatOpen) {
      root.classList.remove("keyboard-open");
      root.style.removeProperty("--vv-height");
      root.style.removeProperty("--vv-top");
      return;
    }

    const vv = window.visualViewport;
    if (vv && vv.scale > 1.01) return;

    const wasNearBottom = isNearBottom(messagesEl);
    const height = vv ? Math.round(vv.height) : window.innerHeight;
    const offsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;

    if (height > baselineHeight) {
      baselineHeight = height;
    }

    root.style.setProperty("--vv-height", `${height}px`);
    root.style.setProperty("--vv-top", `${offsetTop}px`);

    const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
    const layoutH = Math.max(window.innerHeight, baselineHeight);
    const keyboardInset = layoutH - height;
    const keyboardOpen =
      isTouchDevice &&
      (keyboardInset > 120 ||
        (document.activeElement === promptEl && keyboardInset > 60));
    root.classList.toggle("keyboard-open", keyboardOpen);

    if (window.scrollY !== 0) {
      window.scrollTo(0, 0);
    }

    if (wasNearBottom && messagesEl.children.length > 0) {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }
  };

  const scheduleViewportSync = () => {
    if (rafViewportId) return;
    rafViewportId = window.requestAnimationFrame(syncViewportNow);
  };

  // Trigger sand collapse immediately on ANY keyboard tap inside #prompt (desktop + mobile Gboard/iOS)
  const onAnyKeyboardTap = (e) => {
    if (brandDismissed || sandAnimating) return;
    if (e.type === "keydown") {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const ignored = new Set([
        "Shift", "Control", "Alt", "Meta", "CapsLock", "Tab", "Escape",
        "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
      ]);
      if (ignored.has(e.key)) return;
    }
    triggerBrandSandCollapse();
  };

  promptEl.addEventListener("keydown", onAnyKeyboardTap);
  promptEl.addEventListener("beforeinput", onAnyKeyboardTap);
  promptEl.addEventListener("compositionstart", () => {
    isComposingText = true;
    triggerBrandSandCollapse();
  });
  promptEl.addEventListener("compositionupdate", (e) => {
    isComposingText = Boolean(e.data && e.data.length > 0);
    if (isComposingText) triggerBrandSandCollapse();
  });
  promptEl.addEventListener("compositionend", () => {
    isComposingText = false;
  });
  promptEl.addEventListener("input", () => {
    if (promptEl.value.length > 0) {
      triggerBrandSandCollapse();
    } else {
      isComposingText = false;
    }
  });
  promptEl.addEventListener("paste", () => {
    triggerBrandSandCollapse();
  });

  promptEl.addEventListener("focus", () => {
    clearTimeout(restoreTimerId);
    scheduleViewportSync();
    setTimeout(scheduleViewportSync, 120);
    setTimeout(scheduleViewportSync, 320);
  });

  promptEl.addEventListener("blur", () => {
    isComposingText = false;
    syncBrandFromState();
    scheduleViewportSync();
    setTimeout(scheduleViewportSync, 180);
  });

  if (chatForm) {
    chatForm.addEventListener("submit", () => {
      isComposingText = false;
      if (!brandDismissed && !sandAnimating) {
        triggerBrandSandCollapse();
      }
    });
    chatForm.addEventListener("reset", () => {
      isComposingText = false;
      window.requestAnimationFrame(syncBrandFromState);
    });
  }

  // Restore heading cleanly when user clicks "Start a new chat" or "Clear chat history"
  const newChatBtn = document.getElementById("new-chat-btn");
  const clearHistoryBtn = document.getElementById("clear-history-btn");
  [newChatBtn, clearHistoryBtn].forEach((btn) => {
    if (!btn) return;
    btn.addEventListener("click", () => {
      window.requestAnimationFrame(() => {
        if (messagesEl.children.length === 0 && promptEl.value.trim().length === 0) {
          showBrand();
        }
      });
    });
  });

  // Observe chat messages being added or cleared
  const messagesObserver = new MutationObserver(() => {
    if (messagesEl.children.length === 0 && promptEl.value.trim().length === 0) {
      showBrand();
    } else {
      syncBrandFromState();
    }
  });
  messagesObserver.observe(messagesEl, { childList: true });

  // Observe switching between Intro View and Chat Workspace
  const shellObserver = new MutationObserver(() => {
    baselineHeight = window.innerHeight;
    if (isChatVisible() && messagesEl.children.length === 0 && promptEl.value.trim().length === 0) {
      showBrand();
    } else {
      syncBrandFromState();
    }
    scheduleViewportSync();
  });
  shellObserver.observe(chatShell, { attributes: true, attributeFilter: ["hidden"] });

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
  if (messagesEl.children.length > 0 || promptEl.value.trim().length > 0) {
    hideBrandInstant();
  } else {
    showBrand();
  }
  syncViewportNow();
})();
