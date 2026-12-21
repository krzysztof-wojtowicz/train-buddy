"""Add sync_state.wellness_refreshed_at (dashboard-polish design D7)."""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("sync_state", sa.Column("wellness_refreshed_at", sa.DateTime))
