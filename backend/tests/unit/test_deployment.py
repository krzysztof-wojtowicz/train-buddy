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


def test_compose_builds_for_the_host_and_loopback() -> None:
    """No fixed platform, so the Raspberry Pi builds arm64; published on loopback only."""
    compose = (ROOT / "compose.yaml").read_text()
    assert "platform" not in compose
    assert '"127.0.0.1:8420:8420"' in compose


def test_backup_is_separate_from_the_app() -> None:
    """The backup starts only on demand, reads the data only, and keeps its keys from the app."""
    compose = (ROOT / "compose.yaml").read_text()
    app, backup = compose.split("  backup: &restic\n")
    assert ".env.backup" not in app
    backup = backup.split("  restore:\n")[0]
    assert "profiles: [backup]" in backup
    assert "train-buddy-data:/data:ro" in backup
    assert "hostname: runtime" in backup


def test_backup_retention() -> None:
    """spec: service-operations / Off-site backup / Old copies are removed"""
    script = (ROOT / "scripts" / "backup-offsite.sh").read_text()
    assert "set -euo pipefail" in script
    assert "--keep-daily 14 --keep-monthly 12" in script
    assert script.index("restic backup") < script.index("restic forget")


def test_compose_forces_prod_logging():
    """spec: service-operations / Structured logging / Production log format"""
    assert "TB_ENV: prod" in (ROOT / "compose.yaml").read_text()
