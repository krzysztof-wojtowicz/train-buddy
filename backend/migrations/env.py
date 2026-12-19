# shortcut: no alembic.ini or target_metadata yet, so the CLI and autogenerate are unavailable.
from alembic import context

engine = context.config.attributes["engine"]

with engine.connect() as connection:
    context.configure(connection=connection, transaction_per_migration=True)
    with context.begin_transaction():
        context.run_migrations()
