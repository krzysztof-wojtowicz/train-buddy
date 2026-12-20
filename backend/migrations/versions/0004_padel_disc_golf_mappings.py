"""Default mappings for padel and disc golf, confirmed from the first real sync (design D11)."""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

MAPPINGS = [("Padel", "padel"), ("Golf", "disc_golf")]


def upgrade() -> None:
    # Insert, or replace only auto rows (unmapped fallbacks); user overrides are left alone.
    op.get_bind().execute(
        sa.text(
            "INSERT INTO sport_mapping (source, external_type, sport_key, auto) "
            "VALUES ('intervals.icu', :t, :k, 0) "
            "ON CONFLICT (source, external_type) DO UPDATE "
            "SET sport_key = excluded.sport_key, auto = 0 WHERE sport_mapping.auto = 1"
        ),
        [{"t": t, "k": k} for t, k in MAPPINGS],
    )
