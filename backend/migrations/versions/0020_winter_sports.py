"""Ice skating and Nordic ski in the winter family; automatic `other` mappings move (design D13)."""

import sqlalchemy as sa
from alembic import op

revision = "0020"
down_revision = "0019"
branch_labels = None
depends_on = None

# key, name, family, has_gps, indoor
SPORTS = [
    ("ice_skating", "Ice skating", "winter", True, False),
    ("nordic_ski", "Nordic ski", "winter", True, False),
]
# external_type, new sport
MAPPINGS = [("IceSkate", "ice_skating"), ("NordicSki", "nordic_ski")]


def upgrade() -> None:
    c = op.get_bind()
    c.execute(
        sa.text(
            "INSERT INTO sport (key, name, family, has_gps, indoor) VALUES (:k, :n, :f, :g, :i)"
        ),
        [dict(k=k, n=n, f=f, g=g, i=i) for k, n, f, g, i in SPORTS],
    )
    # Insert the default, or replace only auto `other` rows; user mappings are left alone.
    c.execute(
        sa.text(
            "INSERT INTO sport_mapping (source, external_type, sport_key, auto) "
            "VALUES ('intervals.icu', :t, :k, 0) "
            "ON CONFLICT (source, external_type) DO UPDATE "
            "SET sport_key = excluded.sport_key, auto = 0 "
            "WHERE sport_mapping.auto = 1 AND sport_mapping.sport_key = 'other'"
        ),
        [dict(t=t, k=k) for t, k in MAPPINGS],
    )


def downgrade() -> None:
    c = op.get_bind()
    c.execute(
        sa.text(
            "UPDATE sport_mapping SET sport_key = 'other', auto = 1 "
            "WHERE source = 'intervals.icu' AND external_type = :t AND sport_key = :k"
        ),
        [dict(t=t, k=k) for t, k in MAPPINGS],
    )
    # fails on the foreign key when a planned workout or override still uses them
    c.execute(sa.text("DELETE FROM sport WHERE key IN ('ice_skating', 'nordic_ski')"))
