"""Values from a Garmin export; steps and floors as columns; no placeholders
(garmin-export-history design D1, D2, D5)."""

import sqlalchemy as sa
from alembic import op

revision = "0027"
down_revision = "0026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "garmin_export_day",
        sa.Column("date", sa.Date, primary_key=True),
        sa.Column("resting_hr", sa.Float),
        sa.Column("hrv", sa.Float),
        sa.Column("sleep_score", sa.Float),
        sa.Column("steps", sa.Integer),
        sa.Column("floors", sa.Integer),
    )
    op.add_column("wellness_daily", sa.Column("steps", sa.Integer))
    op.add_column("wellness_daily", sa.Column("floors", sa.Integer))
    op.execute(
        "UPDATE wellness_daily SET steps = json_extract(raw_json, '$.steps'),"
        " floors = json_extract(raw_json, '$.floorsClimbed'),"
        " resting_hr = CASE WHEN json_extract(raw_json, '$.tempRestingHR') THEN NULL"
        " ELSE resting_hr END,"
        " weight_kg = CASE WHEN json_extract(raw_json, '$.tempWeight') THEN NULL"
        " ELSE weight_kg END"
    )


def downgrade() -> None:
    op.execute(
        "UPDATE wellness_daily SET resting_hr = json_extract(raw_json, '$.restingHR'),"
        " weight_kg = json_extract(raw_json, '$.weight'),"
        " hrv = json_extract(raw_json, '$.hrv'),"
        " sleep_score = json_extract(raw_json, '$.sleepScore')"
    )
    op.drop_column("wellness_daily", "floors")
    op.drop_column("wellness_daily", "steps")
    op.drop_table("garmin_export_day")
