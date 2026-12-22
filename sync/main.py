"""Pobierz dane z trzech aplikacji i zapisz je zaszyfrowane dla strony.

Bez kluczy danej aplikacji pomija ją. Gdy aplikacja chwilowo nie odpowiada,
używa ostatnich dobrych danych z zaszyfrowanego stanu.
"""
import base64
import json
import logging
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

from . import crypt, garmin, hevy, keys, strava
from .common import TZ
from .merge import combine

log = logging.getLogger("sync")
HISTORY = 366
REFRESH = 10  # tyle ostatnich dni Garmina pobieramy ponownie, bo zegarek synchronizuje się z opóźnieniem
SHAPE = 2  # zwiększ, gdy z Garmina pobieramy nowe pola: cała historia pobierze się jeszcze raz
STRAVA_KEEP = timedelta(days=7)  # regulamin Stravy: kopia najwyżej 7 dni
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site/data/data.enc.json"
STATE = ROOT / "state/state.enc.json"


class CodeExpired(Exception):
    pass


def explain(e: Exception) -> str:
    """Krótki opis błędu bez adresów i kluczy (logi mogą być publiczne)."""
    if isinstance(e, CodeExpired):
        return "Strava nie przyjęła kodu. Zwykle znaczy to, że wygasł. Pobierz nowy STRAVA_CODE."
    code = getattr(e, "status_code", None) or getattr(getattr(e, "response", None), "status_code", None)
    if code in (400, 401, 403):
        return f"Odmowa dostępu ({code}). Sprawdź klucz lub jego ważność."
    if code == 402:
        return "Potrzebna jest płatna subskrypcja (402)."
    if code == 429:
        return "Przekroczony limit zapytań (429)."
    if code:
        return f"Błąd serwera ({code})."
    if isinstance(e, requests.RequestException):
        return "Brak połączenia."
    return f"Nieoczekiwana odpowiedź ({type(e).__name__})."


def sync_garmin(env, st, now, first):
    today = now.astimezone(TZ).date()
    old = st.get("garmin") or {}
    if old.get("shape") != SHAPE:
        old = {}
    start = first
    if old.get("days"):
        start = max(first, datetime.fromisoformat(old["at"]).date() - timedelta(days=REFRESH))
    new = garmin.fetch(env["GARMIN_PERSONAL_API_KEY"], start, today)
    days = {d: v for d, v in (old.get("days") or {}).items() if d >= first.isoformat()}
    for d, v in new["days"].items():
        days[d] = {**days.get(d, {}), **v}
    acts = [a for a in old.get("activities") or [] if first.isoformat() <= a["date"] < start.isoformat()]
    return {"shape": SHAPE, "days": days, "activities": acts + new["activities"], "warnings": new["warnings"]}


def sync_strava(env, st, now, first):
    args = env["STRAVA_CLIENT_ID"], env["STRAVA_CLIENT_SECRET"]
    code, saved = env.get("STRAVA_CODE"), st.get("strava_token")
    if saved and st.get("strava_code") == code:
        access, st["strava_token"] = strava.get_token(*args, refresh_token=saved)
    else:  # pierwsze połączenie albo nowy kod
        try:
            access, st["strava_token"] = strava.get_token(*args, code=code)
        except requests.HTTPError as e:
            if e.response.status_code == 400:
                raise CodeExpired from None
            raise
        st["strava_code"] = code
    acts = strava.fetch(access, first)
    tracks = strava.fetch_tracks(access, acts, (st.get("strava") or {}).get("tracks") or {}, now)
    for a in acts:
        a["track"] = (tracks.get(a["id"].split(":")[1]) or {}).get("track")
    return {"activities": acts, "tracks": tracks}


def sync_hevy(env, st, now, first):
    return {"activities": hevy.fetch(env["HEVY_API_KEY"], first)}


SOURCES = {
    "garmin": (sync_garmin, ["GARMIN_PERSONAL_API_KEY"]),
    "strava": (sync_strava, ["STRAVA_CLIENT_ID", "STRAVA_CLIENT_SECRET", "STRAVA_CODE"]),
    "hevy": (sync_hevy, ["HEVY_API_KEY"]),
}


def build(env, st, now):
    today = now.astimezone(TZ).date()
    first = today - timedelta(days=HISTORY)
    status, acts = {}, []
    for name, (fn, needed) in SOURCES.items():
        if not all(env.get(k) for k in needed):
            status[name] = {"state": "off"}
            continue
        try:
            st[name] = {**fn(env, st, now, first), "at": now.isoformat()}
            status[name] = {"state": "ok", "at": now.isoformat()}
            if st[name].get("warnings"):
                status[name]["message"] = "Brakuje: " + "; ".join(st[name]["warnings"])
        except Exception as e:  # jedna aplikacja nie może zatrzymać pozostałych
            status[name] = {"state": "error", "message": explain(e), "at": (st.get(name) or {}).get("at")}
        log.info("%s: %s %s", name, status[name]["state"], status[name].get("message", ""))
    old = st.get("strava")
    if old and now - datetime.fromisoformat(old["at"]) > STRAVA_KEEP:
        del st["strava"]
    for name in SOURCES:
        if status[name]["state"] != "off":
            acts += (st.get(name) or {}).get("activities") or []
    days = (st.get("garmin") or {}).get("days") or {}
    out_days = [{"date": (first + timedelta(days=i)).isoformat()} for i in range(HISTORY + 1)]
    for d in out_days:
        d.update(days.get(d["date"], {}))
    return {"generated_at": now.isoformat(), "demo": False, "sources": status,
            "days": out_days, "activities": combine(acts)}


def fail(message):
    print(f"::error::{message}")
    sys.exit(1)


def main():
    logging.basicConfig(level=logging.INFO, format="%(name)s: %(message)s")
    env = keys.load(os.environ)
    for name in keys.NAMES:  # same nazwy, bez wartości
        log.info("%s: %s", name, "jest" if env.get(name) else "brak")
    password = env.get("DASHBOARD_PASSWORD", "")
    try:
        crypt.check_password(password)
    except ValueError as e:
        fail(str(e))
    st, salt = {}, None
    if STATE.exists():
        box = json.loads(STATE.read_text())
        try:
            st = crypt.decrypt(box, password)
            salt = base64.b64decode(box["salt"])
        except Exception:
            log.warning("Hasło się zmieniło, pobieram wszystko od nowa.")
    data = build(env, st, datetime.now(timezone.utc))
    if all(s["state"] == "off" for s in data["sources"].values()):
        fail("Nie ma kluczy Garmina, Hevy ani kompletu Stravy. Dodaj je w Settings → Secrets and variables → Actions.")
    for path, obj in ((OUT, data), (STATE, st)):
        path.parent.mkdir(parents=True, exist_ok=True)
        box = crypt.encrypt(obj, password, salt)
        salt = base64.b64decode(box["salt"])
        path.write_text(json.dumps(box))
    log.info("gotowe")


if __name__ == "__main__":
    main()
