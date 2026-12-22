import json
from datetime import datetime, timedelta, timezone

import pytest

from sync import crypt, garmin, hevy, keys, main, strava
from sync.common import activity, kind_of, parse_utc
from sync.merge import combine

PW = "dlugie-haslo-testowe"
NOW = datetime(2026, 12, 22, 5, 0, tzinfo=timezone.utc)


def act(src, start, minutes, sport, **kw):
    return activity(src, start, parse_utc(start), minutes, sport, "x", **kw)


def test_crypt_roundtrip_and_wrong_password():
    box = crypt.encrypt({"a": "żółć"}, PW)
    assert crypt.decrypt(box, PW) == {"a": "żółć"}
    with pytest.raises(Exception):
        crypt.decrypt(box, PW + "x")
    with pytest.raises(ValueError):
        crypt.encrypt({}, "krotkie")


def test_kinds():
    assert [kind_of(s) for s in ("trail_running", "VirtualRide", "strength_training", "WeightTraining", "Hike", "lap_swimming")] == [
        "run", "ride", "strength", "strength", "other", "other"]


def test_merge_same_run_from_garmin_and_strava():
    out = combine([act("strava", "2026-12-20T07:00:05Z", 60, "Run", km=12.1), act("garmin", "2026-12-20 07:00:00", 61, "running", hr=150)])
    assert len(out) == 1 and out[0]["sources"] == ["garmin", "strava"] and out[0]["km"] == 12.1 and out[0]["hr"] == 150


def test_merge_hevy_with_watch_keeps_sets_and_heart_rate():
    out = combine([act("garmin", "2026-12-20 17:02:00", 70, "strength_training", hr=110),
                   act("hevy", "2026-12-20T17:00:00Z", 65, "strength", exercises=[{"title": "Przysiad"}])])
    assert len(out) == 1 and out[0]["exercises"] and out[0]["hr"] == 110


def test_merge_keeps_two_separate_runs_and_different_sports():
    assert len(combine([act("garmin", "2026-12-20 07:00:00", 30, "running"), act("strava", "2026-12-20T17:00:00Z", 30, "Run")])) == 2
    assert len(combine([act("garmin", "2026-12-20 07:00:00", 30, "running"), act("hevy", "2026-12-20T07:10:00Z", 30, "strength")])) == 2


def test_local_date_uses_polish_time():
    assert act("strava", "2026-07-01T22:30:00Z", 30, "Run")["date"] == "2026-07-02"


def test_garmin_parsers_tolerate_shapes_and_gaps():
    sleep = dict(garmin.parse_sleep([{"calendarDate": "2026-12-20", "sleepTimeSeconds": 27000, "deepSleepSeconds": 3600}, {"calendarDate": "2026-12-21"}]))
    assert sleep["2026-12-20"]["sleep"] == 450 and "2026-12-21" not in sleep
    hrv = dict(garmin.parse_hrv({"hrvSummaries": [{"calendarDate": "2026-12-20", "lastNightAvg": 52, "baseline": {"balancedLow": 45, "balancedUpper": 60}}]}))
    assert hrv["2026-12-20"] == {"hrv": 52, "hrv_low": 45, "hrv_high": 60}
    day = dict(garmin.parse_summary({"data": [{"calendarDate": "2026-12-20", "heartRate": {"restingValue": 48}, "stress": {"avgLevel": 25},
                                               "bodyBattery": {"minValue": 20, "maxValue": 88}, "movement": {"steps": {"value": 9000}}}]}))
    assert day["2026-12-20"] == {"rhr": 48, "steps": 9000, "stress": 25, "bb_high": 88, "bb_low": 20}
    assert dict(garmin.parse_weight(None)) == {}


def test_hevy_skips_warmups():
    w = {"id": "1", "title": "Push", "start_time": "2026-12-20T17:00:00Z", "end_time": "2026-12-20T18:00:00Z",
         "exercises": [{"title": "Bench", "exercise_template_id": "A", "sets": [
             {"type": "warmup", "weight_kg": 40, "reps": 10}, {"type": "normal", "weight_kg": 80, "reps": 5}]}]}
    a = hevy.parse(w, {"A": "chest"})
    assert a["sets"] == 1 and a["volume"] == 400 and a["exercises"][0]["muscle"] == "chest"


def test_one_failing_source_keeps_last_good_data(monkeypatch):
    env = {"GARMIN_PERSONAL_API_KEY": "k", "HEVY_API_KEY": "h"}
    good = {"days": {"2026-12-21": {"sleep": 400}}, "activities": [act("garmin", "2026-12-21 07:00:00", 30, "running")], "warnings": []}
    monkeypatch.setattr(garmin, "fetch", lambda *a: good)
    monkeypatch.setattr(hevy, "fetch", lambda *a: [])
    st = {}
    main.build(env, st, NOW)

    def boom(*a):
        raise garmin.HttpError(status_code=401, method="GET", url="u", response_text="sekret")
    monkeypatch.setattr(garmin, "fetch", boom)
    data = main.build(env, st, NOW + timedelta(days=1))
    assert data["sources"]["garmin"]["state"] == "error" and "sekret" not in json.dumps(data)
    assert data["sources"]["hevy"]["state"] == "ok" and data["sources"]["strava"]["state"] == "off"
    assert len(data["activities"]) == 1 and any(d.get("sleep") == 400 for d in data["days"])


def test_strava_rotates_token_and_drops_old_copy(monkeypatch):
    env = {"STRAVA_CLIENT_ID": "1", "STRAVA_CLIENT_SECRET": "s", "STRAVA_CODE": "c"}
    used = []

    def tok(*a, refresh_token=None, code=None):
        used.append(refresh_token or code)
        return "access", f"r{len(used)}"
    monkeypatch.setattr(strava, "get_token", tok)
    monkeypatch.setattr(strava, "fetch", lambda *a: [act("strava", "2026-12-21T07:00:00Z", 30, "Run")])
    monkeypatch.setattr(strava, "fetch_tracks", lambda *a: {})
    st = {}
    main.build(env, st, NOW)
    main.build(env, st, NOW)
    assert used == ["c", "r1"] and st["strava_token"] == "r2"

    def boom(*a):
        raise RuntimeError
    monkeypatch.setattr(strava, "fetch", boom)
    assert main.build(env, st, NOW + timedelta(days=3))["activities"]
    assert main.build(env, st, NOW + timedelta(days=8))["activities"] == []


TEMPLATE = """Name:   DASHBOARD_PASSWORD
Secret: moje dlugie haslo 1

Name:   GARMIN_PERSONAL_API_KEY
Secret: GCDC_a.b.c+/=

Name:   STRAVA_CLIENT_ID
Secret: 987
STRAVA_CLIENT_SECRET=abc
HEVY_API_KEY: "h-1"

Name:   STRAVA_CODE
Secret: xxxxxxxxxxxx
"""
PARSED = {"DASHBOARD_PASSWORD": "moje dlugie haslo 1", "GARMIN_PERSONAL_API_KEY": "GCDC_a.b.c+/=",
          "STRAVA_CLIENT_ID": "987", "STRAVA_CLIENT_SECRET": "abc", "HEVY_API_KEY": "h-1"}


def test_keys_from_pasted_template():
    assert keys.load({"KLUCZE": TEMPLATE}) == PARSED
    assert keys.load({"DASHBOARD_PASSWORD": TEMPLATE.replace("\n", "\r\n"), "HEVY_API_KEY": ""}) == PARSED
    assert keys.load({"KLUCZE": TEMPLATE, "STRAVA_CODE": " c1 "}) == {**PARSED, "STRAVA_CODE": "c1"}


def test_plain_secrets_are_untouched():
    assert keys.load({"DASHBOARD_PASSWORD": "pies: kot = 123456 x", "GARMIN_PERSONAL_API_KEY": "k"}) == {
        "DASHBOARD_PASSWORD": "pies: kot = 123456 x", "GARMIN_PERSONAL_API_KEY": "k"}


def streams(n=601, stop=(200, 260)):
    d, dist, moving = 0, [], []
    for i in range(n):
        go = not stop[0] <= i < stop[1]
        d += 3 if go and i else 0
        dist.append(d)
        moving.append(go)
    return {k: {"data": v} for k, v in {"time": list(range(n)), "distance": dist, "moving": moving, "heartrate": [150] * n,
                                        "altitude": [100.0] * n, "latlng": [[52 + i / 1e5, 21] for i in range(n)]}.items()}


def test_streams_become_chart_points_and_kilometres_without_stops():
    t = strava.parse_streams(streams())
    assert len(t["t"]) == len(t["hr"]) == len(t["v"]) == len(t["km"]) <= strava.POINTS
    assert t["t"][-1] == 540 and t["km"][-1] == 1.62
    assert [s[0] for s in t["splits"]] == [1.0, 0.62] and sum(s[1] for s in t["splits"]) == 540
    assert max(v for v in t["v"] if v is not None) < 3.6


def test_streams_tolerate_gaps():
    s = streams()
    for k in ("latlng", "heartrate", "moving", "altitude", "distance"):
        s.pop(k)
        assert strava.parse_streams(s)["t"]
    assert strava.parse_streams({}) is None


def test_tracks_are_cached_limited_and_refreshed():
    calls = []

    class R:
        status_code, ok = 200, True
        json = staticmethod(streams)

    class Session:
        def get(self, url, **kw):
            calls.append(url)
            return R
    acts = [{**act("strava", f"2026-12-{d:02d}T07:00:00Z", 30, "Run"), "id": f"strava:{d}"} for d in range(1, 11)]
    got = strava.fetch_tracks("t", acts, {}, NOW, limit=4, session=Session())
    assert sorted(got) == ["10", "7", "8", "9"] and len(calls) == 4
    got = strava.fetch_tracks("t", acts, got, NOW, limit=20, session=Session())
    assert len(got) == 10 and len(calls) == 10
    strava.fetch_tracks("t", acts, got, NOW + timedelta(days=6), limit=20, session=Session())
    assert len(calls) == 20
