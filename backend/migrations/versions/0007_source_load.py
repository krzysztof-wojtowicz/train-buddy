"""Add activity.source_load and source_load_method, backfilled from raw_json (design D1)."""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("activity", sa.Column("source_load", sa.Float(), nullable=True))
    op.add_column("activity", sa.Column("source_load_method", sa.Text(), nullable=True))
    load = "json_extract(raw_json, '$.icu_training_load')"
    is_num = "json_type(raw_json, '$.icu_training_load') IN ('integer', 'real')"
    op.execute(f"UPDATE activity SET source_load = {load} WHERE {is_num}")
    op.execute(
        "UPDATE activity SET source_load_method = CASE "
        f"WHEN json_extract(raw_json, '$.power_load') = {load} THEN 'power' "
        f"WHEN json_extract(raw_json, '$.pace_load') = {load} THEN 'pace' "
        f"WHEN json_extract(raw_json, '$.hr_load') = {load} THEN 'hr' "
        f"ELSE 'source' END WHERE {is_num}"
    )
