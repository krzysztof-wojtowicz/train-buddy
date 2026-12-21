"""MTB ride, Gravel ride, Yoga sports, "Road ride" name, guarded default mappings (D14)."""

import sqlalchemy as sa
from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None

# key, name, family, has_gps, indoor
SPORTS = [
    ("mtb_ride", "MTB ride", "ride", True, False),
    ("gravel_ride", "Gravel ride", "ride", True, False),
    ("yoga", "Yoga", "gym", False, True),
]
# external_type, old default, new sport
MAPPINGS = [
    ("MountainBikeRide", "ride", "mtb_ride"),
    ("GravelRide", "ride", "gravel_ride"),
    ("Yoga", "mobility", "yoga"),
]


def upgrade() -> None:
    c = op.get_bind()
    c.execute(
        sa.text(
            "INSERT INTO sport (key, name, family, has_gps, indoor) VALUES (:k, :n, :f, :g, :i)"
        ),
        [dict(k=k, n=n, f=f, g=g, i=i) for k, n, f, g, i in SPORTS],
    )
    c.execute(sa.text("UPDATE sport SET name = 'Road ride' WHERE key = 'ride'"))
    c.execute(
        sa.text(
            "UPDATE sport_mapping SET sport_key = :new WHERE source = 'intervals.icu' "
            "AND external_type = :t AND sport_key = :old"
        ),
        [dict(t=t, old=o, new=n) for t, o, n in MAPPINGS],
    )


def downgrade() -> None:
    c = op.get_bind()
    c.execute(
        sa.text(
            "UPDATE sport_mapping SET sport_key = :old WHERE source = 'intervals.icu' "
            "AND external_type = :t AND sport_key = :new"
        ),
        [dict(t=t, old=o, new=n) for t, o, n in MAPPINGS],
    )
    c.execute(sa.text("UPDATE sport SET name = 'Ride' WHERE key = 'ride'"))
    # fails on the foreign key when a planned workout or override still uses them
    c.execute(sa.text("DELETE FROM sport WHERE key IN ('mtb_ride', 'gravel_ride', 'yoga')"))
