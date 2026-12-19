"""Sport catalog: sport and sport_mapping tables with built-in seed data."""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

# key, name, family, has_gps, indoor
SPORTS = [
    ("run", "Run", "run", True, False),
    ("trail_run", "Trail run", "run", True, False),
    ("ride", "Ride", "ride", True, False),
    ("indoor_ride", "Indoor ride", "ride", False, True),
    ("swim", "Swim", "swim", False, False),
    ("padel", "Padel", "racket", False, False),
    ("disc_golf", "Disc golf", "target", True, False),
    ("strength", "Strength", "gym", False, True),
    ("mobility", "Mobility", "gym", False, True),
    ("orienteering", "Orienteering", "run", True, False),
    ("other", "Other", "other", False, False),
]
# source, external_type, sport_key (design D6)
MAPPINGS = [
    ("intervals.icu", t, k)
    for t, k in [
        ("Run", "run"),
        ("TrailRun", "trail_run"),
        ("Ride", "ride"),
        ("MountainBikeRide", "ride"),
        ("GravelRide", "ride"),
        ("VirtualRide", "indoor_ride"),
        ("Swim", "swim"),
        ("OpenWaterSwim", "swim"),
        ("WeightTraining", "strength"),
        ("Yoga", "mobility"),
        ("Workout", "mobility"),
    ]
]


def upgrade() -> None:
    sport = op.create_table(
        "sport",
        sa.Column("key", sa.String, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("family", sa.String, nullable=False),
        sa.Column("has_gps", sa.Boolean, nullable=False),
        sa.Column("indoor", sa.Boolean, nullable=False),
    )
    mapping = op.create_table(
        "sport_mapping",
        sa.Column("source", sa.String, primary_key=True),
        sa.Column("external_type", sa.String, primary_key=True),
        sa.Column("sport_key", sa.String, sa.ForeignKey("sport.key"), nullable=False),
        sa.Column("auto", sa.Boolean, nullable=False, server_default=sa.false()),
    )
    cols = ("key", "name", "family", "has_gps", "indoor")
    op.bulk_insert(sport, [dict(zip(cols, r, strict=True)) for r in SPORTS])
    cols = ("source", "external_type", "sport_key")
    op.bulk_insert(mapping, [dict(zip(cols, r, strict=True), auto=False) for r in MAPPINGS])
