"""soft-delete users; email and phone unique among live accounts only

Revision ID: c4e8a2b6d1f0
Revises: b7d2f4a91c3e
Create Date: 2026-11-29 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

import app.models

revision: str = 'c4e8a2b6d1f0'
down_revision: Union[str, Sequence[str], None] = 'b7d2f4a91c3e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_ACTIVE = sa.text("deleted_at IS NULL")


def upgrade() -> None:
    op.add_column('users', sa.Column('deleted_at', app.models.UtcDateTime(timezone=True), nullable=True))
    op.create_index(op.f('ix_users_deleted_at'), 'users', ['deleted_at'], unique=False)

    # The old indexes were unique over every row; replace them with plain
    # lookup indexes plus partial unique ones that ignore deleted accounts.
    op.drop_index('ix_users_email', table_name='users')
    op.drop_index('ix_users_phone', table_name='users')
    op.create_index('ix_users_email', 'users', ['email'], unique=False)
    op.create_index('ix_users_phone', 'users', ['phone'], unique=False)
    op.create_index('uq_users_email_active', 'users', ['email'], unique=True,
                    postgresql_where=_ACTIVE, sqlite_where=_ACTIVE)
    op.create_index('uq_users_phone_active', 'users', ['phone'], unique=True,
                    postgresql_where=_ACTIVE, sqlite_where=_ACTIVE)


def downgrade() -> None:
    # Fails if a deleted account and a live one share an address; resolve
    # those rows by hand before downgrading.
    op.drop_index('uq_users_phone_active', table_name='users')
    op.drop_index('uq_users_email_active', table_name='users')
    op.drop_index('ix_users_phone', table_name='users')
    op.drop_index('ix_users_email', table_name='users')
    op.create_index('ix_users_email', 'users', ['email'], unique=True)
    op.create_index('ix_users_phone', 'users', ['phone'], unique=True)
    op.drop_index(op.f('ix_users_deleted_at'), table_name='users')
    op.drop_column('users', 'deleted_at')
