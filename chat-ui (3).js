/**
 * LLUMEN AI — Chat Viewport Lock, Mobile Keyboard Docking & 0.94s Sand-Gravity Brand Collapse
 * Save in repo root as exact filename: chat-ui.js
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

  root.classList.add("llumen-ui-ready");
  root.setAttribute("data-llumen-sand", "v9");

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
      sandCanvas.style.zIndex = "6";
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
   * Measures every character glyph box with Range API, compensating for CSS
   * letter-spacing so the DOM-to-Canvas handoff has zero horizontal shift.
   */
  const measureCharacterBoxes = (el, stageRect) => {
    const boxes = [];
    const cs = window.getComputedStyle(el);
    const letterSpacing = parseFloat(cs.letterSpacing) || 0;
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
        const glyphW = Math.max(4, r.width - letterSpacing);
        boxes.push({
          char: rendered[i],
          left: r.left - stageRect.left,
          top: r.top - stageRect.top,
          width: glyphW,
          height: r.height,
          cx: r.left - stageRect.left + glyphW * 0.5,
          cy: (r.top + r.bottom) * 0.5 - stageRect.top,
        });
      }
      if (typeof range.detach === "function") range.detach();
    }
    return boxes;
  };

  /**
   * Converts the rendered heading text into hundreds of fine sand-grain particles
   * with mineral shade variation. Includes a guaranteed glyph-box fallback if a
   * privacy shield restricts canvas pixel readback.
   */
  const sampleElementGrains = (el, stageRect, sampleScale, sizeMin, sizeMax, isDark) => {
    const cs = window.getComputedStyle(el);
    const [baseR, baseG, baseB] = parseCssColor(cs.color, isDark);
    const boxes = measureCharacterBoxes(el, stageRect);
    const W = Math.max(1, Math.ceil(stageRect.width));
    const H = Math.max(1, Math.ceil(stageRect.height));
    const particles = [];

    try {
      const off = document.createElement("canvas");
      off.width = Math.round(W * sampleScale);
      off.height = Math.round(H * sampleScale);
      const octx = off.getContext("2d", { willReadFrequently: true });

      if (octx) {
        octx.scale(sampleScale, sampleScale);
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
        const x0 = Math.max(0, Math.floor((rect.left - stageRect.left - 8) * sampleScale));
        const y0 = Math.max(0, Math.floor((rect.top - stageRect.top - 8) * sampleScale));
        const x1 = Math.min(off.width, Math.ceil((rect.right - stageRect.left + 8) * sampleScale));
        const y1 = Math.min(off.height, Math.ceil((rect.bottom - stageRect.top + 8) * sampleScale));
        const bw = x1 - x0;
        const bh = y1 - y0;

        if (bw > 0 && bh > 0) {
          const img = octx.getImageData(x0, y0, bw, bh).data;
          // Target ~2 CSS px spacing between grains for crisp visible sand
          const step = Math.max(1, Math.round(1.9 * sampleScale));

          for (let py = 0; py < bh; py += step) {
            for (let px = 0; px < bw; px += step) {
              const idx = (py * bw + px) * 4;
              const a = img[idx + 3];
              // Threshold 64 safely ignores anti-aliasing fringe and privacy-shield noise
              if (a < 64) continue;

              const shadeShift = (Math.random() - 0.45) * (isDark ? 64 : 88);
              const r = clampByte(baseR + shadeShift);
              const g = clampByte(baseG + shadeShift * 0.96);
              const b = clampByte(baseB + shadeShift * 0.88);
              const normY = py / Math.max(1, bh);

              particles.push({
                x: (x0 + px) / sampleScale + (Math.random() - 0.5) * 0.9,
                y: (y0 + py) / sampleScale + (Math.random() - 0.5) * 0.9,
                vx: (Math.random() - 0.5) * 56,
                vy: 24 + Math.random() * 56,
                size: sizeMin + Math.random() * (sizeMax - sizeMin),
                r,
                g,
                b,
                baseAlpha: Math.min(1, (a / 255) * (0.85 + Math.random() * 0.15)),
                normY,
                bounces: 0,
                settled: false,
                fadeOffset: Math.random() * 0.11,
                gravityScale: 0.84 + Math.random() * 0.34,
                isRound: Math.random() > 0.55,
              });
            }
          }
        }
      }
    } catch (_) {
      // Fallback below handles restricted canvas environments
    }

    // Guaranteed fallback: synthesize crisp sand grains inside each measured character box
    if (particles.length < 30) {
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
        const count = Math.max(16, Math.round((b.width * b.height) / 14));
        for (let k = 0; k < count; k++) {
          const rx = Math.random();
          const ry = Math.random();
          const shadeShift = (Math.random() - 0.45) * 76;
          particles.push({
            x: b.left + rx * b.width,
            y: b.top + ry * b.height,
            vx: (Math.random() - 0.5) * 56,
            vy: 24 + Math.random() * 56,
            size: sizeMin + Math.random() * (sizeMax - sizeMin),
            r: clampByte(baseR + shadeShift),
            g: clampByte(baseG + shadeShift * 0.96),
            b: clampByte(baseB + shadeShift * 0.88),
            baseAlpha: 0.86 + Math.random() * 0.14,
            normY: ry,
            bounces: 0,
            settled: false,
            fadeOffset: Math.random() * 0.11,
            gravityScale: 0.84 + Math.random() * 0.34,
            isRound: Math.random() > 0.55,
          });
        }
      }
    }

    return particles;
  };

  /**
   * Two-Phase Sand-Gravity Collapse (0.94s total — wraps up inside 0.5-1.0s):
   *  Phase 1 (0.00s -> 0.42s): "LLUMEN AI" shatters into loose sand grains and falls
   *    under sudden gravity, pouring onto and piling into granular sand dunes directly
   *    above "BUILT BY FUZZYKERNEL" (which visibly sags under the sand's weight).
   *  Phase 2 (0.42s -> 0.94s): "BUILT BY FUZZYKERNEL" breaks into sand too; both
   *    drop downward together under strong gravity and dissolve completely away.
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

    // Sample both headings into sand grains BEFORE hiding DOM text
    const titleGrains = sampleElementGrains(brandTitle, stageRect, 1.5, 1.75, 2.75, isDark);
    const subGrains = sampleElementGrains(brandSub, stageRect, 2.0, 1.15, 1.85, isDark);

    if (titleGrains.length === 0) {
      hideBrandInstant();
      return;
    }

    const subCenterX = (subRect.left + subRect.right) * 0.5 - stageRect.left;
    const subHalfW = Math.max(1, subRect.width * 0.5);
    const subLeft = subRect.left - stageRect.left - 18;
    const subRight = subRect.right - stageRect.left + 18;
    const shelfY = subRect.top - stageRect.top - 2;

    const COLLAPSE_AT = 0.42; // 420ms: BUILT BY FUZZYKERNEL gives way under the sand
    const FADE_START = 0.52;  // 520ms: falling grains begin dissolving
    const DURATION = 0.94;    // 940ms: completely vanished (strictly within 0.5-1.0s)

    for (let i = 0; i < titleGrains.length; i++) {
      const p = titleGrains[i];
      // Bottom of LLUMEN AI crumbles first so you see a real sand cascade pouring down
      p.releaseAt = (1 - p.normY) * 0.08 + Math.random() * 0.035;
    }

    for (let i = 0; i < subGrains.length; i++) {
      const p = subGrains[i];
      const distFromCenter = Math.min(1, Math.abs(p.x - subCenterX) / subHalfW);
      p.releaseAt = COLLAPSE_AT + distFromCenter * 0.055 + Math.random() * 0.025;
      p.vx = (p.x - subCenterX) * 0.46 + (Math.random() - 0.5) * 58;
      p.vy = 35 + Math.random() * 85;
    }

    // 1D sand-dune heightmap along BUILT BY FUZZYKERNEL
    const BIN_SIZE = 3;
    const numBins = Math.ceil(W / BIN_SIZE) + 2;
    const pileBins = new Float32Array(numBins);

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.display = "block";

    // Zero-flicker handoff from DOM text to canvas sand grains
    brandDismissed = true;
    sandAnimating = true;
    heroBrand.classList.add("is-sand-animating", "is-hidden");
    heroBrand.setAttribute("aria-hidden", "true");
    chatShell.classList.add("has-activity");

    let startTime = 0;
    let prevTime = 0;
    let shelfBroken = false;
    let impactImpulse = 0;

    const tick = (now) => {
      if (!sandAnimating) return;

      if (!startTime) {
        startTime = now;
        prevTime = now;
      }

      const elapsed = Math.max(0, (now - startTime) * 0.001);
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
            p.vy = 65 + Math.random() * 120;
            p.vx += (Math.random() - 0.5) * 90;
          } else {
            p.vy = Math.max(p.vy, 95);
          }
        }
      }

      // Noticeable downward sag on BUILT BY FUZZYKERNEL as LLUMEN AI sand lands on it
      impactImpulse *= 0.88;
      const subSagY = !shelfBroken ? Math.min(5.0, impactImpulse * 0.16) : 0;

      // 1. Update & draw LLUMEN AI sand grains
      for (let i = 0; i < titleGrains.length; i++) {
        const p = titleGrains[i];

        if (elapsed >= p.releaseAt) {
          if (!shelfBroken) {
            if (!p.settled) {
              p.vy += 1280 * p.gravityScale * dt;
              p.vx *= 0.982;
              p.x += p.vx * dt;
              p.y += p.vy * dt;

              // Land & pile into dunes right above BUILT BY FUZZYKERNEL
              if (p.x >= subLeft && p.x <= subRight) {
                const bin = Math.max(0, Math.min(numBins - 1, Math.floor(p.x / BIN_SIZE)));
                const surfaceY = shelfY + subSagY - pileBins[bin];
                if (p.y >= surfaceY) {
                  p.y = surfaceY;
                  impactImpulse = Math.min(36, impactImpulse + 0.7);

                  if (p.bounces < 1 && Math.abs(p.vy) > 65) {
                    p.vy = -Math.abs(p.vy) * (0.18 + Math.random() * 0.16);
                    p.vx += (Math.random() - 0.5) * 135;
                    p.bounces += 1;
                  } else {
                    p.settled = true;
                    p.vy = 0;
                    p.vx = 0;
                    pileBins[bin] = Math.min(18, pileBins[bin] + 0.85);
                    if (bin > 0) pileBins[bin - 1] = Math.min(18, pileBins[bin - 1] + 0.4);
                    if (bin + 1 < numBins) pileBins[bin + 1] = Math.min(18, pileBins[bin + 1] + 0.4);
                  }
                }
              }
            } else {
              p.y += subSagY * 0.06;
            }
          } else {
            // Phase 2: Strong gravity fall + sand scatter
            p.vy += 2450 * p.gravityScale * dt;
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
        if (p.isRound) {
          sandCtx.beginPath();
          sandCtx.arc(p.x, p.y, p.size * 0.52, 0, Math.PI * 2);
          sandCtx.fill();
        } else {
          sandCtx.fillRect(p.x, p.y, p.size, p.size);
        }
      }

      // 2. Update & draw BUILT BY FUZZYKERNEL grains
      for (let i = 0; i < subGrains.length; i++) {
        const p = subGrains[i];
        let drawY = p.y;

        if (!shelfBroken) {
          drawY = p.y + subSagY;
        } else if (elapsed >= p.releaseAt) {
          p.vy += 2350 * p.gravityScale * dt;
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

  // =========================================================
  // 3. INTRO PAGE MAGNETIC ATTACHMENT ("CHUKKED") SOUND — BUTTONS ONLY
  //    Strictly plays on clickable buttons inside #intro-view.
  //    Touch-scrolling or tapping blank background stays 100% silent.
  // =========================================================
  const introView = document.getElementById("intro-view");
  const INTRO_CLICKABLE_SELECTOR =
    'button, [role="button"], [role="switch"], [role="tab"], .mock-map-foot a';

  let magnetAudioCtx = null;
  let magnetNoiseBuf = null;
  let lastMagnetMs = 0;

  const ensureMagnetAudio = () => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!magnetAudioCtx || magnetAudioCtx.state === "closed") {
      magnetAudioCtx = new AudioCtx();
      // Pre-build a soft 24ms decaying impulse burst for magnetic contact texture
      const sr = magnetAudioCtx.sampleRate;
      const len = Math.max(1, Math.floor(sr * 0.024));
      magnetNoiseBuf = magnetAudioCtx.createBuffer(1, len, sr);
      const data = magnetNoiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.exp(-i / (sr * 0.0032));
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    if (magnetAudioCtx.state === "suspended") {
      magnetAudioCtx.resume().catch(() => {});
    }
    return magnetAudioCtx;
  };

  /**
   * Synthesizes a soft, pleasant magnetic attachment snap ("chukked"):
   *   1) Warm low-mid magnetic body pull ("chu-")
   *   2) Cushioned ceramic/metal shell resonance
   *   3) 13ms-delayed soft settle latch ("-kked")
   * Filtered through a 2.4 kHz lowpass so it feels tactile and never harsh.
   */
  const playMagneticSnap = () => {
    const nowMs = performance.now();
    if (nowMs - lastMagnetMs < 45) return;
    lastMagnetMs = nowMs;

    const ctx = ensureMagnetAudio();
    if (!ctx || !magnetNoiseBuf) return;

    const now = ctx.currentTime;

    // Warm master smoothing bus (removes any sharp/harsh clickiness)
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.62, now);

    const warmth = ctx.createBiquadFilter();
    warmth.type = "lowpass";
    warmth.frequency.setValueAtTime(2400, now);
    warmth.Q.setValueAtTime(0.7, now);

    master.connect(warmth);
    warmth.connect(ctx.destination);

    // Layer 1: Warm low-mid magnetic pull thump ("chu-")
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = "sine";
    thumpOsc.frequency.setValueAtTime(380, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(115, now + 0.036);

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.42, now + 0.003);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.044);

    thumpOsc.connect(thumpGain);
    thumpGain.connect(master);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.048);

    // Layer 2: Soft cushioned housing resonance
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = "triangle";
    bodyOsc.frequency.setValueAtTime(840, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(260, now + 0.022);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.16, now + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(master);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.03);

    // Subtle soft contact air puff
    const puffSrc = ctx.createBufferSource();
    puffSrc.buffer = magnetNoiseBuf;

    const puffFilter = ctx.createBiquadFilter();
    puffFilter.type = "bandpass";
    puffFilter.frequency.setValueAtTime(1150, now);
    puffFilter.Q.setValueAtTime(1.5, now);

    const puffGain = ctx.createGain();
    puffGain.gain.setValueAtTime(0.18, now);
    puffGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

    puffSrc.connect(puffFilter);
    puffFilter.connect(puffGain);
    puffGain.connect(master);
    puffSrc.start(now);
    puffSrc.stop(now + 0.02);

    // Layer 3: 13ms-delayed magnetic settle latch ("-kked")
    const tLatch = now + 0.013;

    const latchNoise = ctx.createBufferSource();
    latchNoise.buffer = magnetNoiseBuf;

    const latchFilter = ctx.createBiquadFilter();
    latchFilter.type = "bandpass";
    latchFilter.frequency.setValueAtTime(1450, tLatch);
    latchFilter.Q.setValueAtTime(2.2, tLatch);

    const latchNoiseGain = ctx.createGain();
    latchNoiseGain.gain.setValueAtTime(0.24, tLatch);
    latchNoiseGain.gain.exponentialRampToValueAtTime(0.0001, tLatch + 0.015);

    latchNoise.connect(latchFilter);
    latchFilter.connect(latchNoiseGain);
    latchNoiseGain.connect(master);
    latchNoise.start(tLatch);
    latchNoise.stop(tLatch + 0.02);

    const latchOsc = ctx.createOscillator();
    latchOsc.type = "sine";
    latchOsc.frequency.setValueAtTime(1260, tLatch);
    latchOsc.frequency.exponentialRampToValueAtTime(510, tLatch + 0.014);

    const latchOscGain = ctx.createGain();
    latchOscGain.gain.setValueAtTime(0.0001, tLatch);
    latchOscGain.gain.linearRampToValueAtTime(0.15, tLatch + 0.002);
    latchOscGain.gain.exponentialRampToValueAtTime(0.0001, tLatch + 0.018);

    latchOsc.connect(latchOscGain);
    latchOscGain.connect(master);
    latchOsc.start(tLatch);
    latchOsc.stop(tLatch + 0.022);
  };

  if (introView) {
    // Using "click" guarantees scrolling/dragging never triggers sound,
    // and closest(INTRO_CLICKABLE_SELECTOR) restricts it strictly to clickable buttons.
    introView.addEventListener(
      "click",
      (e) => {
        if (introView.hidden) return;
        const el = e.target && typeof e.target.closest === "function"
          ? e.target.closest(INTRO_CLICKABLE_SELECTOR)
          : null;
        if (!el || !introView.contains(el) || el.disabled) return;
        playMagneticSnap();
      },
      { capture: true }
    );
  }

  // =========================================================
  // 4. REAL AUDIO-REACTIVE HEART-RATE / ECG VOICE MONITOR
  //    Smoothly morphs the message bar (#input-morph-slot) into the live ECG
  //    monitor while recording — strictly driven by real mic PCM audio.
  // =========================================================
  const micBtn = document.getElementById("mic-btn");
  const inputMorphSlot = document.getElementById("input-morph-slot");
  const ecgPanel = document.getElementById("voice-ecg-panel");
  const ecgCanvas = document.getElementById("voice-ecg-canvas");
  const ecgLabel = document.getElementById("voice-ecg-label");
  const ecgMetrics = document.getElementById("voice-ecg-metrics");

  let ecgActive = false;
  let ecgStream = null;
  let ecgAudioCtx = null;
  let ecgAnalyser = null;
  let ecgSource = null;
  let ecgTimeData = null;
  let ecgByteData = null;
  let ecgRafId = 0;
  let ecgStartMs = 0;
  let ecgHistory = new Float32Array(260);
  let ecgLastPeakSign = 1;
  let ecgSmoothRms = 0;
  let ecgSessionToken = 0;

  const isMicButtonRecording = () => {
    if (!micBtn) return false;
    return (
      micBtn.classList.contains("listening") ||
      micBtn.getAttribute("aria-pressed") === "true"
    );
  };

  const formatDuration = (ms) => {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const secs = String(totalSec % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  };

  const drawEcgFrame = (nowMs) => {
    if (!ecgActive || !ecgCanvas) return;

    const rect = ecgCanvas.getBoundingClientRect();
    const W = Math.max(120, Math.round(rect.width));
    const H = Math.max(40, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (ecgCanvas.width !== Math.round(W * dpr) || ecgCanvas.height !== Math.round(H * dpr)) {
      ecgCanvas.width = Math.round(W * dpr);
      ecgCanvas.height = Math.round(H * dpr);
    }

    const ctx = ecgCanvas.getContext("2d");
    if (!ctx) return;

    // Sample REAL microphone audio amplitude & waveform polarity
    let instantValue = 0;
    let dbDisplay = -60;
    let liveEnergy = 0;

    if (ecgAnalyser) {
      let sumSq = 0;
      let maxAbs = 0;
      let peakSigned = 0;

      if (typeof ecgAnalyser.getFloatTimeDomainData === "function" && ecgTimeData) {
        ecgAnalyser.getFloatTimeDomainData(ecgTimeData);
        for (let i = 0; i < ecgTimeData.length; i++) {
          const s = ecgTimeData[i];
          sumSq += s * s;
          const absS = Math.abs(s);
          if (absS > maxAbs) {
            maxAbs = absS;
            peakSigned = s;
          }
        }
        const rms = Math.sqrt(sumSq / ecgTimeData.length);
        ecgSmoothRms = ecgSmoothRms * 0.45 + rms * 0.55;
      } else if (ecgByteData) {
        ecgAnalyser.getByteTimeDomainData(ecgByteData);
        for (let i = 0; i < ecgByteData.length; i++) {
          const s = (ecgByteData[i] - 128) / 128;
          sumSq += s * s;
          const absS = Math.abs(s);
          if (absS > maxAbs) {
            maxAbs = absS;
            peakSigned = s;
          }
        }
        const rms = Math.sqrt(sumSq / ecgByteData.length);
        ecgSmoothRms = ecgSmoothRms * 0.45 + rms * 0.55;
      }

      const db = ecgSmoothRms > 0.0001 ? 20 * Math.log10(ecgSmoothRms) : -60;
      dbDisplay = Math.max(-60, Math.min(0, Math.round(db)));

      // Strict noise gate: flat zero line when silent — ZERO fake animation!
      const NOISE_FLOOR = 0.007;
      if (maxAbs > NOISE_FLOOR || ecgSmoothRms > NOISE_FLOOR) {
        const normalizedPeak = Math.min(1, Math.pow(maxAbs * 2.6, 0.78));
        const normalizedRms = Math.min(1, ecgSmoothRms * 5.2);
        liveEnergy = Math.max(normalizedPeak, normalizedRms);

        const sign = peakSigned !== 0 ? Math.sign(peakSigned) : -ecgLastPeakSign;
        ecgLastPeakSign = sign;
        instantValue = Math.max(-1, Math.min(1, sign * liveEnergy));
      } else {
        instantValue = 0;
        liveEnergy = 0;
      }
    }

    // Shift scrolling ECG buffer left by 1 sample & append the live sample
    ecgHistory.copyWithin(0, 1);
    ecgHistory[ecgHistory.length - 1] = instantValue;

    if (ecgMetrics) {
      ecgMetrics.textContent = `${dbDisplay} dB · ${formatDuration(nowMs - ecgStartMs)}`;
    }

    const isDark = root.classList.contains("dark-mode");
    const midY = H * 0.5;
    const maxAmp = H * 0.42;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 1. Heart-rate monitor background grid
    const minorStep = 12;
    ctx.lineWidth = 1;
    ctx.strokeStyle = isDark ? "rgba(255, 255, 255, 0.045)" : "rgba(9, 9, 11, 0.05)";
    ctx.beginPath();
    for (let x = 0; x <= W; x += minorStep) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
    }
    for (let y = 0; y <= H; y += minorStep) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
    }
    ctx.stroke();

    // Center baseline
    ctx.strokeStyle = isDark ? "rgba(255, 255, 255, 0.12)" : "rgba(9, 9, 11, 0.12)";
    ctx.beginPath();
    ctx.moveTo(0, midY + 0.5);
    ctx.lineTo(W, midY + 0.5);
    ctx.stroke();

    // 2. Real-time scrolling ECG waveform trace with phosphor trail
    const len = ecgHistory.length;
    const traceRightX = W - 10;
    const dx = traceRightX / (len - 1);

    const grad = ctx.createLinearGradient(0, 0, traceRightX, 0);
    if (isDark) {
      grad.addColorStop(0, "rgba(244, 244, 245, 0.12)");
      grad.addColorStop(0.55, "rgba(244, 244, 245, 0.65)");
      grad.addColorStop(1, "rgba(255, 255, 255, 1)");
    } else {
      grad.addColorStop(0, "rgba(9, 9, 11, 0.12)");
      grad.addColorStop(0.55, "rgba(9, 9, 11, 0.68)");
      grad.addColorStop(1, "rgba(9, 9, 11, 1)");
    }

    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = isDark
      ? `rgba(255, 255, 255, ${(0.25 + liveEnergy * 0.65).toFixed(2)})`
      : `rgba(9, 9, 11, ${(0.14 + liveEnergy * 0.35).toFixed(2)})`;
    ctx.shadowBlur = 4 + liveEnergy * 10;

    ctx.beginPath();
    for (let i = 0; i < len; i++) {
      const x = i * dx;
      const y = midY - ecgHistory[i] * maxAmp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // 3. Leading live pulse dot at the active edge
    const headY = midY - ecgHistory[len - 1] * maxAmp;
    const dotRadius = 3 + liveEnergy * 2.2;
    ctx.beginPath();
    ctx.fillStyle = liveEnergy > 0.12 ? "#ef4444" : isDark ? "#ffffff" : "#09090b";
    ctx.shadowColor = liveEnergy > 0.12 ? "rgba(239, 68, 68, 0.85)" : "transparent";
    ctx.shadowBlur = liveEnergy > 0.12 ? 10 : 0;
    ctx.arc(traceRightX, headY, dotRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ecgRafId = window.requestAnimationFrame(drawEcgFrame);
  };

  const stopVoiceEcg = () => {
    ecgSessionToken += 1;
    ecgActive = false;
    if (ecgRafId) {
      window.cancelAnimationFrame(ecgRafId);
      ecgRafId = 0;
    }
    if (ecgSource) {
      try { ecgSource.disconnect(); } catch (_) {}
      ecgSource = null;
    }
    if (ecgAnalyser) {
      try { ecgAnalyser.disconnect(); } catch (_) {}
      ecgAnalyser = null;
    }
    if (ecgStream) {
      ecgStream.getTracks().forEach((track) => {
        try { track.stop(); } catch (_) {}
      });
      ecgStream = null;
    }
    if (ecgAudioCtx) {
      try { ecgAudioCtx.close(); } catch (_) {}
      ecgAudioCtx = null;
    }
    ecgTimeData = null;
    ecgByteData = null;
    ecgSmoothRms = 0;
    ecgHistory.fill(0);

    // Smoothly morph ECG monitor back into the message bar
    if (inputMorphSlot) inputMorphSlot.classList.remove("is-recording");
    if (chatForm) chatForm.classList.remove("is-recording");
    if (ecgPanel) ecgPanel.setAttribute("aria-hidden", "true");
    if (promptEl) promptEl.removeAttribute("aria-hidden");
  };

  const acquireMicStreamWithRetry = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("UNSUPPORTED");
    }
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (_) {
      await new Promise((r) => window.setTimeout(r, 220));
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    }
  };

  const startVoiceEcg = async () => {
    if (ecgActive || !ecgPanel || !ecgCanvas) return;

    const myToken = ++ecgSessionToken;
    ecgActive = true;
    ecgStartMs = performance.now();
    ecgSmoothRms = 0;
    ecgHistory.fill(0);

    // Smoothly morph the message bar into the ECG monitor
    if (inputMorphSlot) inputMorphSlot.classList.add("is-recording");
    if (chatForm) chatForm.classList.add("is-recording");
    ecgPanel.setAttribute("aria-hidden", "false");
    if (promptEl) promptEl.setAttribute("aria-hidden", "true");

    if (ecgLabel) ecgLabel.textContent = "LIVE VOICE MONITOR";
    if (ecgMetrics) ecgMetrics.textContent = "-60 dB · 00:00";

    // Draw flat baseline immediately while mic stream initializes
    ecgRafId = window.requestAnimationFrame(drawEcgFrame);

    try {
      const stream = await acquireMicStreamWithRetry();
      if (!ecgActive || myToken !== ecgSessionToken) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) throw new Error("NO_AUDIO_CTX");

      ecgStream = stream;
      ecgAudioCtx = new AudioCtx();
      if (ecgAudioCtx.state === "suspended") {
        await ecgAudioCtx.resume();
      }
      if (!ecgActive || myToken !== ecgSessionToken) {
        stopVoiceEcg();
        return;
      }

      ecgSource = ecgAudioCtx.createMediaStreamSource(stream);
      ecgAnalyser = ecgAudioCtx.createAnalyser();
      ecgAnalyser.fftSize = 1024;
      ecgAnalyser.smoothingTimeConstant = 0.2;
      ecgSource.connect(ecgAnalyser);

      ecgTimeData = new Float32Array(ecgAnalyser.fftSize);
      ecgByteData = new Uint8Array(ecgAnalyser.fftSize);
    } catch (_) {
      if (!ecgActive || myToken !== ecgSessionToken) return;
      // Honest flatline if OS/browser blocks simultaneous mic access — never fake motion
      if (ecgLabel) ecgLabel.textContent = "MIC STREAM BLOCKED";
    }
  };

  const syncVoiceEcg = () => {
    if (!micBtn || !ecgPanel) return;
    if (isMicButtonRecording()) {
      startVoiceEcg();
    } else {
      stopVoiceEcg();
    }
  };

  if (micBtn && ecgPanel) {
    const micObserver = new MutationObserver(syncVoiceEcg);
    micObserver.observe(micBtn, {
      attributes: true,
      attributeFilter: ["class", "aria-pressed"],
    });

    if (chatForm) {
      chatForm.addEventListener("submit", () => {
        window.setTimeout(syncVoiceEcg, 60);
      });
    }
    window.addEventListener("pagehide", stopVoiceEcg);
  }

  if (messagesEl.children.length > 0 || promptEl.value.trim().length > 0) {
    hideBrandInstant();
  } else {
    showBrand();
  }
  syncViewportNow();
  syncVoiceEcg();
})();
