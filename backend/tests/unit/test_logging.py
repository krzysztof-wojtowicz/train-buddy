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
