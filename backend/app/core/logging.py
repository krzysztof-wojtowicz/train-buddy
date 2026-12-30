import json
import logging
import re
import sys
from datetime import UTC, datetime

from app.core.config import Settings


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        entry = {
            "timestamp": datetime.fromtimestamp(record.created, UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if record.exc_info:
            entry["exception"] = self.formatException(record.exc_info)
        return json.dumps(entry)  # json escapes newlines, so one entry stays on one line


def hide_calendar_secret(record: logging.LogRecord) -> bool:
    """The address of the calendar feed is all that protects it (remote-access design D6)."""
    if isinstance(record.args, tuple):
        record.args = tuple(
            re.sub(r"(/api/calendar/)[^\s?]+", r"\1***", a) if isinstance(a, str) else a
            for a in record.args
        )
    return True


def configure_logging(settings: Settings) -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(
        JsonFormatter()
        if settings.env == "prod"
        else logging.Formatter("%(asctime)s %(levelname)-7s %(name)s: %(message)s")
    )
    logging.basicConfig(level=settings.log_level, handlers=[handler], force=True)
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):  # route uvicorn through ours
        uv = logging.getLogger(name)
        uv.handlers.clear()
        uv.propagate = True
    logging.getLogger("uvicorn.access").addFilter(hide_calendar_secret)
    for name in ("httpx", "httpcore"):  # they log full URLs, and a push address is a secret
        logging.getLogger(name).setLevel(logging.WARNING)
