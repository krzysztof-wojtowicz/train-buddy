from pathlib import Path
from typing import Literal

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

    @property
    def db_path(self) -> Path:
        return self.data_dir / "train-buddy.db"
