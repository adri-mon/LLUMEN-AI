/**
 * LLUMEN AI — Chat Viewport Lock, Mobile Keyboard Docking & Sand-Gravity Brand Collapse
 * Must be saved as exact filename: chat-ui.js (in the same folder as index.html)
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

  // Signal to CSS that chat-ui.js is active (disables instant pure-CSS fade failsafe)
  root.classList.add("llumen-ui-ready");
  root.setAttribute("data-llumen-sand", "ready");

  let rafViewportId = 0;
  let baselineHeight = window.innerHeight;
  let isComposingText = false;

  // Sand-gravity physics state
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

  const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));

  const parseCssColor = (colorStr, fallbackDark) => {
    const m = String(colorStr || "").match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
    return fallbackDark ? [244, 244, 245] : [9, 9, 11];
  };

  const ensureSandCanvas = () => {
    if (!chatStage) return null;
    if (!sandCanvas) {
      sandCanvas = document.createElement("canvas");
      sandCanvas.id = "brand-sand-canvas";
      sandCanvas.className = "brand-sand-canvas";
      sandCanvas.setAttribute("aria-hidden", "true");
      sandCanvas.style.position = "absolute";
      sandCanvas.style.inset = "0";
      sandCanvas.style.width = "100%";
      sandCanvas.style.height = "100%";
      sandCanvas.style.pointerEvents = "none";
      sandCanvas.style.zIndex = "5";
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
   * Measures every visible character box in an element using DOM Ranges
   * so canvas glyph positions match CSS letter-spacing pixel-for-pixel.
   */
  const measureCharacterBoxes = (el, stageRect) => {
    const boxes = [];
    const cs = window.getComputedStyle(el);
    const textNode = Array.from(el.childNodes).find(
      (n) => n.nodeType === Node.TEXT_NODE && n.nodeValue && n.nodeValue.trim().length > 0
    );

    if (textNode && typeof document.createRange === "function") {
      const range = document.createRange();
      const raw = textNode.nodeValue;
      const rendered = cs.textTransform === "uppercase" ? raw.toUpperCase() : raw;

      for (let i = 0; i < raw.length; i++) {
        if (/\s/.test(raw[i])) continue;
        range.setStart(textNode, i);
        range.setEnd(textNode, i + 1);
        const r = range.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        boxes.push({
          char: rendered[i],
          left: r.left - stageRect.left,
          top: r.top - stageRect.top,
          width: r.width,
          height: r.height,
          cx: (r.left + r.right) * 0.5 - stageRect.left,
          cy: (r.top + r.bottom) * 0.5 - stageRect.top,
        });
      }
      if (typeof range.detach === "function") range.detach();
    }
    return boxes;
  };

  /**
   * Samples an element's exact rendered ink pixels into individual sand grains,
   * with a mathematical glyph-box fallback if browser privacy shields block canvas readback.
   */
  const sampleElementGrains = (el, stageRect, step, sizeMin, sizeMax, isDark) => {
    const cs = window.getComputedStyle(el);
    const [baseR, baseG, baseB] = parseCssColor(cs.color, isDark);
    const boxes = measureCharacterBoxes(el, stageRect);
    const W = Math.max(1, Math.ceil(stageRect.width));
    const H = Math.max(1, Math.ceil(stageRect.height));
    const particles = [];

    try {
      const off = document.createElement("canvas");
      off.width = W;
      off.height = H;
      const octx = off.getContext("2d", { willReadFrequently: true });

      if (octx) {
        octx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        octx.fillStyle = cs.color;
        octx.textBaseline = "middle";
        octx.textAlign = "center";

        if (boxes.length > 0) {
          for (let i = 0; i < boxes.length; i++) {
            octx.fillText(boxes[i].char, boxes[i].cx, boxes[i].cy);
          }
        } else {
          const rect = el.getBoundingClientRect();
          const raw = (el.textContent || "").trim();
          const text = cs.textTransform === "uppercase" ? raw.toUpperCase() : raw;
          octx.fillText(
            text,
            (rect.left + rect.right) * 0.5 - stageRect.left,
            (rect.top + rect.bottom) * 0.5 - stageRect.top
          );
        }

        const rect = el.getBoundingClientRect();
        const x0 = Math.max(0, Math.floor(rect.left - stageRect.left - 8));
        const y0 = Math.max(0, Math.floor(rect.top - stageRect.top - 8));
        const x1 = Math.min(W, Math.ceil(rect.right - stageRect.left + 8));
        const y1 = Math.min(H, Math.ceil(rect.bottom - stageRect.top + 8));
        const bw = x1 - x0;
        const bh = y1 - y0;

        if (bw > 0 && bh > 0) {
          const img = octx.getImageData(x0, y0, bw, bh).data;
          for (let py = 0; py < bh; py += step) {
            for (let px = 0; px < bw; px += step) {
              const idx = (py * bw + px) * 4;
              const a = img[idx + 3];
              if (a < 45) continue;

              // Subtle grain-to-grain mineral shade variation so text breaks into visible sand
              const shadeShift = (Math.random() - 0.5) * (isDark ? 48 : 68);
              const r = clampByte(img[idx] + shadeShift);
              const g = clampByte(img[idx + 1] + shadeShift);
              const b = clampByte(img[idx + 2] + shadeShift * 0.92);
              const normY = py / Math.max(1, bh);

              particles.push({
                x: x0 + px + (Math.random() - 0.5) * 0.8,
                y: y0 + py + (Math.random() - 0.5) * 0.8,
                vx: (Math.random() - 0.5) * 42,
                vy: 18 + Math.random() * 52,
                size: sizeMin + Math.random() * (sizeMax - sizeMin),
                r,
                g,
                b,
                baseAlpha: Math.min(1, (a / 255) * (0.82 + Math.random() * 0.18)),
                normY,
                bounces: 0,
                settled: false,
                fadeOffset: Math.random() * 0.12,
                gravityScale: 0.86 + Math.random() * 0.3,
              });
            }
          }
        }
      }
    } catch (_) {
      // Fall through to glyph-box grain synthesis below
    }

    // Fallback: synthesize granular sand directly inside each measured character box
    if (particles.length < 25) {
      const targetBoxes =
        boxes.length > 0
          ? boxes
          : [
              (() => {
                const r = el.getBoundingClientRect();
                return {
                  left: r.left - stageRect.left,
                  top: r.top - stageRect.top,
                  width: r.width,
                  height: r.height,
                };
              })(),
            ];

      for (let i = 0; i < targetBoxes.length; i++) {
        const b = targetBoxes[i];
        const density = Math.max(10, Math.round((b.width * b.height) / (step * step * 2.2)));
        for (let k = 0; k < density; k++) {
          const rx = Math.random();
          const ry = Math.random();
          const shadeShift = (Math.random() - 0.5) * 56;
          particles.push({
            x: b.left + rx * b.width,
            y: b.top + ry * b.height,
            vx: (Math.random() - 0.5) * 42,
            vy: 18 + Math.random() * 52,
            size: sizeMin + Math.random() * (sizeMax - sizeMin),
            r: clampByte(baseR + shadeShift),
            g: clampByte(baseG + shadeShift),
            b: clampByte(baseB + shadeShift),
            baseAlpha: 0.82 + Math.random() * 0.18,
            normY: ry,
            bounces: 0,
            settled: false,
            fadeOffset: Math.random() * 0.12,
            gravityScale: 0.86 + Math.random() * 0.3,
          });
        }
      }
    }

    return particles;
  };

  /**
   * Two-Phase Sand-Gravity Collapse (0.92s total — wraps up inside 0.5–1.0s):
   *  Phase 1 (0.00s -> 0.38s): "LLUMEN AI" turns into distinct sand grains and drops
   *    under sudden gravity, colliding & piling into sand dunes directly above
   *    "BUILT BY FUZZYKERNEL" (which visibly sags slightly under the impact).
   *  Phase 2 (0.38s -> 0.92s): "BUILT BY FUZZYKERNEL" breaks into sand too; both
   *    drop downward together and dissolve completely away.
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
    const isDark = root.classList.contains("dark-mode");

    // Sample both headings into sand grains BEFORE hiding the DOM text
    const titleGrains = sampleElementGrains(brandTitle, stageRect, 2, 1.75, 2.75, isDark);
    const subGrains = sampleElementGrains(brandSub, stageRect, 1, 1.15, 1.85, isDark);

    if (titleGrains.length === 0) {
      hideBrandInstant();
      return;
    }

    const subCenterX = (subRect.left + subRect.right) * 0.5 - stageRect.left;
    const subHalfW = Math.max(1, subRect.width * 0.5);
    const subLeft = subRect.left - stageRect.left - 18;
    const subRight = subRect.right - stageRect.left + 18;
    const shelfY = subRect.top - stageRect.top - 2;

    const COLLAPSE_AT = 0.38; // 380ms: BUILT BY FUZZYKERNEL gives way and both drop
    const FADE_START = 0.48;  // 480ms: falling grains begin dissolving
    const DURATION = 0.92;    // 920ms: completely vanished (within 0.5-1.0s)

    for (let i = 0; i < titleGrains.length; i++) {
      const p = titleGrains[i];
      // Lower edges of LLUMEN AI crumble first (0..50ms stagger)
      p.releaseAt = (1 - p.normY) * 0.05 + Math.random() * 0.025;
    }

    for (let i = 0; i < subGrains.length; i++) {
      const p = subGrains[i];
      const distFromCenter = Math.min(1, Math.abs(p.x - subCenterX) / subHalfW);
      p.releaseAt = COLLAPSE_AT + distFromCenter * 0.05 + Math.random() * 0.025;
      p.vx = (p.x - subCenterX) * 0.42 + (Math.random() - 0.5) * 52;
      p.vy = 28 + Math.random() * 82;
    }

    // 1D sand-dune heightmap along BUILT BY FUZZYKERNEL
    const BIN_SIZE = 3;
    const numBins = Math.ceil(W / BIN_SIZE) + 2;
    const pileBins = new Float32Array(numBins);

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.display = "block";

    // Instant zero-flicker handoff from DOM text to canvas grains
    brandDismissed = true;
    sandAnimating = true;
    heroBrand.classList.add("is-sand-animating", "is-hidden");
    heroBrand.setAttribute("aria-hidden", "true");
    chatShell.classList.add("has-activity");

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

      // Phase 2 trigger: break the shelf under the piled sand
      if (!shelfBroken && elapsed >= COLLAPSE_AT) {
        shelfBroken = true;
        for (let i = 0; i < titleGrains.length; i++) {
          const p = titleGrains[i];
          if (p.settled) {
            p.settled = false;
            p.vy = 60 + Math.random() * 115;
            p.vx += (Math.random() - 0.5) * 78;
          } else {
            p.vy = Math.max(p.vy, 90);
          }
        }
      }

      // Subtle downward sag on BUILT BY FUZZYKERNEL as LLUMEN AI sand lands on it
      impactImpulse *= 0.87;
      const subSagY = !shelfBroken ? Math.min(4.2, impactImpulse * 0.14) : 0;

      // 1. Update & draw LLUMEN AI sand grains
      for (let i = 0; i < titleGrains.length; i++) {
        const p = titleGrains[i];

        if (elapsed >= p.releaseAt) {
          if (!shelfBroken) {
            if (!p.settled) {
              p.vy += 1550 * p.gravityScale * dt;
              p.vx *= 0.985;
              p.x += p.vx * dt;
              p.y += p.vy * dt;

              // Land & pile up right above BUILT BY FUZZYKERNEL
              if (p.x >= subLeft && p.x <= subRight) {
                const bin = Math.max(0, Math.min(numBins - 1, Math.floor(p.x / BIN_SIZE)));
                const surfaceY = shelfY + subSagY - pileBins[bin];
                if (p.y >= surfaceY) {
                  p.y = surfaceY;
                  impactImpulse = Math.min(34, impactImpulse + 0.65);

                  if (p.bounces < 1 && Math.abs(p.vy) > 75) {
                    p.vy = -Math.abs(p.vy) * (0.16 + Math.random() * 0.16);
                    p.vx += (Math.random() - 0.5) * 125;
                    p.bounces += 1;
                  } else {
                    p.settled = true;
                    p.vy = 0;
                    p.vx = 0;
                    // Build natural sand dunes above BUILT BY FUZZYKERNEL
                    pileBins[bin] = Math.min(16, pileBins[bin] + 0.82);
                    if (bin > 0) pileBins[bin - 1] = Math.min(16, pileBins[bin - 1] + 0.36);
                    if (bin + 1 < numBins) pileBins[bin + 1] = Math.min(16, pileBins[bin + 1] + 0.36);
                  }
                }
              }
            } else {
              p.y += subSagY * 0.06;
            }
          } else {
            // Phase 2: Strong gravity fall + sand dispersal
            p.vy += 2650 * p.gravityScale * dt;
            p.vx *= 0.992;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
          }
        }

        let alpha = p.baseAlpha;
        if (elapsed > FADE_START) {
          const fadeT = (elapsed - FADE_START + p.fadeOffset) / (DURATION - FADE_START);
          alpha *= Math.max(0, 1 - fadeT * fadeT);
        }
        if (alpha <= 0.01 || p.y > H + 12) continue;

        sandCtx.fillStyle = `rgba(${p.r},${p.g},${p.b},${alpha.toFixed(3)})`;
        sandCtx.fillRect(p.x, p.y, p.size, p.size);
      }

      // 2. Update & draw BUILT BY FUZZYKERNEL grains
      for (let i = 0; i < subGrains.length; i++) {
        const p = subGrains[i];
        let drawY = p.y;

        if (!shelfBroken) {
          drawY = p.y + subSagY;
        } else if (elapsed >= p.releaseAt) {
          p.vy += 2550 * p.gravityScale * dt;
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

  const syncBrandFromState = () => {
    const hasMessages = messagesEl.children.length > 0;
    const hasTyped = promptEl.value.trim().length > 0 || isComposingText;

    if (hasMessages) {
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
   *  - Mobile: search bar slides up/down strictly with the virtual keyboard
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

  // Trigger sand collapse immediately on ANY keyboard tap inside #prompt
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

  const messagesObserver = new MutationObserver(() => {
    if (messagesEl.children.length === 0 && promptEl.value.trim().length === 0) {
      showBrand();
    } else {
      syncBrandFromState();
    }
  });
  messagesObserver.observe(messagesEl, { childList: true });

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

  if (messagesEl.children.length > 0 || promptEl.value.trim().length > 0) {
    hideBrandInstant();
  } else {
    showBrand();
  }
  syncViewportNow();
})();
