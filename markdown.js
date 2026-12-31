const ALLOWED_IMAGE_DATA_RE =
  /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const ALLOWED_EXTERNAL_URL_RE = /^https?:\/\//i;
const ALLOWED_IMAGE_HOSTS = new Set(["image.pollinations.ai"]);

let domPurifyHookRegistered = false;

function ensureDomPurifyHooks() {
  if (domPurifyHookRegistered || !window.DOMPurify?.addHook) return;
  window.DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A") {
      const href = node.getAttribute("href") || "";
      if (ALLOWED_EXTERNAL_URL_RE.test(href)) {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      } else {
        node.removeAttribute("target");
        node.removeAttribute("rel");
      }
    }
  });
  domPurifyHookRegistered = true;
}

export function isSafeImageSrc(src, { allowBlob = true } = {}) {
  if (typeof src !== "string") return false;
  const trimmed = src.trim();
  if (!trimmed) return false;

  if (ALLOWED_IMAGE_DATA_RE.test(trimmed)) {
    const payload = trimmed.split(",")[1] || "";
    return payload.length % 4 !== 1;
  }

  if (allowBlob && /^blob:https?:\/\//i.test(trimmed)) {
    return true;
  }

  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.protocol !== "https:") return false;
    return ALLOWED_IMAGE_HOSTS.has(parsed.hostname);
  } catch (_) {
    return false;
  }
}

export function sanitizeMarkdown(markdownText, { copyIconSvg, checkIconSvg, onCopyCode } = {}) {
  const normalized = String(markdownText || "").replace(/\r\n?/g, "\n");
  const holder = document.createElement("div");

  if (window.marked && window.DOMPurify) {
    ensureDomPurifyHooks();
    const rawHtml = window.marked.parse(normalized, { gfm: true, breaks: true });
    holder.innerHTML = window.DOMPurify.sanitize(rawHtml, {
      ALLOWED_TAGS: [
        "p", "br", "hr", "h1", "h2", "h3", "ul", "ol", "li",
        "blockquote", "code", "pre", "strong", "em", "a", "img",
        "table", "thead", "tbody", "tr", "th", "td",
      ],
      ALLOWED_ATTR: ["href", "src", "alt", "target", "rel", "class", "loading", "decoding", "referrerpolicy"],
      ALLOW_DATA_ATTR: false,
      FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form", "input"],
    });
  } else {
    holder.textContent = normalized;
  }

  holder.querySelectorAll("a").forEach((anchor) => {
    const href = anchor.getAttribute("href") || "";
    if (!ALLOWED_EXTERNAL_URL_RE.test(href)) {
      anchor.replaceWith(document.createTextNode(anchor.textContent || ""));
      return;
    }
    anchor.setAttribute("target", "_blank");
    anchor.setAttribute("rel", "noopener noreferrer");
  });

  holder.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src") || "";
    if (!isSafeImageSrc(src, { allowBlob: false })) {
      img.remove();
      return;
    }
    img.classList.add("generated-msg-image");
    img.setAttribute("loading", "eager");
    img.setAttribute("decoding", "async");
    img.setAttribute("referrerpolicy", "no-referrer");
  });

  const bareUrlRe = /\bhttps?:\/\/[^\s<>"')]+/gi;
  const walker = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let currentNode;
  while ((currentNode = walker.nextNode())) {
    const parent = currentNode.parentElement;
    if (!parent || parent.closest("a, code, pre")) continue;
    if (bareUrlRe.test(currentNode.nodeValue || "")) {
      textNodes.push(currentNode);
    }
    bareUrlRe.lastIndex = 0;
  }

  textNodes.forEach((node) => {
    const text = node.nodeValue || "";
    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    bareUrlRe.lastIndex = 0;
    let match;
    while ((match = bareUrlRe.exec(text)) !== null) {
      const rawUrl = match[0].replace(/[.,;:!?]+$/, "");
      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      if (ALLOWED_EXTERNAL_URL_RE.test(rawUrl)) {
        const a = document.createElement("a");
        a.href = rawUrl;
        a.textContent = rawUrl;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        frag.appendChild(a);
      } else {
        frag.appendChild(document.createTextNode(match[0]));
      }
      lastIndex = match.index + rawUrl.length;
      if (match[0].length > rawUrl.length) {
        frag.appendChild(document.createTextNode(match[0].slice(rawUrl.length)));
      }
    }
    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    node.replaceWith(frag);
  });

  holder.querySelectorAll("code").forEach((codeEl) => {
    if (!codeEl.closest("pre")) {
      codeEl.classList.add("inline-code");
    }
  });

  holder.querySelectorAll("pre").forEach((pre) => {
    if (pre.parentElement?.classList.contains("code-block")) return;
    const codeEl = pre.querySelector("code");
    const codeText = codeEl ? codeEl.textContent || "" : pre.textContent || "";
    const langMatch = codeEl?.className?.match(/language-([a-zA-Z0-9_-]+)/);
    const lang = langMatch ? langMatch[1] : "code";

    const block = document.createElement("div");
    block.className = "code-block";

    const header = document.createElement("div");
    header.className = "code-header";

    const langSpan = document.createElement("span");
    langSpan.textContent = lang;
    header.appendChild(langSpan);

    if (typeof onCopyCode === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "code-copy-btn";
      btn.innerHTML = `${copyIconSvg || ""}<span>Copy</span>`;
      btn.addEventListener("click", async () => {
        const ok = await onCopyCode(codeText);
        if (ok) {
          btn.classList.add("copied");
          btn.innerHTML = `${checkIconSvg || ""}<span>Copied</span>`;
          setTimeout(() => {
            btn.classList.remove("copied");
            btn.innerHTML = `${copyIconSvg || ""}<span>Copy</span>`;
          }, 1600);
        }
      });
      header.appendChild(btn);
    }

    pre.replaceWith(block);
    block.appendChild(header);
    block.appendChild(pre);
  });

  holder.querySelectorAll("table").forEach((table) => {
    if (table.parentElement?.classList.contains("table-wrap")) return;
    const wrap = document.createElement("div");
    wrap.className = "table-wrap";
    table.replaceWith(wrap);
    wrap.appendChild(table);
  });

  return holder;
}

window.LlumenMarkdown = { isSafeImageSrc, sanitizeMarkdown };
