import os
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

TZ = ZoneInfo(os.environ.get("DASHBOARD_TZ") or "Europe/Warsaw")

RUN = {"run", "running", "trailrun", "virtualrun", "treadmill", "track"}
RIDE = {"ride", "cycling", "biking", "virtualride", "gravelride", "mountainbikeride", "ebikeride", "bmx"}
STRENGTH = {"strength", "weighttraining", "crossfit", "strengthtraining"}


def kind_of(sport: str) -> str:
    """Sprowadź nazwę dyscypliny z Garmina lub Stravy do czterech grup."""
    s = (sport or "").lower().replace("_", "").replace(" ", "")
    if any(k in s for k in STRENGTH):
        return "strength"
    if any(k in s for k in RUN):
        return "run"
    if any(k in s for k in RIDE):
        return "ride"
    return "other"


def parse_utc(value: str) -> datetime:
    """Czas w UTC. Garmin podaje go bez strefy ("2026-12-20 07:01:02")."""
    dt = datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def activity(source, id_, start: datetime, minutes, sport, name, km=None, elev=None, hr=None, **extra):
    local = start.astimezone(TZ)
    return {
        "id": f"{source}:{id_}",
        "sources": [source],
        "start": local.isoformat(timespec="minutes"),
        "date": local.date().isoformat(),
        "kind": kind_of(sport),
        "name": (name or "").strip() or "Trening",
        "min": round(minutes or 0),
        "km": round(km, 2) if km else None,
        "elev": round(elev) if elev else None,
        "hr": round(hr) if hr else None,
        **extra,
    }
