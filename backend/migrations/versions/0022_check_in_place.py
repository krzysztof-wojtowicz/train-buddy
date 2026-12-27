"""The daily check-in and the weather place (daily-experience design D8, D9)."""

import sqlalchemy as sa
from alembic import op

revision = "0022"
down_revision = "0021"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "check_in",
        sa.Column("date", sa.Date, primary_key=True),
        sa.Column("energy", sa.Integer),
        sa.Column("soreness", sa.Integer),
        sa.Column("stress", sa.Integer),
        sa.Column("mood", sa.Integer),
        sa.Column("unwell", sa.Boolean, nullable=False),
        sa.Column("note", sa.String, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    op.create_table(
        "place",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("lat", sa.Float, nullable=False),
        sa.Column("lon", sa.Float, nullable=False),
    )


def downgrade() -> None:
    op.drop_table("place")
    op.drop_table("check_in")
