"""Hevy API v1 (wymaga Hevy Pro)."""
import time
from datetime import date

import requests

from .common import activity, parse_utc

BASE = "https://api.hevyapp.com/v1"


def _get(key, path, params, session):
    for wait in (3, 15, 45, None):
        r = session.get(f"{BASE}{path}", headers={"api-key": key}, params=params, timeout=30)
        if wait is None or (r.status_code != 429 and r.status_code < 500):
            break
        time.sleep(wait)
    r.raise_for_status()
    return r.json()


def _pages(key, path, field, size, session):
    page = 1
    while True:
        j = _get(key, path, {"page": page, "pageSize": size}, session)
        yield from j.get(field) or []
        if page >= (j.get("page_count") or 1):
            return
        page += 1


def parse(w, muscles):
    start, end = parse_utc(w["start_time"]), parse_utc(w["end_time"])
    exercises = []
    for e in w.get("exercises") or []:
        sets = [[s.get("weight_kg") or 0, s.get("reps") or 0]
                for s in e.get("sets") or [] if s.get("type") != "warmup"]
        if sets:
            exercises.append({"title": e.get("title") or "Ćwiczenie",
                              "muscle": muscles.get(e.get("exercise_template_id"), "other"), "sets": sets})
    return activity(
        "hevy", w["id"], start, (end - start).total_seconds() / 60, "strength", w.get("title"),
        exercises=exercises,
        sets=sum(len(e["sets"]) for e in exercises),
        volume=round(sum(kg * reps for e in exercises for kg, reps in e["sets"])),
    )


def fetch(key, start: date, session=requests):
    muscles = {t["id"]: t.get("primary_muscle_group") or "other"
               for t in _pages(key, "/exercise_templates", "exercise_templates", 100, session)}
    out = []
    for w in _pages(key, "/workouts", "workouts", 10, session):  # od najnowszych
        a = parse(w, muscles)
        if a["date"] < start.isoformat():
            break
        out.append(a)
    return out
