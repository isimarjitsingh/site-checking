"""Initial schema (all tables from app.models, incl. unique constraints).

The v1 schema is created wholesale from SQLAlchemy metadata so it can never drift from the
models; later migrations should be hand-written incremental upgrades.

Revision ID: 0001
Revises:
"""

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    from app.db import Base
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    from app.db import Base
    import app.models  # noqa: F401

    Base.metadata.drop_all(bind=op.get_bind())
