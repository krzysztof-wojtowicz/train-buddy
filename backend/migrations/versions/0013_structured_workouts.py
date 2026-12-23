"""Structured workouts: note and steps replace description, workout templates (design D2)."""

import sqlalchemy as sa
from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("planned_workout") as b:
        b.add_column(sa.Column("note", sa.Text(), nullable=False, server_default=""))
        b.add_column(sa.Column("steps", sa.Text(), nullable=False, server_default="[]"))
    op.execute("UPDATE planned_workout SET note = description")
    with op.batch_alter_table("planned_workout") as b:
        b.drop_column("description")
    op.create_table(
        "workout_template",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("sport_key", sa.Text(), sa.ForeignKey("sport.key"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("steps", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("manual_duration_s", sa.Integer(), nullable=True),
        sa.Column("manual_load", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("workout_template")
    with op.batch_alter_table("planned_workout") as b:
        b.add_column(sa.Column("description", sa.Text(), nullable=False, server_default=""))
    op.execute("UPDATE planned_workout SET description = note")
    with op.batch_alter_table("planned_workout") as b:
        b.drop_column("note")
        b.drop_column("steps")
