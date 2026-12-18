from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    static = tmp_path / "build"
    static.mkdir()
    (static / "index.html").write_text("<html>index</html>")
    (static / "robots.txt").write_text("static-file")
    return Settings(data_dir=tmp_path / "data", static_dir=static, _env_file=None)  # type: ignore[call-arg]


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    settings.data_dir.mkdir()
    with TestClient(create_app(settings)) as c:
        yield c
