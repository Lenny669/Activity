"""Szyfrowanie danych: gzip, potem AES-256-GCM z kluczem z hasła (PBKDF2-SHA256).

Ten sam format czyta przeglądarka w site/js/vault.js.
"""
import base64
import gzip
import json
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ITERATIONS = 600_000
MIN_PASSWORD = 14


def _key(password: str, salt: bytes, iterations: int) -> bytes:
    return PBKDF2HMAC(SHA256(), 32, salt, iterations).derive(password.encode())


def check_password(password: str) -> None:
    if len(password) < MIN_PASSWORD:
        raise ValueError(f"DASHBOARD_PASSWORD musi mieć co najmniej {MIN_PASSWORD} znaków.")


def encrypt(obj, password: str, salt: bytes | None = None) -> dict:
    """Zaszyfruj obiekt. Stała sól pozwala przeglądarce zapamiętać klucz między dniami."""
    check_password(password)
    salt = salt or os.urandom(16)
    iv = os.urandom(12)
    raw = gzip.compress(json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode())
    ct = AESGCM(_key(password, salt, ITERATIONS)).encrypt(iv, raw, None)
    b64 = lambda b: base64.b64encode(b).decode()
    return {"v": 1, "iter": ITERATIONS, "salt": b64(salt), "iv": b64(iv), "ct": b64(ct)}


def decrypt(box: dict, password: str):
    d = lambda k: base64.b64decode(box[k])
    raw = AESGCM(_key(password, d("salt"), box["iter"])).decrypt(d("iv"), d("ct"), None)
    return json.loads(gzip.decompress(raw))
