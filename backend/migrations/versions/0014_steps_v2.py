"""Steps v2: no manual values, no percent targets, lap length (design D2)."""

import json
from typing import Any

import sqlalchemy as sa
from alembic import op

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None

TABLES = ("planned_workout", "workout_template")


def _step(s: dict[str, Any]) -> dict[str, Any]:
    t = s.get("target")
    if t and t["mode"] == "percent":
        s["target"] = None
    elif t and t["mode"] == "zone":
        t["high"] = None  # a zone range keeps its low zone
    if s.pop("press_lap", False):
        s["length"] = {"unit": "lap"}
    return s


def _rewrite(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    for e in entries:
        for s in e["steps"] if e["kind"] == "repeat" else [e]:
            _step(s)
    return entries


def upgrade() -> None:
    conn = op.get_bind()
    for table in TABLES:
        for id_, steps in conn.execute(sa.text(f"SELECT id, steps FROM {table}")).all():
            conn.execute(
                sa.text(f"UPDATE {table} SET steps = :s WHERE id = :i"),
                {"s": json.dumps(_rewrite(json.loads(steps))), "i": id_},
            )
        with op.batch_alter_table(table) as b:
            b.drop_column("manual_duration_s")
            b.drop_column("manual_load")


def downgrade() -> None:
    for table in TABLES:
        with op.batch_alter_table(table) as b:
            b.add_column(sa.Column("manual_duration_s", sa.Integer(), nullable=True))
            b.add_column(sa.Column("manual_load", sa.Integer(), nullable=True))
