"""Strava API v3. Token i dane idą w nagłówkach, a nowy refresh token jest zwracany do zapisania."""
import math
import time
from datetime import date, datetime, timezone

import requests

from .common import activity, encode_line, parse_utc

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
        hr_max=round(a["max_heartrate"]) if a.get("max_heartrate") else None,
    )


POINTS = 160  # tyle punktów wystarcza na wykres i dokładną trasę


def parse_streams(j):
    """Przebieg treningu: punkty do wykresów (co równy odcinek czasu ruchu) i kilometry."""
    get = lambda k: (j.get(k) or {}).get("data")
    t, d, move = get("time"), get("distance"), get("moving")
    hr, alt, ll = get("heartrate"), get("altitude"), get("latlng")
    n = len(t or [])
    if n < 10:
        return None
    clock = [0]  # czas bez postojów
    for i in range(1, n):
        clock.append(clock[-1] + (t[i] - t[i - 1] if not move or move[i] else 0))
    if not clock[-1]:
        return None
    picks, i = [], 0
    for k in range(min(POINTS, n)):
        while i < n - 1 and clock[i] < clock[-1] * k / (min(POINTS, n) - 1):
            i += 1
        picks.append(i)
    picks[-1] = n - 1
    picks = sorted(set(picks))
    spans = list(zip([picks[0]] + picks, picks))
    avg = lambda s, a, b: sum(s[a:b + 1]) / (b - a + 1)
    out = {"t": [clock[p] for p in picks]}
    if hr:
        out["hr"] = [round(avg(hr, a, b)) for a, b in spans]
    if alt:
        out["alt"] = [round(alt[p], 1) for p in picks]
    if ll and len(ll) == n:
        out["line"] = encode_line([ll[p] for p in picks])
    if d and d[-1] > 200:
        out["km"] = [round(d[p] / 1000, 3) for p in picks]
        # prędkość w m/s z odcinka od poprzedniego punktu
        v = [(d[b] - d[a]) / (clock[b] - clock[a]) if clock[b] > clock[a] else None for a, b in spans]
        out["v"] = [round(x, 2) if x is not None else None for x in v]
        splits, a = [], 0
        for k in range(1, math.ceil(d[-1] / 1000) + 1):
            b = next((i for i in range(a, n) if d[i] >= k * 1000), n - 1)
            km = (d[b] - d[a]) / 1000
            if km >= 0.1:
                splits.append([round(km, 2), clock[b] - clock[a], round(avg(hr, a, b)) if hr else None])
            a = b
        out["splits"] = splits
    return out


def fetch_tracks(access_token, activities, old, now, limit=30, keep=60, session=requests):
    """Szczegóły najnowszych treningów. Kopie mają najwyżej 6 dni, a limit Stravy to 100 zapytań na 15 minut."""
    fresh = lambda e: (now - datetime.fromisoformat(e["at"])).days < 6
    out = {}
    for a in sorted(activities, key=lambda a: a["start"], reverse=True)[:keep]:
        id_ = a["id"].split(":")[1]
        if id_ in old and fresh(old[id_]):
            out[id_] = old[id_]
            continue
        if limit <= 0:
            continue
        limit -= 1
        try:
            r = session.get(f"{BASE}/api/v3/activities/{id_}/streams", timeout=30,
                            headers={"Authorization": f"Bearer {access_token}"},
                            params={"keys": "time,distance,moving,heartrate,altitude,latlng", "key_by_type": "true"})
        except requests.RequestException:
            limit = 0
            continue
        if r.status_code == 429 or r.status_code >= 500:
            limit = 0  # reszta przy następnym odświeżeniu
            continue
        track = None
        if r.ok:
            try:
                track = parse_streams(r.json())
            except (TypeError, ValueError, KeyError, IndexError, AttributeError):
                pass
        out[id_] = {"at": now.isoformat(), "track": track}
    return out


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
