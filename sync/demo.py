"""Wymyślone, ale prawdopodobne dane przykładowe: python -m sync.demo"""
import json
import math
import random
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from .common import activity, encode_line
from .main import HISTORY
from .merge import combine
from .strava import parse_streams

PLANS = [
    ("Push", [("Wyciskanie sztangi", "chest", 72, 6, 4), ("Wyciskanie nad głowę", "shoulders", 44, 8, 3),
              ("Rozpiętki na wyciągu", "chest", 18, 12, 3), ("Prostowanie ramion", "triceps", 30, 12, 3)]),
    ("Pull", [("Podciąganie z obciążeniem", "lats", 10, 6, 4), ("Wiosłowanie sztangą", "upper_back", 64, 8, 4),
              ("Face pull", "shoulders", 24, 15, 3), ("Uginanie ramion", "biceps", 14, 10, 3)]),
    ("Nogi", [("Przysiad", "quadriceps", 96, 5, 4), ("Martwy ciąg rumuński", "hamstrings", 88, 8, 3),
              ("Hip thrust", "glutes", 100, 10, 3), ("Wspięcia na palce", "calves", 60, 12, 4)]),
]


def loop(rnd, km):
    """Wymyślona pętla o podanej długości w Puszczy Kampinoskiej."""
    a, b = rnd.uniform(0, 6), rnd.uniform(0, 6)
    r = km / 6.6 / 111
    lat, lon, pts = 52.325 + rnd.uniform(-.02, .02), 20.62 + rnd.uniform(-.05, .05), []
    for i in range(61):
        t = i / 60 * 2 * math.pi
        q = r * (1 + .28 * math.sin(2 * t + a) + .14 * math.sin(3 * t + b) + .04 * math.sin(9 * t))
        pts.append((lat + q * math.sin(t) * .8, lon + q * math.cos(t) * 1.6))
    return pts


def track(rnd, pts, km, minutes, hr):
    """Wymyślony przebieg treningu w formacie strumieni Stravy."""
    n = int(minutes * 60 / 5)
    v = [1 + .07 * math.sin(i / n * 9) + rnd.gauss(0, .035) for i in range(n)]
    total, d, out = sum(v), 0, {k: [] for k in ("time", "distance", "heartrate", "altitude", "latlng")}
    for i in range(n):
        d += v[i] / total
        q = min(d, .9999) * (len(pts) - 1)
        a, b, f = pts[int(q)], pts[int(q) + 1], q % 1
        out["latlng"].append([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
        out["time"].append(i * 5)
        out["distance"].append(d * km * 1000)
        out["heartrate"].append(round(hr - 24 * math.exp(-i / 40) + 9 * i / n + 40 * (v[i] - 1)))
        out["altitude"].append(92 + 9 * math.sin(d * 11) + 5 * math.sin(d * 31))
    return parse_streams({k: {"data": x} for k, x in out.items()})


def build(end=date(2026, 12, 22)):
    rnd = random.Random(7)
    days, acts, n, fatigue = [], [], 0, 0.0
    first = end - timedelta(days=HISTORY)
    for i in range(HISTORY + 1):
        d = first + timedelta(days=i)
        season = 1.0 + 0.35 * math.sin((i - 60) / 366 * 2 * math.pi) + 0.18 * math.sin(i / 21 * 2 * math.pi)
        prog = i / HISTORY
        load = 0

        def add(src, hour, minutes, sport, name, **kw):
            nonlocal n, load
            n += 1
            load += minutes
            start = datetime(d.year, d.month, d.day, hour, rnd.randrange(60), tzinfo=timezone.utc)
            if src == "garmin":
                pts = loop(rnd, kw["km"])
                acts.append(activity("strava", n, start, minutes, sport, name, route=encode_line(pts), **kw,
                                     track=track(rnd, pts, kw["km"], minutes, kw["hr"]) if i > HISTORY - 60 else None))
                share = (.08, .3, .36, .2, .06) if kw["hr"] < 155 else (.05, .12, .25, .4, .18)
                kw |= {"kcal": round(minutes * 11.5), "hr_max": round(kw["hr"] + 17), "effect": round(rnd.uniform(2.4, 4.2), 1),
                       "cadence": 168 if sport == "running" else None, "zones": [round(minutes * x) for x in share]}
            acts.append(activity(src, n, start, minutes, sport, name, **kw))

        wd, off = d.weekday(), rnd.random() < 0.14 or 200 < i < 208
        if not off and wd in (1, 3, 6):
            km = {1: 8, 3: 10, 6: 16}[wd] * season * rnd.uniform(0.85, 1.15)
            pace = {1: 5.0, 3: 5.3, 6: 5.6}[wd] - 0.35 * prog
            add("garmin", 6 if wd != 6 else 8, km * pace, "running", {1: "Interwały", 3: "Spokojny bieg", 6: "Długie wybieganie"}[wd],
                km=km, elev=km * rnd.uniform(4, 12), hr=rnd.gauss({1: 162, 3: 141, 6: 148}[wd], 4))
        if not off and wd in (0, 2, 4) and i < HISTORY:
            title, plan = PLANS[(0, 2, 4).index(wd)]
            ex = []
            for name, muscle, kg, reps, sets in plan:
                w = round(kg * (0.84 + 0.16 * prog + 0.02 * math.sin(i / 17)) / 2.5) * 2.5
                ex.append({"title": name, "muscle": muscle, "sets": [[w, max(1, reps - (s == sets - 1) + rnd.choice((0, 0, 1)))] for s in range(sets)]})
            add("hevy", 16, rnd.uniform(52, 74), "strength", title, exercises=ex, hr=rnd.gauss(112, 6),
                sets=sum(len(e["sets"]) for e in ex), volume=round(sum(a * b for e in ex for a, b in e["sets"])))
        if not off and wd == 5 and 90 < i < 310:
            km = 48 * season * rnd.uniform(0.8, 1.25)
            add("garmin", 8, km * 2.3, "cycling", "Rower za miasto", km=km, elev=km * 8, hr=rnd.gauss(134, 5))
        if d == end and not load:
            add("garmin", 5, 47, "running", "Spokojny bieg", km=8.6, elev=62, hr=142)
        fatigue = 0.8 * fatigue + load / 60
        sleep = min(560, max(300, rnd.gauss(452 + (22 if wd >= 5 else 0), 34)))
        hrv = 58 + 5 * prog - 1.7 * fatigue + 0.05 * (sleep - 450) + rnd.gauss(0, 3)
        deep, rem = sleep * rnd.uniform(.14, .21), sleep * rnd.uniform(.18, .25)
        days.append({"date": d.isoformat(), "sleep": round(sleep), "deep": round(deep), "rem": round(rem),
                     "light": round(sleep - deep - rem), "awake": rnd.randrange(8, 38), "sleep_score": round(min(96, 40 + sleep / 11)),
                     "hrv": round(hrv), "hrv_low": 48, "hrv_high": 61, "rhr": round(49 - 3 * prog + fatigue * .5 + rnd.gauss(0, 1)),
                     "bb_high": round(min(100, 62 + (sleep - 400) * .25 + rnd.gauss(0, 5))), "bb_low": round(max(5, 32 - load / 6 + rnd.gauss(0, 5))),
                     "stress": round(rnd.gauss(30, 6)), "steps": round(rnd.gauss(8200, 1600) + load * 70), "vo2max": round(49.5 + 3 * prog, 1)})
    on = {"state": "ok", "at": f"{end}T05:10:00+00:00"}
    return {"generated_at": on["at"], "demo": True, "sources": {k: on for k in ("garmin", "strava", "hevy")},
            "days": days, "activities": combine(acts)}


if __name__ == "__main__":
    p = Path(__file__).resolve().parent.parent / "site/data/demo.json"
    p.write_text(json.dumps(build(), ensure_ascii=False, separators=(",", ":")))
    print(p, p.stat().st_size)
