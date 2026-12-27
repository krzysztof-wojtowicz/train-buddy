from pathlib import Path
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Runtime configuration from `TB_*` environment variables or `.env`."""

    model_config = SettingsConfigDict(env_prefix="TB_", env_file=".env", extra="ignore")

    data_dir: Path = Path("data")
    host: str = "127.0.0.1"
    port: int = 8420
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    env: Literal["dev", "prod"] = "dev"
    static_dir: Path = REPO_ROOT / "frontend" / "build"

    intervals_athlete_id: str | None = None
    intervals_api_key: SecretStr | None = None
    intervals_poll_minutes: int = 15
    garmin_api_key: SecretStr | None = None

    @property
    def sync_configured(self) -> bool:
        return bool(self.intervals_athlete_id and self.intervals_api_key)

    @property
    def db_path(self) -> Path:
        return self.data_dir / "train-buddy.db"
