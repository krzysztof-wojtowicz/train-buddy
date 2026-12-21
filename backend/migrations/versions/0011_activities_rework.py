"""Activities rework schema: hidden flag, device, streams version, laps, thumbnails (design D1)."""

import sqlalchemy as sa
from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None

STREAM_COLUMNS = (
    "grade",
    "stance_time",
    "stance_balance",
    "vertical_oscillation",
    "vertical_ratio",
    "step_length",
)


def upgrade() -> None:
    op.add_column(
        "activity_annotation",
        sa.Column("hidden", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column("activity", sa.Column("device_name", sa.Text(), nullable=True))
    op.add_column(
        "activity", sa.Column("device_kind", sa.Text(), nullable=False, server_default="other")
    )
    op.add_column(
        "activity", sa.Column("streams_version", sa.Integer(), nullable=False, server_default="0")
    )
    op.add_column("activity", sa.Column("laps_status", sa.Text(), nullable=True))
    for col in STREAM_COLUMNS:
        op.add_column("activity_stream", sa.Column(col, sa.LargeBinary(), nullable=True))
    op.create_table(
        "activity_lap",
        sa.Column(
            "activity_id",
            sa.Text(),
            sa.ForeignKey("activity.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("idx", sa.Integer(), nullable=False),
        sa.Column("start_offset_s", sa.Float(), nullable=False),
        sa.Column("elapsed_s", sa.Float(), nullable=False),
        sa.Column("moving_s", sa.Float(), nullable=True),
        sa.Column("distance_m", sa.Float(), nullable=True),
        sa.Column("avg_speed", sa.Float(), nullable=True),
        sa.Column("avg_hr", sa.Float(), nullable=True),
        sa.Column("max_hr", sa.Float(), nullable=True),
        sa.Column("avg_power", sa.Float(), nullable=True),
        sa.Column("avg_cadence", sa.Float(), nullable=True),
        sa.Column("ascent_m", sa.Float(), nullable=True),
        sa.PrimaryKeyConstraint("activity_id", "idx"),
    )
    op.create_table(
        "activity_track_thumb",
        sa.Column(
            "activity_id",
            sa.Text(),
            sa.ForeignKey("activity.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("points", sa.Text(), nullable=False),
    )
    # Same rules as device_from_payload (design D3), all case-insensitive.
    name = "json_extract(raw_json, '$.device_name')"
    src = "json_extract(raw_json, '$.source')"
    op.execute(f"UPDATE activity SET device_name = NULLIF({name}, '')")
    op.execute(
        "UPDATE activity SET device_kind = CASE "
        f"WHEN lower({src}) = 'zwift' OR lower({name}) LIKE '%zwift%' THEN 'zwift' "
        f"WHEN lower({name}) LIKE '%edge%' THEN 'bike_computer' "
        f"WHEN lower({src}) = 'garmin_connect' OR lower({name}) LIKE '%garmin%' THEN 'watch' "
        "ELSE 'other' END"
    )
