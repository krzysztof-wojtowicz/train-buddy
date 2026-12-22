"""Name override on the annotation (design D16)."""

import sqlalchemy as sa
from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("activity_annotation", sa.Column("name", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("activity_annotation", "name")
