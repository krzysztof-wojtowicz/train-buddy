"""Heart-rate and pace intensity of segments; the planned workout chosen for an activity
(better-segments-and-matching design D3, D8)."""

import sqlalchemy as sa
from alembic import op

revision = "0028"
down_revision = "0027"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("activity_segment", sa.Column("hr_intensity", sa.Float))
    op.add_column("activity_segment", sa.Column("pace_intensity", sa.Float))
    op.add_column("activity_annotation", sa.Column("workout_link", sa.Integer))


def downgrade() -> None:
    op.drop_column("activity_annotation", "workout_link")
    op.drop_column("activity_segment", "pace_intensity")
    op.drop_column("activity_segment", "hr_intensity")
