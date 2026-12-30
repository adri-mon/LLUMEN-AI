/**
 * LLUMEN AI — Chat Viewport Lock, Mobile Keyboard Docking,
 * 0.94s Sand-Gravity Brand Collapse, Single-Click Magnetic Snap Audio & ECG Monitor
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
  const micBtn = document.getElementById("mic-btn");
  const inputMorphSlot = document.getElementById("input-morph-slot");
  const ecgPanel = document.getElementById("voice-ecg-panel");
  const ecgCanvas = document.getElementById("voice-ecg-canvas");
  const ecgLabel = document.getElementById("voice-ecg-label");
  const ecgMetrics = document.getElementById("voice-ecg-metrics");

  if (!chatShell || !messagesEl || !promptEl) return;

  root.classList.add("llumen-ui-ready");
  root.setAttribute("data-llumen-sand", "v10");

  let rafViewportId = 0;
  let baselineHeight = window.innerHeight;
  let isComposingText = false;

  const markIntroRevealsVisible = () => {
    document.querySelectorAll("[data-reveal]").forEach((el) => {
      el.classList.add("is-visible");
    });
  };
  markIntroRevealsVisible();

  // Single-sound magnetic snap on click (no double sound on pointerdown + click)
  const SOUND_TARGET_SELECTOR =
    '#intro-view button, #intro-view [role="button"], #intro-view [role="switch"], #intro-view [role="tab"], #intro-view .mock-map-foot a, #theme-toggle, #intro-theme-toggle';

  let magnetAudioCtx = null;
  let magnetNoiseBuf = null;
  let lastSoundTriggerMs = 0;

  const ensureMagnetAudio = () => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!magnetAudioCtx || magnetAudioCtx.state === "closed") {
      magnetAudioCtx = new AudioCtx();
      const sr = magnetAudioCtx.sampleRate;
      const len = Math.max(1, Math.floor(sr * 0.024));
      magnetNoiseBuf = magnetAudioCtx.createBuffer(1, len, sr);
      const data = magnetNoiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.0032));
      }
    }
    if (magnetAudioCtx.state === "suspended") {
      magnetAudioCtx.resume().catch(() => {});
    }
    return magnetAudioCtx;
  };

  const playMagneticSnap = () => {
    const ctx = ensureMagnetAudio();
    if (!ctx || !magnetNoiseBuf) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.65, now);

    const warmth = ctx.createBiquadFilter();
    warmth.type = "lowpass";
    warmth.frequency.setValueAtTime(2400, now);
    warmth.Q.setValueAtTime(0.7, now);
    master.connect(warmth);
    warmth.connect(ctx.destination);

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

    const tLatch = now + 0.013;
    const latchNoise = ctx.createBufferSource();
    latchNoise.buffer = magnetNoiseBuf;
    const latchFilter = ctx.createBiquadFilter();
    latchFilter.type = "bandpass";
    latchFilter.frequency.setValueAtTime(1450, tLatch);
    latchFilter.Q.setValueAtTime(2.2, tLatch);
    const latchGain = ctx.createGain();
    latchGain.gain.setValueAtTime(0.24, tLatch);
    latchGain.gain.exponentialRampToValueAtTime(0.0001, tLatch + 0.015);
    latchNoise.connect(latchFilter);
    latchFilter.connect(latchGain);
    latchGain.connect(master);
    latchNoise.start(tLatch);
    latchNoise.stop(tLatch + 0.02);
  };

  document.addEventListener(
    "click",
    (e) => {
      const el = e.target && typeof e.target.closest === "function"
        ? e.target.closest(SOUND_TARGET_SELECTOR)
        : null;
      if (!el || el.disabled) return;
      const now = performance.now();
      if (now - lastSoundTriggerMs < 140) return;
      lastSoundTriggerMs = now;
      ensureMagnetAudio();
      playMagneticSnap();
    },
    { capture: true, passive: true }
  );

  // Sand-gravity collapse
  let sandCanvas = null, sandCtx = null, sandRafId = 0, sandAnimating = false, brandDismissed = false, restoreTimerId = 0;
  const isChatVisible = () => !chatShell.hidden;
  const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const parseCssColor = (c, fb) => {
    const m = String(c || "").match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : (fb ? [244, 244, 245] : [9, 9, 11]);
  };

  const ensureSandCanvas = () => {
    if (!chatStage) return null;
    if (!sandCanvas) {
      sandCanvas = document.createElement("canvas");
      sandCanvas.id = "brand-sand-canvas";
      sandCanvas.className = "brand-sand-canvas";
      sandCanvas.setAttribute("aria-hidden", "true");
      sandCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:8;display:none;";
      chatStage.appendChild(sandCanvas);
      sandCtx = sandCanvas.getContext("2d");
    }
    return sandCanvas;
  };

  const stopSandAnimation = () => {
    if (sandRafId) { window.cancelAnimationFrame(sandRafId); sandRafId = 0; }
    sandAnimating = false;
    if (sandCanvas && sandCtx) {
      sandCtx.setTransform(1, 0, 0, 1, 0, 0);
      sandCtx.clearRect(0, 0, sandCanvas.width, sandCanvas.height);
      sandCanvas.style.display = "none";
    }
    heroBrand?.classList.remove("is-sand-animating");
  };

  const hideBrandInstant = () => {
    clearTimeout(restoreTimerId);
    stopSandAnimation();
    brandDismissed = true;
    chatShell.classList.add("has-activity");
    heroBrand?.classList.add("is-hidden");
    heroBrand?.setAttribute("aria-hidden", "true");
  };

  const showBrand = () => {
    clearTimeout(restoreTimerId);
    stopSandAnimation();
    brandDismissed = false;
    chatShell.classList.remove("has-activity");
    heroBrand?.classList.remove("is-hidden", "is-sand-animating");
    heroBrand?.setAttribute("aria-hidden", "false");
  };

  const buildFallbackGrains = (el, stageRect, count, sizeMin, sizeMax, isDark) => {
    const [baseR, baseG, baseB] = parseCssColor(window.getComputedStyle(el).color, isDark);
    const r = el.getBoundingClientRect();
    const left = r.left - stageRect.left, top = r.top - stageRect.top;
    const width = Math.max(40, r.width), height = Math.max(14, r.height);
    return Array.from({ length: count }, () => {
      const ry = Math.random();
      const shade = (Math.random() - 0.45) * (isDark ? 64 : 88);
      return {
        x: left + Math.random() * width,
        y: top + ry * height,
        vx: (Math.random() - 0.5) * 56,
        vy: 24 + Math.random() * 56,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        r: clampByte(baseR + shade),
        g: clampByte(baseG + shade * 0.96),
        b: clampByte(baseB + shade * 0.88),
        baseAlpha: 0.85 + Math.random() * 0.15,
        normY: ry,
        bounces: 0,
        settled: false,
        fadeOffset: Math.random() * 0.11,
        gravityScale: 0.84 + Math.random() * 0.34,
        isRound: Math.random() > 0.55,
      };
    });
  };

  const triggerBrandSandCollapse = (force = false) => {
    clearTimeout(restoreTimerId);
    if (!force && (brandDismissed || sandAnimating)) return;
    if (!isChatVisible() || !chatStage || !heroBrand || !brandTitle || !brandSub) { hideBrandInstant(); return; }
    const stageRect = chatStage.getBoundingClientRect();
    const titleRect = brandTitle.getBoundingClientRect();
    const subRect = brandSub.getBoundingClientRect();
    if (stageRect.width < 20 || stageRect.height < 20 || titleRect.width < 4) { hideBrandInstant(); return; }
    const canvas = ensureSandCanvas();
    if (!canvas || !sandCtx) { hideBrandInstant(); return; }

    const W = stageRect.width, H = stageRect.height, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const isDark = root.classList.contains("dark-mode");
    const titleGrains = buildFallbackGrains(brandTitle, stageRect, 340, 1.75, 2.75, isDark);
    const subGrains = buildFallbackGrains(brandSub, stageRect, 140, 1.15, 1.85, isDark);
    const subCenterX = (subRect.left + subRect.right) * 0.5 - stageRect.left;
    const subHalfW = Math.max(1, subRect.width * 0.5);
    const subLeft = subRect.left - stageRect.left - 18, subRight = subRect.right - stageRect.left + 18;
    const shelfY = subRect.top - stageRect.top - 2;
    const COLLAPSE_AT = 0.42, FADE_START = 0.52, DURATION = 0.94;

    titleGrains.forEach((p) => { p.releaseAt = (1 - p.normY) * 0.08 + Math.random() * 0.035; });
    subGrains.forEach((p) => {
      const dist = Math.min(1, Math.abs(p.x - subCenterX) / subHalfW);
      p.releaseAt = COLLAPSE_AT + dist * 0.055 + Math.random() * 0.025;
      p.vx = (p.x - subCenterX) * 0.46 + (Math.random() - 0.5) * 58;
      p.vy = 35 + Math.random() * 85;
    });

    const BIN_SIZE = 3, pileBins = new Float32Array(Math.ceil(W / BIN_SIZE) + 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.display = "block";
    brandDismissed = true; sandAnimating = true;
    heroBrand.classList.add("is-sand-animating", "is-hidden"); heroBrand.setAttribute("aria-hidden", "true");
    chatShell.classList.add("has-activity");

    let startTime = 0, prevTime = 0, shelfBroken = false, impactImpulse = 0;
    const tick = (now) => {
      if (!sandAnimating) return;
      if (!startTime) { startTime = now; prevTime = now; }
      const elapsed = Math.max(0, (now - startTime) * 0.001);
      const dt = Math.min(0.033, Math.max(0.004, (now - prevTime) * 0.001));
      prevTime = now;
      if (elapsed >= DURATION) { stopSandAnimation(); return; }

      sandCtx.setTransform(dpr, 0, 0, dpr, 0, 0); sandCtx.clearRect(0, 0, W, H);
      if (!shelfBroken && elapsed >= COLLAPSE_AT) {
        shelfBroken = true;
        titleGrains.forEach((p) => { p.settled = false; p.vy = Math.max(p.vy, 110); p.vx += (Math.random() - 0.5) * 90; });
      }
      impactImpulse *= 0.88;
      const subSagY = !shelfBroken ? Math.min(5.0, impactImpulse * 0.16) : 0;

      for (const p of titleGrains) {
        if (elapsed >= p.releaseAt) {
          if (!shelfBroken) {
            if (!p.settled) {
              p.vy += 1280 * p.gravityScale * dt; p.vx *= 0.982; p.x += p.vx * dt; p.y += p.vy * dt;
              if (p.x >= subLeft && p.x <= subRight) {
                const bin = Math.max(0, Math.min(pileBins.length - 1, Math.floor(p.x / BIN_SIZE)));
                const surfaceY = shelfY + subSagY - pileBins[bin];
                if (p.y >= surfaceY) {
                  p.y = surfaceY; impactImpulse = Math.min(36, impactImpulse + 0.7);
                  if (p.bounces < 1 && Math.abs(p.vy) > 65) { p.vy = -Math.abs(p.vy) * 0.22; p.vx += (Math.random() - 0.5) * 135; p.bounces += 1; }
                  else { p.settled = true; p.vy = 0; p.vx = 0; pileBins[bin] = Math.min(18, pileBins[bin] + 0.85); }
                }
              }
            }
          } else { p.vy += 2450 * p.gravityScale * dt; p.vx *= 0.992; p.x += p.vx * dt; p.y += p.vy * dt; }
        }
        let alpha = p.baseAlpha;
        if (elapsed > FADE_START) { const ft = (elapsed - FADE_START + p.fadeOffset) / (DURATION - FADE_START); alpha *= Math.max(0, 1 - ft * ft); }
        if (alpha <= 0.01 || p.y > H + 12) continue;
        sandCtx.fillStyle = `rgba(${p.r},${p.g},${p.b},${alpha.toFixed(3)})`;
        if (p.isRound) { sandCtx.beginPath(); sandCtx.arc(p.x, p.y, p.size * 0.52, 0, Math.PI * 2); sandCtx.fill(); }
        else sandCtx.fillRect(p.x, p.y, p.size, p.size);
      }

      for (const p of subGrains) {
        let drawY = p.y + subSagY;
        if (shelfBroken && elapsed >= p.releaseAt) { p.vy += 2350 * p.gravityScale * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; drawY = p.y; }
        let alpha = p.baseAlpha;
        if (elapsed > FADE_START + 0.04) { const ft = (elapsed - (FADE_START + 0.04) + p.fadeOffset) / (DURATION - (FADE_START + 0.04)); alpha *= Math.max(0, 1 - ft * ft); }
        if (alpha <= 0.01 || drawY > H + 12) continue;
        sandCtx.fillStyle = `rgba(${p.r},${p.g},${p.b},${alpha.toFixed(3)})`;
        sandCtx.fillRect(p.x, drawY, p.size, p.size);
      }
      sandRafId = window.requestAnimationFrame(tick);
    };
    sandRafId = window.requestAnimationFrame(tick);
  };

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
    const height = vv ? Math.round(vv.height) : window.innerHeight;
    const offsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
    if (height > baselineHeight) baselineHeight = height;
    root.style.setProperty("--vv-height", `${height}px`);
    root.style.setProperty("--vv-top", `${offsetTop}px`);
    const inset = Math.max(window.innerHeight, baselineHeight) - height;
    root.classList.toggle(
      "keyboard-open",
      window.matchMedia("(pointer: coarse)").matches &&
        (inset > 120 || (document.activeElement === promptEl && inset > 60))
    );
    if (window.scrollY !== 0) window.scrollTo(0, 0);
  };
  const scheduleViewportSync = () => { if (!rafViewportId) rafViewportId = window.requestAnimationFrame(syncViewportNow); };

  const IGNORED_BRAND_KEYS = new Set([
    "Shift", "Control", "Alt", "Meta", "CapsLock", "Tab", "Escape",
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
    "Backspace", "Delete",
  ]);

  const onPromptTyping = (e) => {
    if (!isChatVisible() || messagesEl.children.length > 0) return;
    if (e?.type === "keydown") {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (IGNORED_BRAND_KEYS.has(e.key)) return;
    }
    if (e?.type === "beforeinput") {
      if (String(e.inputType || "").startsWith("delete")) return;
    }
    if (!brandDismissed && !sandAnimating) triggerBrandSandCollapse(false);
  };

  promptEl.addEventListener("keydown", onPromptTyping, { capture: true });
  promptEl.addEventListener("beforeinput", onPromptTyping);
  promptEl.addEventListener("input", () => {
    if (promptEl.value.trim().length > 0) {
      onPromptTyping({ type: "input" });
    } else if (!isComposingText && messagesEl.children.length === 0) {
      showBrand();
    }
  });
  promptEl.addEventListener("compositionstart", () => { isComposingText = true; });
  promptEl.addEventListener("compositionupdate", (e) => {
    isComposingText = Boolean(e.data && e.data.length > 0);
    if (isComposingText) onPromptTyping({ type: "compositionupdate" });
  });
  promptEl.addEventListener("compositionend", () => { isComposingText = false; });

  new MutationObserver(() => {
    baselineHeight = window.innerHeight;
    markIntroRevealsVisible();
    if (isChatVisible() && messagesEl.children.length === 0 && !promptEl.value.trim()) showBrand();
    scheduleViewportSync();
  }).observe(chatShell, { attributes: true, attributeFilter: ["hidden"] });

  new MutationObserver(() => {
    if (messagesEl.children.length > 0) hideBrandInstant();
    else if (!promptEl.value.trim()) showBrand();
  }).observe(messagesEl, { childList: true });

  ["new-chat-btn", "clear-history-btn"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => window.requestAnimationFrame(() => {
      if (messagesEl.children.length === 0 && !promptEl.value.trim()) showBrand();
    }));
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", scheduleViewportSync);
    window.visualViewport.addEventListener("scroll", scheduleViewportSync);
  }
  window.addEventListener("resize", scheduleViewportSync);

  // ECG voice monitor
  let ecgActive = false, ecgStream = null, ecgAudioCtx = null, ecgAnalyser = null, ecgSource = null, ecgTimeData = null, ecgRafId = 0, ecgStartMs = 0, ecgHistory = new Float32Array(260), ecgSmoothRms = 0, ecgSessionToken = 0;

  const stopVoiceEcg = () => {
    ecgSessionToken += 1; ecgActive = false;
    if (ecgRafId) { window.cancelAnimationFrame(ecgRafId); ecgRafId = 0; }
    ecgSource?.disconnect?.(); ecgAnalyser?.disconnect?.();
    ecgStream?.getTracks?.().forEach((t) => t.stop());
    ecgAudioCtx?.close?.().catch?.(() => {});
    ecgSource = ecgAnalyser = ecgStream = ecgAudioCtx = ecgTimeData = null;
    ecgSmoothRms = 0; ecgHistory.fill(0);
    inputMorphSlot?.classList.remove("is-recording"); chatForm?.classList.remove("is-recording");
    ecgPanel?.setAttribute("aria-hidden", "true"); promptEl.removeAttribute("aria-hidden");
    micBtn?.classList.remove("listening"); micBtn?.setAttribute("aria-pressed", "false");
  };

  const drawEcgFrame = (nowMs) => {
    if (!ecgActive || !ecgCanvas) return;
    const rect = ecgCanvas.getBoundingClientRect();
    const W = Math.max(120, Math.round(rect.width)), H = Math.max(40, Math.round(rect.height)), dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (ecgCanvas.width !== Math.round(W * dpr) || ecgCanvas.height !== Math.round(H * dpr)) { ecgCanvas.width = Math.round(W * dpr); ecgCanvas.height = Math.round(H * dpr); }
    const ctx = ecgCanvas.getContext("2d");
    if (!ctx) return;
    let peak = 0, sumSq = 0;
    if (ecgAnalyser && ecgTimeData) {
      ecgAnalyser.getFloatTimeDomainData(ecgTimeData);
      for (const s of ecgTimeData) { sumSq += s * s; if (Math.abs(s) > Math.abs(peak)) peak = s; }
      ecgSmoothRms = ecgSmoothRms * 0.45 + Math.sqrt(sumSq / ecgTimeData.length) * 0.55;
    }
    const db = ecgSmoothRms > 0.0001 ? Math.max(-60, Math.min(0, Math.round(20 * Math.log10(ecgSmoothRms)))) : -60;
    ecgHistory.copyWithin(0, 1);
    ecgHistory[ecgHistory.length - 1] = Math.abs(peak) > 0.007 ? Math.max(-1, Math.min(1, peak * 2.8)) : 0;
    const sec = Math.max(0, Math.floor((nowMs - ecgStartMs) / 1000));
    if (ecgMetrics) ecgMetrics.textContent = `${db} dB · ${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
    const midY = H * 0.5, dx = (W - 10) / (ecgHistory.length - 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = root.classList.contains("dark-mode") ? "#f4f4f5" : "#09090b"; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < ecgHistory.length; i++) { const y = midY - ecgHistory[i] * H * 0.42; if (i === 0) ctx.moveTo(0, y); else ctx.lineTo(i * dx, y); }
    ctx.stroke();
    ecgRafId = window.requestAnimationFrame(drawEcgFrame);
  };

  const startVoiceEcg = async () => {
    if (ecgActive || !ecgPanel || !ecgCanvas) return;
    const token = ++ecgSessionToken; ecgActive = true; ecgStartMs = performance.now(); ecgSmoothRms = 0; ecgHistory.fill(0);
    inputMorphSlot?.classList.add("is-recording"); chatForm?.classList.add("is-recording");
    ecgPanel.setAttribute("aria-hidden", "false"); promptEl.setAttribute("aria-hidden", "true");
    micBtn?.classList.add("listening"); micBtn?.setAttribute("aria-pressed", "true");
    if (ecgLabel) ecgLabel.textContent = "LIVE VOICE MONITOR";
    ecgRafId = window.requestAnimationFrame(drawEcgFrame);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!ecgActive || token !== ecgSessionToken) { stream.getTracks().forEach((t) => t.stop()); return; }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ecgStream = stream; ecgAudioCtx = new AudioCtx();
      if (ecgAudioCtx.state === "suspended") await ecgAudioCtx.resume();
      ecgSource = ecgAudioCtx.createMediaStreamSource(stream);
      ecgAnalyser = ecgAudioCtx.createAnalyser(); ecgAnalyser.fftSize = 1024; ecgAnalyser.smoothingTimeConstant = 0.2;
      ecgSource.connect(ecgAnalyser); ecgTimeData = new Float32Array(ecgAnalyser.fftSize);
    } catch (_) { if (ecgActive && token === ecgSessionToken && ecgLabel) ecgLabel.textContent = "MIC STREAM BLOCKED"; }
  };

  if (micBtn && ecgPanel) {
    micBtn.addEventListener("click", () => (ecgActive ? stopVoiceEcg() : startVoiceEcg()));
    window.addEventListener("pagehide", stopVoiceEcg);
  }

  if (messagesEl.children.length > 0 || promptEl.value.trim().length > 0) hideBrandInstant();
  else showBrand();
  syncViewportNow();
})();
