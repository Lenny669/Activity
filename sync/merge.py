"""Łączenie tego samego treningu z kilku aplikacji w jeden wpis."""
from datetime import datetime, timedelta

ORDER = {"hevy": 0, "garmin": 1, "strava": 2}  # czyje pola wygrywają


def _span(a):
    s = datetime.fromisoformat(a["start"])
    return s, s + timedelta(minutes=max(a["min"], 1))


def same(a, b) -> bool:
    if set(a["sources"]) & set(b["sources"]):
        return False
    if a["kind"] != b["kind"] and "other" not in (a["kind"], b["kind"]):
        return False
    (s1, e1), (s2, e2) = _span(a), _span(b)
    overlap = (min(e1, e2) - max(s1, s2)).total_seconds()
    shorter = min((e1 - s1).total_seconds(), (e2 - s2).total_seconds())
    return overlap >= 0.5 * shorter


def combine(activities):
    out = []
    for a in sorted(activities, key=lambda a: ORDER[a["sources"][0]]):
        twin = next((o for o in out if o["date"] == a["date"] and same(o, a)), None)
        if twin is None:
            out.append(dict(a))
            continue
        twin["sources"] = twin["sources"] + a["sources"]
        if twin["kind"] == "other":
            twin["kind"] = a["kind"]
        for k, v in a.items():
            if twin.get(k) is None:
                twin[k] = v
    return sorted(out, key=lambda a: a["start"])
