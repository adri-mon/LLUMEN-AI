# LLUMEN AI

<p align="center">
  <strong>Ask anything. Grounded in seconds.</strong><br />
  A monochrome <strong>Liquid Glass</strong> web AI chat workspace built under <strong>FuzzyKernel</strong> — pairing a static GitHub Pages frontend with a FastAPI backend on Render, OpenRouter reasoning/vision routing, keyless live grounding, and embedded Leaflet map cards.
</p>

<p align="center">
  <img alt="Frontend" src="https://img.shields.io/badge/Frontend-GitHub%20Pages-000000?style=flat-square" />
  <img alt="Backend" src="https://img.shields.io/badge/Backend-FastAPI%20%2F%20Render-000000?style=flat-square" />
  <img alt="Models" src="https://img.shields.io/badge/Models-OpenRouter-000000?style=flat-square" />
  <img alt="Maps" src="https://img.shields.io/badge/Maps-Leaflet%20%2B%20OSM-000000?style=flat-square" />
</p>

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Repository Layout](#repository-layout)
- [API Endpoints](#api-endpoints)
- [Environment Variables](#environment-variables)
- [Local Development](#local-development)
- [Deployment](#deployment)
- [Security & Privacy](#security--privacy)
- [Notes & Limitations](#notes--limitations)
- [Developers](#developers)

---

## Features

### Monochrome Liquid Glass UI & Tactile Motion
- **Light & OLED Dark Modes** — Clear crystal glass in light mode with obsidian smoked accents, and true OLED black (`#000000`) dark mode with specular rim highlights.
- **Viewport-Locked Workspace** — Fixed `visualViewport`-aware chat shell with mobile keyboard docking so the composer stays pinned cleanly above the on-screen keyboard.
- **Sand-Gravity Brand Collapse** — Typing a character in an empty chat collapses the centered **LLUMEN AI / Built by FuzzyKernel** header into physics-driven sand grains (`0.94s`). Navigation keys, `Backspace`, and `Delete` are ignored so the header never vanishes unexpectedly.
- **Single-Click Tactile Audio** — Synthesized Web Audio magnetic snap sound on intro controls and theme switches (deduped to fire once per click).
- **Audio-Reactive ECG Voice Monitor** — Morphs the message composer into a live dB/waveform oscilloscope when voice input is active, coordinated cleanly with browser `SpeechRecognition`.

### Live Grounding & Embedded Maps
- **Keyless Web Grounding** — Pulls current headlines from **Google News RSS**, optional article excerpts via **Jina Reader**, and factual summaries from **Wikipedia**.
- **Verified Source Chips** — Displays sanitized clickable links with source domains directly below grounded responses.
- **Geocoding & Map Previews** — Uses **Nominatim** (with optional **Geoapify** fallback) to attach compact **Leaflet** map cards and OpenStreetMap links for place queries.

### Multimodal Attachments, Streaming & Exports
- **PDF & Image Uploads** — Extract text from PDFs (up to `8 MB`, `30` pages, `20,000` chars) and attach images (`PNG`, `JPEG`, `WEBP`, `GIF`) via `/api/attach`.
- **Real NDJSON Streaming** — Streams responses token-by-token from `/api/chat/stream` with automatic fallback to `/api/chat`. Clicking **Stop** aborts the request and disconnects the upstream stream.
- **Routing Badges** — Shows live context chips (`Live web`, `PDF`, `Image`, `Map`) per assistant response from the backend `meta` payload.
- **Export Submenu** — Single **Export** menu item with:
  - **Export as PDF** — Opens a print-ready, sanitized HTML view and triggers the browser's Save as PDF dialog.
  - **Export as Text** — Downloads the conversation as a `.txt` transcript.
- **Per-Response Icon Actions** — Compact `32×32` **Copy**, **Retry** (resends the prior user turn and any safe image), and **Share** (shares only that Q&A pair) buttons under each assistant message.

---

## Architecture

| Layer | Files | Responsibility |
| :--- | :--- | :--- |
| **Frontend** | `index.html`, `styles.css`, `app.js`, `chat.js`, `markdown.js` | Static ES-module UI, Liquid Glass styling, sand physics, ECG monitor, Leaflet maps, streaming client, and Markdown sanitization |
| **Backend** | `main.py`, `geocoding.py`, `grounding_prompt.py`, `backend_security.py` | FastAPI API, OpenRouter routing, RSS/Jina/Wikipedia grounding, Nominatim/Geoapify geocoding, PDF/image handling, and rate limiting |
| **CI / Deploy** | `.github/workflows/frontend-check.yml`, `requirements.txt` | File presence checks, `node --check` syntax validation, relative asset/SRI verification, and GitHub Pages deployment |

---

## Repository Layout

```text
.
├── .github/
│   └── workflows/
│       └── frontend-check.yml
├── index.html
├── styles.css
├── app.js
├── chat.js
├── markdown.js
├── main.py
├── geocoding.py
├── grounding_prompt.py
├── backend_security.py
├── requirements.txt
└── README.md
