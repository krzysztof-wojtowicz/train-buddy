from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine

MIGRATIONS_DIR = Path(__file__).resolve().parents[2] / "migrations"


def upgrade_to_head(engine: Engine, script_location: Path = MIGRATIONS_DIR) -> None:
    """Apply pending migrations, one transaction each. Raises on failure."""
    cfg = Config()
    cfg.set_main_option("script_location", str(script_location))
    cfg.attributes["engine"] = engine
    command.upgrade(cfg, "head")
