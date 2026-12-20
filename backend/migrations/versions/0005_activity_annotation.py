"""Source RPE/feel on activity and the user-data table activity_annotation (design D1, D3)."""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def _scaled(field: str, top: int) -> str:
    # Same rule as the normalizer: a whole number 1..top, else NULL.
    v = f"json_extract(raw_json, '$.{field}')"
    is_int = f"json_type(raw_json, '$.{field}') = 'integer'"
    return f"CASE WHEN {is_int} AND {v} BETWEEN 1 AND {top} THEN {v} END"


def upgrade() -> None:
    op.add_column("activity", sa.Column("source_rpe", sa.Integer))
    op.add_column("activity", sa.Column("source_feel", sa.Integer))
    op.execute(
        f"UPDATE activity SET source_rpe = {_scaled('icu_rpe', 10)}, "
        f"source_feel = {_scaled('feel', 5)}"
    )
    op.create_table(
        "activity_annotation",
        sa.Column(
            "activity_id",
            sa.String,
            sa.ForeignKey("activity.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("rpe", sa.Integer),
        sa.Column("feel", sa.Integer),
        sa.Column("comment", sa.Text),
        sa.Column("feedback_saved_at", sa.DateTime),
        sa.Column("sport_key", sa.String, sa.ForeignKey("sport.key")),
    )
