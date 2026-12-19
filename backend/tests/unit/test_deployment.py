"""File-level checks of the deployment artifacts (docker itself is verified manually)."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]


def test_compose_persists_data_volume():
    """spec: service-operations / Containerized deployment / Data survives redeploy"""
    compose = (ROOT / "compose.yaml").read_text()
    assert "train-buddy-data:/data" in compose
    assert "TB_DATA_DIR: /data" in compose


def test_compose_restarts_after_reboot():
    """spec: service-operations / Containerized deployment / Restart after host reboot"""
    assert "restart: unless-stopped" in (ROOT / "compose.yaml").read_text()


def test_compose_targets_amd64_and_loopback():
    """Compose targets linux/amd64 and publishes on loopback only."""
    compose = (ROOT / "compose.yaml").read_text()
    assert "linux/amd64" in compose
    assert '"127.0.0.1:8420:8420"' in compose


def test_compose_forces_prod_logging():
    """spec: service-operations / Structured logging / Production log format"""
    assert "TB_ENV: prod" in (ROOT / "compose.yaml").read_text()
