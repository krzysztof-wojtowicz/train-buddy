"""Livelox link of an activity (first-days-fixes design D5)."""

import sqlalchemy as sa
from alembic import op

revision = "0030"
down_revision = "0029"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("activity_annotation", sa.Column("livelox_url", sa.String))


def downgrade() -> None:
    op.drop_column("activity_annotation", "livelox_url")
