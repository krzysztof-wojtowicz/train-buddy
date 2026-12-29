import json
from base64 import urlsafe_b64decode, urlsafe_b64encode
from collections.abc import Callable
from urllib.parse import urlsplit

import http_ece
import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from app.core.config import Settings
from app.core.logging import configure_logging
from app.integrations.web_push import PushError, PushGone, WebPushClient, new_key, public_key

HOST = "web.push.example"
AUTH = b"0123456789abcdef"
KEY = new_key()
CONTENT = json.dumps({"title": "Today's training", "body": "Easy run, 45 min"}).encode()


def b64(raw: bytes) -> str:
    return urlsafe_b64encode(raw).rstrip(b"=").decode()


class Phone:
    """A browser's subscription, with the private key that never leaves it."""

    def __init__(self, name: str) -> None:
        self.endpoint = f"https://{HOST}/SECRET-{name}"
        self.private = ec.generate_private_key(ec.SECP256R1())
        point = self.private.public_key().public_bytes(
            Encoding.X962, PublicFormat.UncompressedPoint
        )
        self.keys = {"p256dh": b64(point), "auth": b64(AUTH)}

    def read(self, r: httpx.Request) -> dict[str, str]:
        raw = http_ece.decrypt(r.content, private_key=self.private, auth_secret=AUTH)
        return json.loads(raw)  # type: ignore[no-any-return]


def send(phone: Phone, answer: Callable[[httpx.Request], httpx.Response]) -> None:
    WebPushClient(httpx.MockTransport(answer)).send(
        KEY, phone.endpoint, **phone.keys, content=CONTENT
    )


def test_request_to_the_push_service() -> None:
    """spec: notifications / Private notifications / Request to the push service"""
    phone, seen = Phone("a"), []

    def answer(r: httpx.Request) -> httpx.Response:
        seen.append(r)
        return httpx.Response(201)

    send(phone, answer)
    (r,) = seen
    assert (r.method, str(r.url)) == ("POST", phone.endpoint)
    assert r.headers["content-encoding"] == "aes128gcm" and r.headers["ttl"] == "14400"
    assert b"Easy run" not in r.content and "Easy" not in str(r.headers)
    assert phone.read(r)["body"] == "Easy run, 45 min"
    with pytest.raises(http_ece.ECEException):
        Phone("b").read(r)

    scheme, token, key = r.headers["authorization"].replace("t=", "").replace("k=", "").split(" ")
    assert (scheme, key) == ("vapid", public_key(KEY))
    point = ec.EllipticCurvePublicKey.from_encoded_point(
        ec.SECP256R1(), urlsafe_b64decode(key + "=")
    )
    claims = jwt.decode(
        token.rstrip(","),
        point,
        algorithms=["ES256"],
        audience=f"https://{urlsplit(phone.endpoint).netloc}",
    )
    assert claims["sub"] == "mailto:push@example.com"  # neutral, no data of the user
    assert claims.keys() == {"aud", "exp", "sub"}


@pytest.mark.parametrize(
    ("status", "gone"),
    [
        (404, True),
        (410, True),
        (302, False),
        (403, False),
        (413, False),
        (429, False),
        (500, False),
    ],
)
def test_refused(status: int, gone: bool) -> None:
    """spec: notifications / Lost devices (404 and 410 differ from other errors)"""
    with pytest.raises(PushError) as e:
        send(Phone("a"), lambda r: httpx.Response(status, text="SECRET"))
    assert isinstance(e.value, PushGone) is gone
    assert str(e.value) == f"{HOST}: {status}"


def test_network_error() -> None:
    """spec: notifications / Private notifications / Failed send in the log (no answer)"""

    def boom(r: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout(f"no answer from {r.url}", request=r)

    with pytest.raises(PushError) as e:
        send(Phone("a"), boom)
    assert str(e.value) == f"{HOST}: ConnectTimeout" and e.value.__suppress_context__


def test_host_that_cannot_be_encoded() -> None:
    """spec: notifications / Morning notification (a bad host does not stop the other devices)"""
    phone = Phone("a")
    phone.endpoint = "https://xn--a/SECRET"
    with pytest.raises(PushError) as e:
        send(phone, lambda r: httpx.Response(201))
    assert "SECRET" not in str(e.value)


def test_http_library_logs_no_address(capsys: pytest.CaptureFixture[str]) -> None:
    """spec: notifications / Private notifications / Failed send in the log (httpx's own lines)"""
    configure_logging(Settings(log_level="DEBUG", _env_file=None))  # type: ignore[call-arg]
    send(Phone("a"), lambda r: httpx.Response(201))
    assert "SECRET" not in capsys.readouterr().out
