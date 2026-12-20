"""Add planned_workout and plan_week_push (weekly-planner design D1)."""

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "planned_workout",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("date", sa.Date, nullable=False, index=True),
        sa.Column("sport_key", sa.String, sa.ForeignKey("sport.key"), nullable=False),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("description", sa.String, nullable=False, server_default=""),
        sa.Column("manual_duration_s", sa.Integer),
        sa.Column("manual_load", sa.Integer),
        sa.Column("revision", sa.Integer, nullable=False, server_default="1"),
        sa.Column("event_id", sa.String),
        sa.Column("pushed_revision", sa.Integer),
        sa.Column("pushed_date", sa.Date),
        sa.Column("deleted", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    op.create_table(
        "plan_week_push",
        sa.Column("week_start", sa.Date, primary_key=True),
        sa.Column("pushed_at", sa.DateTime, nullable=False),
    )
