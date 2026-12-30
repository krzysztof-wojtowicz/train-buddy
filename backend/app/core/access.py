"""Who may reach the service in production (remote-access design D1)."""

import logging
from urllib.parse import urlsplit

import jwt
from jwt import PyJWKClient, PyJWKClientConnectionError
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.config import Settings

logger = logging.getLogger(__name__)

LOCAL = {"localhost", "127.0.0.1", "::1"}
# Needs no login: calendar apps cannot sign in, so the secret in the address decides.
CALENDAR = "/api/calendar/"
KEYS_LIFESPAN_S = 3600  # a replaced key stays valid for 7 days


class AccessGuard:
    """Outside localhost only the public host answers, and only to a Cloudflare Access token."""

    def __init__(self, app: ASGIApp, settings: Settings) -> None:
        self.app = app
        self.host = settings.public_host
        self.audience = settings.access_audience
        self.issuer = f"https://{settings.access_team}.cloudflareaccess.com"
        self.keys = PyJWKClient(
            f"{self.issuer}/cdn-cgi/access/certs", lifespan=KEYS_LIFESPAN_S, timeout=5
        )

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and (refusal := await self._refusal(scope)):
            await refusal(scope, receive, send)
            return
        await self.app(scope, receive, send)

    async def _refusal(self, scope: Scope) -> JSONResponse | None:
        headers = Headers(scope=scope)
        host = _host(headers.getlist("host"))
        if host in LOCAL:
            return None
        if not self.host or host != self.host:
            return _refuse(403, "unknown host")
        if scope["method"] == "GET" and scope["path"].startswith(CALENDAR):
            return None
        token = headers.get("cf-access-jwt-assertion")
        if not token:
            return _refuse(403, "no Access token")
        try:
            await run_in_threadpool(self._check, token)  # may load the keys
        except PyJWKClientConnectionError:
            return _refuse(503, "the Access keys cannot be loaded")
        except jwt.PyJWTError as e:
            return _refuse(403, f"invalid Access token ({type(e).__name__})")
        return None

    def _check(self, token: str) -> None:
        jwt.decode(
            token,
            self.keys.get_signing_key_from_jwt(token),
            algorithms=["RS256"],
            audience=self.audience,
            issuer=self.issuer,
            options={"require": ["exp", "aud", "iss"]},
        )


def _host(values: list[str]) -> str | None:
    """The host name without a port; None when it is missing, doubled or malformed."""
    try:
        return urlsplit(f"//{values[0]}").hostname if len(values) == 1 else None
    except ValueError:
        return None


def _refuse(status: int, reason: str) -> JSONResponse:
    logger.warning("Request refused: %s", reason)  # never the token or the address
    return JSONResponse({"detail": "Access denied"}, status)
