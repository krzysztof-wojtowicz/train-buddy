"""Daily Garmin metrics and the state of their reads (daily-experience design D5)."""

import sqlalchemy as sa
from alembic import op

revision = "0021"
down_revision = "0020"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "garmin_day",
        sa.Column("date", sa.Date, primary_key=True),
        sa.Column("vo2max_run", sa.Float),
        sa.Column("vo2max_ride", sa.Float),
        sa.Column("hrv_low", sa.Float),
        sa.Column("hrv_high", sa.Float),
        sa.Column("raw_json", sa.String, nullable=False),
        sa.Column("fetched_at", sa.DateTime, nullable=False),
    )
    op.create_table(
        "garmin_state",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("last_success_at", sa.DateTime),
        sa.Column("last_error", sa.String),
        sa.Column("last_error_at", sa.DateTime),
        sa.Column("auth_failed", sa.Boolean, nullable=False),
    )


def downgrade() -> None:
    op.drop_table("garmin_state")
    op.drop_table("garmin_day")
