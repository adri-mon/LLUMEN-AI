# LLUMEN AI

Monochrome AI chat workspace by **FuzzyKernel** (GitHub Pages frontend + FastAPI backend on Render + OpenRouter).

## Open Source & Licensing
- **Source:** Public repository under `FuzzyKernel` / `adri-mon` (`index.html`, `styles.css`, `app.js`, `chat.js`, `markdown.js`, `main.py`, `requirements.txt`).
- **License:** Add a `LICENSE` file (e.g., MIT) in the repository root before external reuse; no proprietary SDK lock-in is required for core web grounding.

## Security & Privacy
- **Transport & Origins:** CORS restricted via `ALLOWED_ORIGINS`; TLS required for production and microphone/speech APIs.
- **Content Security:** Strict CSP without `'unsafe-inline'` in `script-src`, SRI-pinned `marked`, and `DOMPurify` sanitization on rendered Markdown and print exports.
- **Input & Abuse Controls:** Magic-byte file validation, payload/upload size caps, and per-IP sliding-window rate limiting on the backend (use Redis if scaling across workers).
- **Data Handling:** Tab-scoped `sessionStorage` chat history clears on tab close; API keys stay strictly server-side in environment variables (`OPENROUTER_API_KEY`, optional `GEOAPIFY_API_KEY` / `JINA_API_KEY`).

## API & Setup
- **Endpoints:** `GET /health`, `POST /api/attach`, `POST /api/chat`, `POST /api/chat/stream`.
- **Backend:** `pip install -r requirements.txt` → set `OPENROUTER_API_KEY` → `uvicorn main:app --reload --port 8000`.
- **Frontend:** `python -m http.server 5500` (deploy static files to GitHub Pages).

## Maintainers
- **Adrish Mondal** — `adrishmon312@gmail.com` · [LinkedIn](https://www.linkedin.com/in/adrish-mondal-866305420)
- **Shumaisul Islam** — `kaifk12302@gmail.com` · [LinkedIn](https://www.linkedin.com/in/shumaisul-islam-a3239131b)
