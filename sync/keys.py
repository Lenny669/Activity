"""Odczyt kluczy z sekretów. Można dodać je osobno albo wkleić cały szablon do jednego sekretu.

Rozumie zapisy "NAZWA=wartość", "NAZWA: wartość" oraz pary linii "Name: NAZWA" i "Secret: wartość".
"""
import re

NAMES = ("DASHBOARD_PASSWORD", "GARMIN_PERSONAL_API_KEY", "HEVY_API_KEY",
         "STRAVA_CLIENT_ID", "STRAVA_CLIENT_SECRET", "STRAVA_CODE")
BUNDLE = "KLUCZE"
_NAME = "|".join(NAMES)
_PLACEHOLDER = re.compile(r"xxxx|^twoje-haslo|^123456$", re.I)


def parse(text: str) -> dict:
    """Wszystkie pary z wklejonego szablonu. Puste i niewypełnione pola pomija."""
    out, current = {}, None
    for line in text.splitlines():
        line = line.strip().strip("`")
        head = re.match(rf"(?:name\s*[:=]\s*)?({_NAME})\s*(?:[:=]\s*(.*))?$", line, re.I)
        if head:
            current, value = head[1].upper(), head[2] or ""
        elif current:
            value = re.sub(r"^(?:secret|value)\s*[:=]\s*", "", line, flags=re.I)
        else:
            continue
        value = value.strip().strip("\"'")
        if value:
            if not _PLACEHOLDER.search(value):
                out[current] = value
            current = None
    return out


def load(env) -> dict:
    keys = {n: env[n].strip() for n in NAMES if (env.get(n) or "").strip()}
    pasted = parse(env.get(BUNDLE) or "")
    for name, value in list(keys.items()):  # szablon wklejony omyłkowo do jednego z pól
        if "\n" in value and (found := parse(value)):
            del keys[name]
            pasted = {**found, **pasted}
    return {**pasted, **keys}
