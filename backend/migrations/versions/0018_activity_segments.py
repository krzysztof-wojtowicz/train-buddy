"""Activity segments (derived) and their type corrections (user data), activity-segments D1, D6."""

import sqlalchemy as sa
from alembic import op

revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("activity", sa.Column("segments_key", sa.String))
    op.create_table(
        "activity_segment",
        sa.Column(
            "activity_id",
            sa.String,
            sa.ForeignKey("activity.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("source", sa.String, primary_key=True),
        sa.Column("idx", sa.Integer, primary_key=True),
        sa.Column("start_offset_s", sa.Float, nullable=False),
        sa.Column("duration_s", sa.Float, nullable=False),
        sa.Column("distance_m", sa.Float),
        sa.Column("avg_speed", sa.Float),
        sa.Column("avg_hr", sa.Float),
        sa.Column("avg_power", sa.Float),
        sa.Column("intensity", sa.Float),
        sa.Column("type", sa.String, nullable=False),
    )
    op.create_table(
        "segment_correction",
        sa.Column(
            "activity_id",
            sa.String,
            sa.ForeignKey("activity.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("source", sa.String, primary_key=True),
        sa.Column("idx", sa.Integer, primary_key=True),
        sa.Column("type", sa.String, nullable=False),
    )


def downgrade() -> None:
    op.drop_table("segment_correction")
    op.drop_table("activity_segment")
    with op.batch_alter_table("activity") as b:
        b.drop_column("segments_key")
