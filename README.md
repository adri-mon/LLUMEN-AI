# LLUMEN AI

<div align="center">

<h3>Obsidian Liquid Glass. Real-Time Grounding. Zero Noise.</h3>

<p>
  A monochrome, privacy-first AI chat workspace built under <strong>FuzzyKernel</strong> — pairing a static GitHub Pages frontend with a FastAPI backend on Render, OpenRouter reasoning/vision routing, keyless live grounding, and embedded Leaflet map cards.
</p>

<p>
  <a href="https://adri-mon.github.io/LLUMEN-AI/"><img src="https://img.shields.io/badge/LIVE_DEMO-000000?style=for-the-badge&logo=githubpages&logoColor=white" alt="Live Demo" /></a>
  <img src="https://img.shields.io/badge/BACKEND-FastAPI%20%2F%20Render-000000?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI on Render" />
  <img src="https://img.shields.io/badge/INFERENCE-OpenRouter-000000?style=for-the-badge&logo=openai&logoColor=white" alt="OpenRouter" />
  <img src="https://img.shields.io/badge/MAPS-Leaflet%20%2B%20OSM-000000?style=for-the-badge&logo=leaflet&logoColor=white" alt="Leaflet + OSM" />
</p>

<p>
  <a href="#highlights">Highlights</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#api-endpoints">API Endpoints</a> •
  <a href="#environment-variables">Environment Variables</a> •
  <a href="#local-development">Local Setup</a> •
  <a href="#deployment">Deployment</a> •
  <a href="#security--privacy">Security</a> •
  <a href="#notes--limitations">Limitations</a> •
  <a href="#developers">Developers</a>
</p>

</div>

---

## Highlights

- **Obsidian OLED Dark & Crystal Light Modes** — True `#000000` black canvas in dark mode with crisp specular rim highlights, paired with clear crystal glass in light mode.
- **Viewport-Locked Chat Shell** — Fixed `visualViewport`-aware workspace with mobile keyboard docking so the composer stays pinned cleanly above on-screen keyboards.
- **0.94s Sand-Gravity Brand Collapse** — Typing a character in an empty thread dissolves the centered `LLUMEN AI` header into gravity-simulated sand grains while ignoring `Backspace`, `Delete`, and navigation keys.
- **Audio-Reactive ECG Voice Monitor** — Morphs the composer into a live dB waveform oscilloscope coordinated with browser `SpeechRecognition`.
- **Single-Click Magnetic Snap Audio** — Synthesized Web Audio feedback on intro controls and theme switches.
- **Keyless Live Grounding** — Combines **Google News RSS**, optional **Jina Reader** excerpts, and **Wikipedia** summaries with sanitized source chips and publisher domains.
- **Embedded Leaflet Map Cards** — Geocodes places via **Nominatim** (with optional **Geoapify** fallback) and renders grayscale map cards with OpenStreetMap links.
- **PDF & Vision Uploads** — Handles PDF text extraction (up to `8 MB`, `30` pages, `20,000` chars) and image uploads (`PNG`, `JPEG`, `WEBP`, `GIF`) via `/api/attach`.
- **Real NDJSON Streaming + Stop Control** — Streams token deltas from `/api/chat/stream` (with `/api/chat` fallback) and cancels upstream work when stopped.
- **Export & Per-Response Actions** — Export conversations as **PDF** (sanitized print view) or **Text** (`.txt`), plus `32×32` **Copy**, **Retry**, and **Share** icon buttons on every assistant reply.

---

## Architecture

```text
GitHub Pages Frontend (index.html, styles.css, app.js, chat.js, markdown.js)
  │
  ├── POST /api/attach        ──▶ Magic-byte check ──▶ pypdf / Base64 Data URL
  ├── POST /api/chat/stream   ──▶ Rate limiter (20 req / 60s)
  └── POST /api/chat                ├── Grounding: Google News RSS · Jina · Wikipedia
                                    ├── Geocoding: Nominatim · Geoapify (optional)
                                    └── Inference: OpenRouter (Text & Vision models)
```

| Layer | Files | Responsibility |
| :--- | :--- | :--- |
| **Frontend** | `index.html`, `styles.css`, `app.js`, `chat.js`, `markdown.js` | Static ES-module UI, Liquid Glass tokens, sand physics, ECG monitor, Leaflet maps, streaming client, and Markdown sanitization |
| **Backend** | `main.py`, `geocoding.py`, `grounding_prompt.py`, `backend_security.py` | FastAPI API, OpenRouter routing, RSS/Jina/Wikipedia grounding, Nominatim/Geoapify geocoding, PDF/image handling, and rate limiting |
| **CI / Tooling** | `.github/workflows/frontend-check.yml`, `requirements.txt` | File presence checks, `node --check` syntax validation, relative asset/SRI verification, and GitHub Pages deployment |

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check returning service status, current IST timestamp, and capability flags |
| `POST` | `/api/attach` | Accepts `multipart/form-data` PDF or image uploads; returns extracted text or a safe base64 data URL |
| `POST` | `/api/chat` | Non-streaming chat completion returning `{ reply, sources, location, meta, reasoning_details }` |
| `POST` | `/api/chat/stream` | NDJSON streaming endpoint emitting `{ location, sources, meta }`, `{ delta }` chunks, and `[DONE]` |

---

## Environment Variables

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `OPENROUTER_API_KEY` | Yes | — | OpenRouter API key for LLM and vision inference |
| `ALLOWED_ORIGINS` | No | `https://adri-mon.github.io` | Comma-separated CORS allowed origins |
| `OPENROUTER_TEXT_MODEL` | No | `openrouter/free` | Model ID used for text chat requests |
| `OPENROUTER_VISION_MODEL` | No | `nvidia/nemotron-3.5-super-vl:free` | Model ID used for image/vision requests |
| `GEOAPIFY_API_KEY` | No | — | Optional geocoding fallback key |
| `JINA_API_KEY` | No | — | Optional bearer token for `r.jina.ai` excerpts |
| `GOOGLE_NEWS_HL` | No | `en-IN` | Google News RSS language code |
| `GOOGLE_NEWS_GL` | No | `IN` | Google News RSS region code |
| `GOOGLE_NEWS_CEID` | No | `IN:en` | Google News RSS edition ID |

---

## Local Development

### 1. Start the Backend

```bash
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

export OPENROUTER_API_KEY="your_openrouter_api_key"
export ALLOWED_ORIGINS="http://localhost:5500,[http://127.0.0.1:5500](http://127.0.0.1:5500)"
uvicorn main:app --reload --port 8000
```

### 2. Serve the Frontend

```bash
python -m http.server 5500
```

Open `http://localhost:5500` in your browser. To point the frontend at your local server during testing, temporarily update `BACKEND_URL` in `app.js` to `http://127.0.0.1:8000`.

---

## Deployment

- **Backend (Render)** — Deploy `main.py` with `uvicorn main:app --host 0.0.0.0 --port $PORT`, set `OPENROUTER_API_KEY`, and configure `ALLOWED_ORIGINS` for your frontend origin.
- **Frontend (GitHub Pages)** — `.github/workflows/frontend-check.yml` validates required files, runs `node --check` on `markdown.js` and `app.js`, verifies relative asset links and SRI attributes, and publishes the Pages artifact.

---

## Security & Privacy

- **Strict CSP & Sanitization** — No `'unsafe-inline'` in `script-src`, SRI-pinned `marked@14.1.3`, and `DOMPurify` sanitization for rendered Markdown, links, and PDF print output.
- **Session-Scoped History** — Chat sessions live in tab-local `sessionStorage` and clear when the tab closes.
- **Request & Upload Guards** — Magic-byte file validation, body size caps (`5 MB` JSON / `8 MB` upload), and per-IP sliding-window rate limiting (`20` requests / `60s`).

---

## Notes & Limitations

- Rate limiting in `main.py` uses an in-memory per-IP sliding window (`_rate_buckets`); move to Redis if scaling across multiple workers or instances.
- `backend_security.py` remains a standalone helper module alongside the middleware and Pydantic models in `main.py`.
- Google News RSS URLs can be redirect links; source chips surface publisher domains alongside titles for faster verification.

---

## Developers

<div align="center">

Built under **FuzzyKernel**

| Developer | Email | LinkedIn |
| :--- | :--- | :--- |
| **Adrish Mondal** | [adrishmon312@gmail.com](mailto:adrishmon312@gmail.com) | [linkedin.com/in/adrish-mondal-866305420](https://www.linkedin.com/in/adrishmondal312) |
| **Shumaisul Islam** | [kaifk12302@gmail.com](mailto:kaifk12302@gmail.com) | [linkedin.com/in/shumaisul-islam-a3239131b](https://www.linkedin.com/in/shumaisul-islam-a3239131b) |

</div>
