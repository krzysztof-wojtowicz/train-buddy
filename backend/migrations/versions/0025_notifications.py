"""Morning notification: settings and devices (check-in-history-and-morning-push design D9)."""

import sqlalchemy as sa
from alembic import op

revision = "0025"
down_revision = "0024"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "push_settings",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("time", sa.String, nullable=False),
        sa.Column("vapid_key", sa.String, nullable=False),
        sa.Column("last_sent", sa.Date),
    )
    op.create_table(
        "push_device",
        sa.Column("endpoint", sa.String, primary_key=True),
        sa.Column("p256dh", sa.String, nullable=False),
        sa.Column("auth", sa.String, nullable=False),
        sa.Column("last_sent", sa.Date),
    )


def downgrade() -> None:
    op.drop_table("push_device")
    op.drop_table("push_settings")
