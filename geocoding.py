import asyncio
import os
import re
import time
from typing import Any
import httpx

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
GEOAPIFY_URL = "https://api.geoapify.com/v1/geocode/search"

TTL_SECONDS = 20 * 60
MAX_CACHE_ENTRIES = 256
MIN_NOMINATIM_INTERVAL_S = 1.05

LOCATION_TRIGGER_RE = re.compile(
    r"\b(where is|location of|map of|directions to|coordinates of|near me|address of|located|station|campus|junction)\b",
    re.IGNORECASE,
)

# Ambiguous local campuses / transit corridors that benefit from a West Bengal / India hint
AMBIGUOUS_WB_HINTS = (
    "sister nivedita university",
    "snu",
    "bolpur",
    "shantiniketan",
    "ahmadpur",
    "labpur",
    "bandel",
    "new town",
    "ecospace",
    "patuli",
)

_cache: dict[str, tuple[float, dict[str, Any] | None]] = {}
_lock = asyncio.Lock()
_last_nominatim_call = 0.0


def extract_place_query(message: str) -> str | None:
    text = (message or "").strip()
    if not text or not LOCATION_TRIGGER_RE.search(text):
        return None
    cleaned = re.sub(
        r"^(?:can you tell me\s+)?(?:where is|location of|map of|directions to|coordinates of|address of)\s+",
        "",
        text,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r"\s+(?:located|situated|in map)\??$", "", cleaned, flags=re.IGNORECASE)
    cleaned = cleaned.strip(" ?!.,")
    return cleaned[:180] if len(cleaned) >= 2 else None


def _disambiguated_query(query: str) -> str:
    lower = query.lower()
    if any(k in lower for k in AMBIGUOUS_WB_HINTS) and "india" not in lower and "west bengal" not in lower:
        return f"{query}, West Bengal, India"
    return query


def _cache_get(key: str) -> tuple[bool, dict[str, Any] | None]:
    now = time.monotonic()
    item = _cache.get(key)
    if not item:
        return False, None
    expires_at, value = item
    if expires_at <= now:
        _cache.pop(key, None)
        return False, None
    return True, value


def _cache_set(key: str, value: dict[str, Any] | None) -> None:
    if len(_cache) >= MAX_CACHE_ENTRIES:
        oldest_key = next(iter(_cache))
        _cache.pop(oldest_key, None)
    _cache[key] = (time.monotonic() + TTL_SECONDS, value)


def _is_confident_match(query: str, display_name: str, importance: Any) -> bool:
    tokens = [t for t in re.findall(r"[a-z0-9]{3,}", query.lower()) if t not in {"west", "bengal", "india", "road", "station"}]
    if not tokens:
        return True
    haystack = (display_name or "").lower()
    matched = sum(1 for t in tokens if t in haystack)
    imp = float(importance) if isinstance(importance, (int, float)) else 0.0
    return matched >= 1 or imp >= 0.25


async def geocode_place(query: str) -> dict[str, Any] | None:
    global _last_nominatim_call
    effective_query = _disambiguated_query(query)
    cache_key = effective_query.lower().strip()

    hit, cached = _cache_get(cache_key)
    if hit:
        return dict(cached) if cached else None

    headers = {"User-Agent": "LLUMEN-AI/1.0 (adrishmon312@gmail.com)"}
    timeout = httpx.Timeout(6.0, connect=4.0)
    result: dict[str, Any] | None = None

    async with _lock:
        hit_after, cached_after = _cache_get(cache_key)
        if hit_after:
            return dict(cached_after) if cached_after else None

        elapsed = time.monotonic() - _last_nominatim_call
        if elapsed < MIN_NOMINATIM_INTERVAL_S:
            await asyncio.sleep(MIN_NOMINATIM_INTERVAL_S - elapsed)

        async with httpx.AsyncClient(timeout=timeout) as client:
            try:
                _last_nominatim_call = time.monotonic()
                resp = await client.get(
                    NOMINATIM_URL,
                    params={"q": effective_query, "format": "jsonv2", "limit": 1},
                    headers=headers,
                )
                if resp.status_code == 200:
                    rows = resp.json()
                    if isinstance(rows, list) and rows:
                        top = rows[0]
                        name = (top.get("display_name") or query).strip()[:220]
                        if _is_confident_match(query, name, top.get("importance")):
                            lat = float(top["lat"])
                            lon = float(top["lon"])
                            result = {
                                "name": name,
                                "lat": lat,
                                "lon": lon,
                                "osm_url": f"https://www.openstreetmap.org/?mlat={lat}&mlon={lon}#map=15/{lat}/{lon}",
                            }
            except Exception:
                result = None

            if result is None:
                api_key = (os.getenv("GEOAPIFY_API_KEY") or "").strip()
                if api_key:
                    try:
                        resp = await client.get(
                            GEOAPIFY_URL,
                            params={"text": effective_query, "limit": 1, "apiKey": api_key},
                        )
                        if resp.status_code == 200:
                            features = (resp.json() or {}).get("features") or []
                            if features:
                                props = features[0].get("properties") or {}
                                lat, lon = props.get("lat"), props.get("lon")
                                if lat is not None and lon is not None:
                                    lat_f, lon_f = float(lat), float(lon)
                                    name = (props.get("formatted") or query).strip()[:220]
                                    result = {
                                        "name": name,
                                        "lat": lat_f,
                                        "lon": lon_f,
                                        "osm_url": f"https://www.openstreetmap.org/?mlat={lat_f}&mlon={lon_f}#map=15/{lat_f}/{lon_f}",
                                    }
                    except Exception:
                        result = None

        _cache_set(cache_key, result)

    return dict(result) if result else None
