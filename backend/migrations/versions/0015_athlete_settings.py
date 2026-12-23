"""Athlete sport settings from intervals.icu, one row (structured-workouts design D3)."""

import sqlalchemy as sa
from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "athlete_settings",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("raw_json", sa.String, nullable=False),
        sa.Column("fetched_at", sa.DateTime, nullable=False),
    )


def downgrade() -> None:
    op.drop_table("athlete_settings")
