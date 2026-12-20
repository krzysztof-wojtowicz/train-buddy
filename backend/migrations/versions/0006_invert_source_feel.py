"""Recompute activity.source_feel: intervals.icu feel runs 1 = strong ... 5 = weak (design D3)."""

from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Recomputed from raw_json, so the result is right whatever 0005 stored.
    v = "json_extract(raw_json, '$.feel')"
    op.execute(
        f"UPDATE activity SET source_feel = CASE WHEN json_type(raw_json, '$.feel') = 'integer' "
        f"AND {v} BETWEEN 1 AND 5 THEN 6 - {v} END"
    )
