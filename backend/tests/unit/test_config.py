from pathlib import Path

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app


def test_start_with_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    """spec: service-operations / Environment-based configuration / Start with defaults"""
    for k in ("DATA_DIR", "HOST", "PORT", "LOG_LEVEL", "ENV"):
        monkeypatch.delenv(f"TB_{k}", raising=False)
    s = Settings(_env_file=None)  # type: ignore[call-arg]
    assert (s.data_dir, s.host, s.port, s.log_level, s.env) == (
        Path("data"),
        "127.0.0.1",
        8420,
        "INFO",
        "dev",
    )


def test_override_data_directory(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    """spec: service-operations / Environment-based configuration / Override data directory"""
    monkeypatch.setenv("TB_DATA_DIR", str(tmp_path))
    s = Settings(_env_file=None)  # type: ignore[call-arg]
    assert s.data_dir == tmp_path
    assert s.db_path.parent == tmp_path


def test_invalid_configuration_names_setting(monkeypatch: pytest.MonkeyPatch) -> None:
    """spec: service-operations / Environment-based configuration / Invalid configuration"""
    monkeypatch.setenv("TB_PORT", "abc")
    with pytest.raises(ValidationError, match="port"):
        Settings(_env_file=None)  # type: ignore[call-arg]


@pytest.mark.parametrize(
    ("var", "value"),
    [("PORT", ""), ("LOG_LEVEL", "LOUD"), ("ENV", "staging")],
)
def test_invalid_values_rejected(monkeypatch: pytest.MonkeyPatch, var: str, value: str) -> None:
    """spec: service-operations / Environment-based configuration / Invalid configuration"""
    monkeypatch.setenv(f"TB_{var}", value)
    with pytest.raises(ValidationError, match=var.lower()):
        Settings(_env_file=None)  # type: ignore[call-arg]


def test_invalid_configuration_logs_error(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    """spec: service-operations / Environment-based configuration / Invalid configuration"""
    monkeypatch.setenv("TB_PORT", "abc")
    with pytest.raises(ValidationError):
        create_app()
    assert "Invalid configuration: port" in caplog.text


def test_sync_configuration(monkeypatch: pytest.MonkeyPatch) -> None:
    """Task 1.1 check."""
    for k in ("ATHLETE_ID", "API_KEY"):
        monkeypatch.delenv(f"TB_INTERVALS_{k}", raising=False)
    assert not Settings(_env_file=None).sync_configured  # type: ignore[call-arg]
    assert Settings(_env_file=None).intervals_poll_minutes == 15  # type: ignore[call-arg]
    monkeypatch.setenv("TB_INTERVALS_ATHLETE_ID", "i1")
    assert not Settings(_env_file=None).sync_configured  # type: ignore[call-arg]
    monkeypatch.setenv("TB_INTERVALS_API_KEY", "s3cr3t-key")
    s = Settings(_env_file=None)  # type: ignore[call-arg]
    assert s.sync_configured
    assert "s3cr3t" not in repr(s)


def test_incomplete_remote_access(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    """spec: service-operations / Remote access settings / Incomplete settings"""
    monkeypatch.setenv("TB_PUBLIC_HOST", "runtime.example.com")
    monkeypatch.setenv("TB_ACCESS_AUD", " , ")
    with pytest.raises(ValidationError):
        create_app()
    assert "TB_ACCESS_TEAM, TB_ACCESS_AUD" in caplog.text


@pytest.mark.parametrize(
    ("var", "value"),
    [("PUBLIC_HOST", "https://x.example"), ("ACCESS_TEAM", "team.cloudflareaccess.com")],
)
def test_addresses_instead_of_names(monkeypatch: pytest.MonkeyPatch, var: str, value: str) -> None:
    """spec: service-operations / Environment-based configuration / Invalid configuration"""
    monkeypatch.setenv(f"TB_{var}", value)
    with pytest.raises(ValidationError, match=var.lower()):
        Settings(_env_file=None)  # type: ignore[call-arg]


def test_complete_remote_access(monkeypatch: pytest.MonkeyPatch) -> None:
    """spec: service-operations / Remote access settings (all three)"""
    monkeypatch.setenv("TB_PUBLIC_HOST", "Runtime.example.com")
    monkeypatch.setenv("TB_ACCESS_TEAM", "team")
    monkeypatch.setenv("TB_ACCESS_AUD", "a, b")
    s = Settings(_env_file=None)  # type: ignore[call-arg]
    assert (s.public_host, s.access_audience) == ("runtime.example.com", ["a", "b"])
