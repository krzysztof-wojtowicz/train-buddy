"""Training data: activity, activity_stream, wellness_daily and sync_state."""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

CHANNELS = (
    "time",
    "lat",
    "lng",
    "altitude",
    "distance",
    "heartrate",
    "watts",
    "cadence",
    "velocity",
)


def upgrade() -> None:
    op.create_table(
        "activity",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("source", sa.String, nullable=False),
        sa.Column("external_type", sa.String, nullable=False),
        sa.Column("start_time", sa.DateTime, nullable=False),
        sa.Column("utc_offset_s", sa.Integer, nullable=False),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("distance_m", sa.Float),
        sa.Column("moving_time_s", sa.Integer),
        sa.Column("elapsed_time_s", sa.Integer),
        sa.Column("elevation_gain_m", sa.Float),
        sa.Column("avg_hr", sa.Float),
        sa.Column("max_hr", sa.Float),
        sa.Column("avg_power_w", sa.Float),
        sa.Column("raw_json", sa.Text, nullable=False),
        sa.Column("detail_status", sa.String, nullable=False, server_default="pending"),
        sa.Column("detail_attempts", sa.Integer, nullable=False, server_default="0"),
        sa.Column("fetched_at", sa.DateTime, nullable=False),
        sa.ForeignKeyConstraint(
            ["source", "external_type"], ["sport_mapping.source", "sport_mapping.external_type"]
        ),
    )
    op.create_index("ix_activity_start_time", "activity", ["start_time"])
    op.create_index("ix_activity_detail", "activity", ["detail_status", "start_time"])
    op.create_table(
        "activity_stream",
        sa.Column(
            "activity_id",
            sa.String,
            sa.ForeignKey("activity.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("sample_count", sa.Integer, nullable=False),
        *[sa.Column(c, sa.LargeBinary) for c in CHANNELS],
    )
    op.create_table(
        "wellness_daily",
        sa.Column("date", sa.Date, primary_key=True),
        sa.Column("resting_hr", sa.Float),
        sa.Column("hrv", sa.Float),
        sa.Column("sleep_s", sa.Integer),
        sa.Column("sleep_score", sa.Float),
        sa.Column("weight_kg", sa.Float),
        sa.Column("ctl", sa.Float),
        sa.Column("atl", sa.Float),
        sa.Column("raw_json", sa.Text, nullable=False),
        sa.Column("fetched_at", sa.DateTime, nullable=False),
    )
    op.create_table(
        "sync_state",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("initial_completed_at", sa.DateTime),
        sa.Column("history_listed_before", sa.Date),
        sa.Column("history_complete", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("last_success_at", sa.DateTime),
        sa.Column("last_error", sa.String),
        sa.Column("last_error_at", sa.DateTime),
        sa.Column("auth_failed", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.CheckConstraint("id = 1"),
    )
