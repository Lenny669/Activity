"""Garmin Personal API przez oficjalnego klienta Garmina (tylko odczyt).

Nazwy pól sprawdzone na prawdziwych odpowiedziach w grudniu 2026. Garmin ich nie opisuje, więc każde pole ma kilka możliwych nazw,
a brak pola daje None zamiast błędu.
"""
import logging
import tempfile
import time
from datetime import date, timedelta
from pathlib import Path

from garmin_personal_api import GarminPersonalApiClient, PersonalApiAuthenticator
from garmin_personal_api.errors import HttpError

from .common import activity, parse_utc

logging.getLogger("garmin_personal_api").setLevel(logging.WARNING)  # logi Actions są publiczne
CHUNK = 28
PAGE = 100


def pick(d, *names):
    """Pierwsza niepusta wartość spośród ścieżek typu "a.b"."""
    for name in names:
        cur = d
        for part in name.split("."):
            cur = cur.get(part) if isinstance(cur, dict) else None
        if cur is not None:
            return cur
    return None


def rows(payload, *keys):
    """Wyjmij listę z odpowiedzi, która bywa listą albo obiektem z listą w środku."""
    if isinstance(payload, list):
        return [r for r in payload if isinstance(r, dict)]
    if isinstance(payload, dict):
        for k in (*keys, "data", "dailySummaries", "values"):
            if isinstance(payload.get(k), list):
                return [r for r in payload[k] if isinstance(r, dict)]
    return []


def day_of(r):
    v = pick(r, "calendarDate", "date", "summaryDate", "generic.calendarDate", "dailySleepDTO.calendarDate")
    return str(v)[:10] if v else None


def minutes(seconds):
    return round(seconds / 60) if seconds is not None else None


def parse_sleep(payload):
    for r in rows(payload, "dailySleepSummaries", "individualStats"):
        s = {**r, **(r.get("dailySleepDTO") or {}), **(r.get("values") if isinstance(r.get("values"), dict) else {})}
        total = pick(s, "sleepTimeSeconds", "totalSleepTimeInSeconds", "totalSleepSeconds")
        if not total:
            continue
        yield day_of(r), {
            "sleep": minutes(total),
            "deep": minutes(pick(s, "deepSleepSeconds", "deepTime")),
            "light": minutes(pick(s, "lightSleepSeconds", "lightTime")),
            "rem": minutes(pick(s, "remSleepSeconds", "remTime")),
            "awake": minutes(pick(s, "awakeSleepSeconds", "awakeTime")),
            "sleep_score": pick(s, "sleepScores.overall.value", "sleepScore", "overallSleepScore"),
        }


def parse_hrv(payload):
    for r in rows(payload, "hrvSummaries"):
        s = r.get("hrvSummary") or r
        yield day_of(s), {
            "hrv": pick(s, "lastNightAvg", "lastNightAverage"),
            "hrv_low": pick(s, "baseline.balancedLow"),
            "hrv_high": pick(s, "baseline.balancedUpper"),
        }


def parse_summary(payload):
    for r in rows(payload):
        yield day_of(r), {
            "rhr": pick(r, "heartRate.restingValue", "restingHeartRate"),
            "steps": pick(r, "movement.steps.value", "totalSteps"),
            "stress": pick(r, "stress.avgLevel", "averageStressLevel"),
            "bb_high": pick(r, "bodyBattery.maxValue", "bodyBatteryHighestValue"),
            "bb_low": pick(r, "bodyBattery.minValue", "bodyBatteryLowestValue"),
        }


def parse_vo2(payload):
    for r in rows(payload):
        yield day_of(r), {"vo2max": pick(r, "generic.vo2MaxPreciseValue", "generic.vo2MaxValue", "vo2MaxPreciseValue", "vo2MaxValue")}


def parse_weight(payload):
    for r in rows(payload, "dailyWeightSummaries"):
        grams = pick(r, "latestWeight.weight", "weight")
        yield day_of(r), {"weight": round(grams / 1000, 1) if grams else None}


def parse_activity(a):
    start = pick(a, "startTimeGMT", "summaryDTO.startTimeGMT")
    if not start:
        return None
    dist = pick(a, "distance", "summaryDTO.distance")
    dur = pick(a, "duration", "summaryDTO.duration") or 0
    zones = [round((a.get(f"hrTimeInZone_{i}") or 0) / 60) for i in range(1, 6)]
    return activity(
        "garmin", pick(a, "activityId"), parse_utc(start), dur / 60,
        pick(a, "activityType.typeKey", "activityTypeDTO.typeKey"), a.get("activityName"),
        km=dist / 1000 if dist else None,
        elev=pick(a, "elevationGain", "summaryDTO.elevationGain"),
        hr=pick(a, "averageHR", "summaryDTO.averageHR"),
        **{k: round(v, d) if isinstance(v, (int, float)) and v > 0 else None for k, d, v in (
            ("hr_max", 0, pick(a, "maxHR", "summaryDTO.maxHR")),
            ("kcal", 0, pick(a, "calories", "summaryDTO.calories")),
            ("cadence", 0, pick(a, "averageRunningCadenceInStepsPerMinute", "summaryDTO.averageRunCadence")),
            ("effect", 1, pick(a, "aerobicTrainingEffect", "summaryDTO.trainingEffect")),
        )},
        zones=zones if any(zones) else None,
    )


def call(fn, *args, **kw):
    """Ponów przy limicie zapytań i błędach serwera."""
    for wait in (5, 20, 60, None):
        try:
            return fn(*args, **kw)
        except HttpError as e:
            if wait is None or (e.status_code != 429 and e.status_code < 500):
                raise
            time.sleep(wait)


def merge_days(days: dict, parsed) -> None:
    for d, vals in parsed:
        if not d:
            continue
        vals = {k: v for k, v in vals.items() if v is not None}
        if vals:
            days.setdefault(d, {}).update(vals)


def fetch(api_key: str, start: date, end: date) -> dict:
    with tempfile.TemporaryDirectory() as tmp, PersonalApiAuthenticator(
        bearer_token_cache_file=Path(tmp) / "token.json"
    ) as auth:
        token = auth.obtain_token(api_key).access_token
    days, warnings = {}, []
    with GarminPersonalApiClient(token) as c:
        sets = [
            ("podsumowania dnia", c.get_daily_summaries, parse_summary),
            ("sen", c.get_daily_sleep_summaries, parse_sleep),
            ("HRV", c.get_daily_hrv_summaries, parse_hrv),
            ("VO2 max", c.get_daily_vo2_max, parse_vo2),
            ("waga", c.get_weight_measurements, parse_weight),
        ]
        for label, fn, parse in sets:
            lo = start
            try:
                while lo <= end:
                    hi = min(lo + timedelta(days=CHUNK - 1), end)
                    merge_days(days, parse(call(fn, lo, hi)))
                    lo = hi + timedelta(days=1)
            except HttpError as e:
                warnings.append(f"{label}: błąd {e.status_code}")
        acts, offset = [], 0
        while True:
            page = rows(call(c.search_activities, start=offset, limit=PAGE, start_date=start, end_date=end), "activities")
            acts += [a for a in map(parse_activity, page) if a]
            if len(page) < PAGE:
                break
            offset += PAGE
    return {"days": days, "activities": acts, "warnings": warnings}
