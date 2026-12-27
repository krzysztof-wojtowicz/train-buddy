"""Athlete profile, user data (responsive-polish design D7)."""

import sqlalchemy as sa
from alembic import op

revision = "0024"
down_revision = "0023"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "athlete_profile",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("birth_date", sa.Date),
        sa.Column("sex", sa.String),
    )


def downgrade() -> None:
    op.drop_table("athlete_profile")
