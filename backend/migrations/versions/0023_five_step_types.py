"""No steady type, no unwell flag (simplify-steps-and-check-in design D3)."""

import json
from typing import Any

import sqlalchemy as sa
from alembic import op

revision = "0023"
down_revision = "0022"
branch_labels = None
depends_on = None


def _type(target: dict[str, Any] | None) -> str:
    if target is None:
        return "other"
    return "warmup" if target["mode"] == "zone" and target["low"] <= 2 else "interval"


def upgrade() -> None:
    conn = op.get_bind()
    # revision and updated_at stay, so a pushed week stays pushed
    for table in ("planned_workout", "workout_template"):
        for id_, raw in conn.execute(sa.text(f"SELECT id, steps FROM {table}")).all():
            entries = json.loads(raw)
            steady = [
                s
                for e in entries
                for s in (e["steps"] if e["kind"] == "repeat" else [e])
                if s["type"] == "steady"
            ]
            if not steady:
                continue
            for s in steady:
                s["type"] = _type(s.get("target"))
            conn.execute(
                sa.text(f"UPDATE {table} SET steps = :s WHERE id = :i"),
                {"s": json.dumps(entries), "i": id_},
            )
    # 0.725 is halfway between the factors of zones 2 and 3, holds until the recomputation
    op.execute(
        "UPDATE activity_segment SET type = CASE WHEN intensity IS NULL THEN 'other'"
        " WHEN intensity <= 0.725 THEN 'warmup' ELSE 'interval' END WHERE type = 'steady'"
    )
    op.execute("DELETE FROM segment_correction WHERE type = 'steady'")
    op.execute(
        "UPDATE check_in SET note = substr('Ill or injured'"
        " || CASE WHEN note = '' THEN '' ELSE '. ' || note END, 1, 500) WHERE unwell"
    )
    with op.batch_alter_table("check_in") as b:
        b.drop_column("unwell")


def downgrade() -> None:
    # the types stay: steady cannot be told apart any more
    with op.batch_alter_table("check_in") as b:
        b.add_column(sa.Column("unwell", sa.Boolean, nullable=False, server_default=sa.false()))
