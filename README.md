# LLUMEN AI

<p align="center">
  <strong>Obsidian Liquid Glass. Real-Time Grounding. Zero Noise.</strong><br />
  A monochrome, privacy-first AI chat workspace engineered under <strong>FuzzyKernel</strong> — pairing a static GitHub Pages frontend with a FastAPI backend on Render, OpenRouter reasoning/vision routing, keyless live grounding, and embedded Leaflet map cards.
</p>

---

## Overview

**LLUMEN AI** is built to deliver fast, grounded answers inside a quiet, distraction-free interface. It combines live web search, document and image analysis, voice dictation, and interactive location previews without requiring users to supply their own API keys.

### Core Capabilities
- **Real-Time Grounding** — Pulls current headlines and context using Google News RSS, optional Jina Reader excerpts, and Wikipedia summaries, displaying sanitized source chips with publisher domains.
- **Interactive Maps** — Geocodes place queries through Nominatim (with optional Geoapify fallback) and renders grayscale Leaflet map cards with OpenStreetMap links directly in the conversation.
- **Multimodal Attachments** — Upload PDFs (text extraction up to `8 MB`, `30` pages, `20,000` characters) or images (`PNG`, `JPEG`, `WEBP`, `GIF`) for grounded Q&A and vision analysis via `/api/attach`.
- **NDJSON Streaming & Stop Control** — Streams token-by-token responses from `/api/chat/stream` with automatic fallback to `/api/chat`. Clicking **Stop** cancels the request and disconnects the upstream stream.
- **Voice Input & Exports** — Built-in browser speech recognition paired with a live audio-reactive waveform monitor, plus menu exports for **PDF** (sanitized print view) and **Text** (`.txt`) transcripts.
- **Per-Response Controls** — Every assistant reply includes compact **Copy**, **Retry** (re-sends the prior user turn and any safe image), and **Share** (shares that Q&A exchange) icon buttons.

---

## Security & Privacy

- **Strict Transport & Origin Controls** — CORS is restricted via `ALLOWED_ORIGINS`, and HTTPS is enforced in production and for microphone/speech APIs.
- **Hardened Frontend** — Enforces a strict Content Security Policy (no `'unsafe-inline'` in `script-src`), SRI-pinned `marked`, and `DOMPurify` sanitization for all rendered Markdown, links, and print exports.
- **Input & Abuse Protection** — Validates uploaded files by magic bytes, enforces request payload caps (`5 MB` JSON / `8 MB` upload), and applies per-IP sliding-window rate limiting (`20` requests / `60s`).
- **Ephemeral Client Storage** — Conversation history is scoped to tab-local `sessionStorage` and clears automatically when the tab closes.
- **Server-Side Secrets** — Model and grounding keys (`OPENROUTER_API_KEY`, optional `GEOAPIFY_API_KEY` / `JINA_API_KEY`) stay strictly on the backend.

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Returns service status, current IST timestamp, and capability flags |
| `POST` | `/api/attach` | Accepts `multipart/form-data` PDF or image uploads; returns extracted text or a safe base64 data URL |
| `POST` | `/api/chat` | Non-streaming completion returning `{ reply, sources, location, meta, reasoning_details }` |
| `POST` | `/api/chat/stream` | NDJSON stream yielding `{ location, sources, meta }`, `{ delta }` chunks, and `[DONE]` |

---

## Local Setup & Deployment

### Backend (FastAPI / Render)
```bash
pip install -r requirements.txt
export OPENROUTER_API_KEY="your_openrouter_api_key"
export ALLOWED_ORIGINS="http://localhost:5500,[http://127.0.0.1:5500](http://127.0.0.1:5500)"
uvicorn main:app --reload --port 8000
```

### Frontend (Static / GitHub Pages)
```bash
python -m http.server 5500
```
Open `http://localhost:5500` in your browser. In production, configure `OPENROUTER_API_KEY`, `ALLOWED_ORIGINS`, and optional `OPENROUTER_TEXT_MODEL` / `OPENROUTER_VISION_MODEL` overrides on Render.

---

## Developers

Built under **FuzzyKernel** by:
- **Adrish Mondal** — [adrishmon312@gmail.com](mailto:adrishmon312@gmail.com) · [LinkedIn](https://www.linkedin.com/in/adrishmondal312)
- **Shumaisul Islam** — [kaifk12302@gmail.com](mailto:kaifk12302@gmail.com) · [LinkedIn](https://www.linkedin.com/in/shumaisul-islam-a3239131b)
