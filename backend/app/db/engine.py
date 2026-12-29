from pathlib import Path
from typing import Any

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session

BUSY_TIMEOUT_S = 30.0  # how long a write waits for another one; longer than any import window


def make_engine(db_path: Path) -> Engine:
    engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"timeout": BUSY_TIMEOUT_S},
        hide_parameters=True,  # an error text could log a key or a push address
    )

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
        read_only = conn.get_execution_options().get("read_only", False)
        # set every time: the pooled connection may have served the other kind before
        conn.exec_driver_sql(f"PRAGMA query_only={'ON' if read_only else 'OFF'}")
        # A write takes the lock at the start and waits for it there. Upgrading a read
        # transaction after someone else's write would fail at once instead (design D1).
        conn.exec_driver_sql("BEGIN" if read_only else "BEGIN IMMEDIATE")

    return engine


def read_session(engine: Engine) -> Session:
    """A session that never waits for a writer and fails on a write (design D1)."""
    return Session(engine.execution_options(read_only=True))
