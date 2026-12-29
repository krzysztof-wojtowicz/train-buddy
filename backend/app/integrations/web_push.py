"""Web Push: an encrypted message to one browser (RFC 8291, 8292), no DB access (design D7).

The push service gets the ciphertext and a signed token, no text and no data of the user.
"""

import time
from base64 import urlsafe_b64decode, urlsafe_b64encode
from urllib.parse import urlsplit

import http_ece
import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import (
    Encoding,
    NoEncryption,
    PrivateFormat,
    PublicFormat,
    load_pem_private_key,
)

TTL_S = 4 * 3600  # how long the service keeps it for a device that is off
TOKEN_S = 12 * 3600  # at most 24 h allowed
CONTACT = "mailto:push@example.com"  # required by Apple; neutral, never the user's


class PushError(Exception):
    """The text holds the host and the status only."""


class PushGone(PushError):
    """The subscription no longer exists."""


def new_key() -> str:
    key = ec.generate_private_key(ec.SECP256R1())
    return key.private_bytes(Encoding.PEM, PrivateFormat.PKCS8, NoEncryption()).decode()


def public_key(private_pem: str) -> str:
    """In the form browsers take as `applicationServerKey`."""
    key = load_pem_private_key(private_pem.encode(), None).public_key()
    point = key.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    return urlsafe_b64encode(point).rstrip(b"=").decode()


def device_keys(p256dh: str, auth: str) -> tuple[ec.EllipticCurvePublicKey, bytes]:
    """Raises ValueError for keys no browser makes."""
    point, secret = (urlsafe_b64decode(v + "==") for v in (p256dh, auth))
    if len(secret) != 16:
        raise ValueError("auth must be 16 bytes")
    return ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), point), secret


class WebPushClient:
    def __init__(self, transport: httpx.BaseTransport | None = None) -> None:
        self._http = httpx.Client(transport=transport, timeout=10)

    def send(self, private_pem: str, endpoint: str, p256dh: str, auth: str, content: bytes) -> None:
        host = urlsplit(endpoint).netloc
        point, secret = device_keys(p256dh, auth)
        token = jwt.encode(
            {"aud": f"https://{host}", "exp": int(time.time()) + TOKEN_S, "sub": CONTACT},
            private_pem,
            algorithm="ES256",
        )
        body = http_ece.encrypt(
            content,
            private_key=ec.generate_private_key(ec.SECP256R1()),
            dh=point,
            auth_secret=secret,
        )
        headers = {
            "Authorization": f"vapid t={token}, k={public_key(private_pem)}",
            "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream",
            "TTL": str(TTL_S),
        }
        try:
            status = self._http.post(endpoint, content=body, headers=headers).status_code
        except (httpx.HTTPError, httpx.InvalidURL, UnicodeError) as e:  # its text holds the address
            raise PushError(f"{host}: {type(e).__name__}") from None
        if status in (404, 410):
            raise PushGone(f"{host}: {status}")
        if not 200 <= status < 300:
            raise PushError(f"{host}: {status}")
