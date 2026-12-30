from pathlib import Path
from typing import Literal, Self

from pydantic import Field, SecretStr, model_validator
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

    # Remote access through Cloudflare: all three or none.
    public_host: str = Field(default="", pattern=r"^[A-Za-z0-9.-]*$")
    access_team: str = Field(default="", pattern=r"^[A-Za-z0-9-]*$")
    access_aud: str = Field(default="", pattern=r"^[A-Za-z0-9, ]*$")

    @model_validator(mode="after")
    def remote_access_complete(self) -> Self:
        self.public_host = self.public_host.lower()
        values = {
            "TB_PUBLIC_HOST": self.public_host,
            "TB_ACCESS_TEAM": self.access_team,
            "TB_ACCESS_AUD": self.access_audience,
        }
        missing = [name for name, value in values.items() if not value]
        if 0 < len(missing) < len(values):
            raise ValueError(f"remote access also needs {', '.join(missing)}")
        return self

    @property
    def access_audience(self) -> list[str]:
        return [aud for part in self.access_aud.split(",") if (aud := part.strip())]

    @property
    def sync_configured(self) -> bool:
        return bool(self.intervals_athlete_id and self.intervals_api_key)

    @property
    def db_path(self) -> Path:
        return self.data_dir / "train-buddy.db"
