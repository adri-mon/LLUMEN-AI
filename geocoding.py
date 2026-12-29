import os
import re
from typing import Any
import httpx

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
GEOAPIFY_URL = "https://api.geoapify.com/v1/geocode/search"

LOCATION_TRIGGER_RE = re.compile(
    r"\b(where is|location of|map of|directions to|coordinates of|near me|address of|located)\b",
    re.IGNORECASE,
)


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


async def geocode_place(query: str) -> dict[str, Any] | None:
    headers = {"User-Agent": "LLUMEN-AI/1.0 (adri-mon@github)"}
    timeout = httpx.Timeout(6.0, connect=4.0)

    async with httpx.AsyncClient(timeout=timeout) as client:
        # 1. Nominatim (primary, keyless)
        try:
            resp = await client.get(
                NOMINATIM_URL,
                params={"q": query, "format": "jsonv2", "limit": 1},
                headers=headers,
            )
            if resp.status_code == 200:
                rows = resp.json()
                if isinstance(rows, list) and rows:
                    top = rows[0]
                    lat = float(top["lat"])
                    lon = float(top["lon"])
                    name = (top.get("display_name") or query).strip()[:220]
                    return {
                        "name": name,
                        "lat": lat,
                        "lon": lon,
                        "osm_url": f"https://www.openstreetmap.org/?mlat={lat}&mlon={lon}#map=15/{lat}/{lon}",
                    }
        except Exception:
            pass

        # 2. Geoapify (optional fallback)
        api_key = (os.getenv("GEOAPIFY_API_KEY") or "").strip()
        if api_key:
            try:
                resp = await client.get(
                    GEOAPIFY_URL,
                    params={"text": query, "limit": 1, "apiKey": api_key},
                )
                if resp.status_code == 200:
                    features = (resp.json() or {}).get("features") or []
                    if features:
                        props = features[0].get("properties") or {}
                        lat = props.get("lat")
                        lon = props.get("lon")
                        if lat is not None and lon is not None:
                            lat_f, lon_f = float(lat), float(lon)
                            name = (props.get("formatted") or query).strip()[:220]
                            return {
                                "name": name,
                                "lat": lat_f,
                                "lon": lon_f,
                                "osm_url": f"https://www.openstreetmap.org/?mlat={lat_f}&mlon={lon_f}#map=15/{lat_f}/{lon_f}",
                            }
            except Exception:
                pass

    return None
