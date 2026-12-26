"""Goals and athlete notes, both user data (mcp-server design D8)."""

import sqlalchemy as sa
from alembic import op

revision = "0019"
down_revision = "0018"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "athlete_notes",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("text", sa.String, nullable=False, server_default=""),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    op.create_table(
        "goal",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("type", sa.String, nullable=False),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("family", sa.String),
        sa.Column("start_value", sa.Float),
        sa.Column("target_value", sa.Float),
        sa.Column("deadline", sa.Date),
        sa.Column("event_id", sa.Integer, sa.ForeignKey("season_event.id", ondelete="SET NULL")),
        sa.Column("status", sa.String, nullable=False, server_default="active"),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )


def downgrade() -> None:
    op.drop_table("goal")
    op.drop_table("athlete_notes")
