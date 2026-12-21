from pathlib import Path
from typing import Any

from sqlalchemy import Engine, create_engine, event


def make_engine(db_path: Path) -> Engine:
    engine = create_engine(f"sqlite:///{db_path}")

    @event.listens_for(engine, "connect")
    def on_connect(dbapi_conn: Any, _: Any) -> None:
        dbapi_conn.isolation_level = None  # we emit BEGIN ourselves, see on_begin
        dbapi_conn.execute("PRAGMA journal_mode=WAL")
        dbapi_conn.execute("PRAGMA foreign_keys=ON")
        # SQLite's lower()/LIKE fold only ASCII, and activity names have Polish letters
        dbapi_conn.create_function(
            "casefold", 1, lambda s: s.casefold() if s is not None else None, deterministic=True
        )

    @event.listens_for(engine, "begin")
    def on_begin(conn: Any) -> None:
        # pysqlite would otherwise not open a transaction before DDL, so a failed
        # migration would leave partial schema behind.
        conn.exec_driver_sql("BEGIN")

    return engine
