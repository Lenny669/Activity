"""Strava API v3. Token i dane idą w nagłówkach, a nowy refresh token jest zwracany do zapisania."""
import time
from datetime import date, datetime, timezone

import requests

from .common import activity, parse_utc

BASE = "https://www.strava.com"


def get_token(client_id, client_secret, *, refresh_token=None, code=None, session=requests):
    grant = (
        {"grant_type": "refresh_token", "refresh_token": refresh_token}
        if refresh_token
        else {"grant_type": "authorization_code", "code": code}
    )
    r = session.post(f"{BASE}/oauth/token", timeout=30,
                     data={"client_id": client_id, "client_secret": client_secret, **grant})
    r.raise_for_status()
    j = r.json()
    return j["access_token"], j["refresh_token"]


def parse(a):
    return activity(
        "strava", a.get("id_str") or a["id"], parse_utc(a["start_date"]),
        (a.get("moving_time") or a.get("elapsed_time") or 0) / 60,
        a.get("sport_type") or a.get("type"), a.get("name"),
        km=(a.get("distance") or 0) / 1000 or None,
        elev=a.get("total_elevation_gain"), hr=a.get("average_heartrate"),
        route=(a.get("map") or {}).get("summary_polyline") or None,
    )


def fetch(access_token, start: date, session=requests):
    after = int(datetime(start.year, start.month, start.day, tzinfo=timezone.utc).timestamp())
    out, page = [], 1
    while True:
        r = session.get(f"{BASE}/api/v3/athlete/activities", timeout=30,
                        headers={"Authorization": f"Bearer {access_token}"},
                        params={"after": after, "per_page": 200, "page": page})
        if r.status_code == 429 and page > 1:
            time.sleep(60)
            continue
        r.raise_for_status()
        batch = r.json()
        out += [parse(a) for a in batch]
        if len(batch) < 200:
            return out
        page += 1
