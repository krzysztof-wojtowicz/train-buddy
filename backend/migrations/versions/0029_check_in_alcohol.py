"""Alcohol of the day before in the check-in (first-days-fixes design D2)."""

import sqlalchemy as sa
from alembic import op

revision = "0029"
down_revision = "0028"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("check_in", sa.Column("alcohol", sa.Integer))


def downgrade() -> None:
    op.drop_column("check_in", "alcohol")
