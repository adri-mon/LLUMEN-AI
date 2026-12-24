import time
from collections import defaultdict, deque
from typing import Literal

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field

DEFAULT_ALLOWED_ORIGINS = ["https://adri-mon.github.io"]
MAX_UPLOAD_BYTES = 8 * 1024 * 1024  # 8 MB
MAX_PDF_PAGES = 30
MAX_PDF_CHARS = 20000
MAX_PROMPT_CHARS = 8000
MAX_HISTORY_TURNS = 12
MAX_IMAGE_DATA_URL_CHARS = 3_500_000
RATE_LIMIT_REQUESTS = 20
RATE_LIMIT_WINDOW_SEC = 60

ALLOWED_IMAGE_PREFIXES = (
    "data:image/png;base64,",
    "data:image/jpeg;base64,",
    "data:image/webp;base64,",
    "data:image/gif;base64,",
)

_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip
    return request.client.host if request.client else "unknown"


def enforce_rate_limit(request: Request) -> None:
    client_ip = get_client_ip(request)
    now = time.monotonic()
    bucket = _rate_buckets[client_ip]
    while bucket and now - bucket[0] > RATE_LIMIT_WINDOW_SEC:
        bucket.popleft()
    if len(bucket) >= RATE_LIMIT_REQUESTS:
        raise HTTPException(status_code=429, detail="Rate limit exceeded. Please wait a moment.")
    bucket.append(now)


def detect_kind_from_magic(data: bytes) -> str | None:
    if data.startswith(b"%PDF-"):
        return "pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image"
    if data.startswith(b"\xff\xd8\xff"):
        return "image"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image"
    return None


def detect_image_mime(data: bytes) -> str | None:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    return None


class HistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=12000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=MAX_PROMPT_CHARS)
    history: list[HistoryTurn] = Field(default_factory=list, max_length=40)
    document_context: str = Field(default="", max_length=MAX_PDF_CHARS)
    image_data_url: str | None = Field(default=None, max_length=MAX_IMAGE_DATA_URL_CHARS)
