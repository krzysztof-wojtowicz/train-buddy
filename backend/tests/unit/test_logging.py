import json
import logging

import pytest

from app.core.config import Settings
from app.core.logging import configure_logging


def test_production_log_format(capsys: pytest.CaptureFixture[str]) -> None:
    """spec: service-operations / Structured logging / Production log format"""
    configure_logging(Settings(env="prod", _env_file=None))  # type: ignore[call-arg]
    logging.getLogger("tb.test").info("hello\nworld")
    lines = capsys.readouterr().out.splitlines()
    assert len(lines) == 1
    entry = json.loads(lines[0])
    assert entry["level"] == "INFO"
    assert entry["message"] == "hello\nworld"
    assert entry["timestamp"]
    assert entry["logger"] == "tb.test"


def test_dev_log_is_human_readable(capsys: pytest.CaptureFixture[str]) -> None:
    """spec: service-operations / Structured logging / Production log format"""
    configure_logging(Settings(env="dev", _env_file=None))  # type: ignore[call-arg]
    logging.getLogger("tb.dev").info("hello")
    out = capsys.readouterr().out
    assert "hello" in out
    with pytest.raises(json.JSONDecodeError):
        json.loads(out)


@pytest.mark.parametrize("path", ["/api/calendar/s3cret-_x.ics", "/api/calendar/s3cret?a=b"])
def test_calendar_secret_is_not_logged(capsys: pytest.CaptureFixture[str], path: str) -> None:
    """spec: service-operations / No secrets in the logs / Calendar app reads the feed"""
    configure_logging(Settings(env="prod", _env_file=None))  # type: ignore[call-arg]
    args = ("1.2.3.4:5", "GET", path, "1.1", 200)  # as uvicorn logs a request
    logging.getLogger("uvicorn.access").info('%s - "%s %s HTTP/%s" %d', *args)
    message = json.loads(capsys.readouterr().out)["message"]
    assert message.startswith('1.2.3.4:5 - "GET /api/calendar/***') and "s3cret" not in message
