"""fapshi payouts: encrypted account numbers, payout tracking

Revision ID: d1f5c3a7e9b2
Revises: c4e8a2b6d1f0
Create Date: 2026-11-29 20:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

import app.models

revision: str = 'd1f5c3a7e9b2'
down_revision: Union[str, Sequence[str], None] = 'c4e8a2b6d1f0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('payout_accounts', sa.Column('number_encrypted', sa.Text(), nullable=True))

    op.add_column('payouts', sa.Column('account_id', sa.String(length=36), nullable=True))
    op.add_column('payouts', sa.Column('sent_at', app.models.UtcDateTime(timezone=True), nullable=True))
    op.add_column('payouts', sa.Column('error', sa.Text(), nullable=False, server_default=''))
    op.create_foreign_key(
        'fk_payouts_account_id', 'payouts', 'payout_accounts', ['account_id'], ['id'],
        ondelete='SET NULL',
    )
    op.create_index(op.f('ix_payouts_provider_ref'), 'payouts', ['provider_ref'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_payouts_provider_ref'), table_name='payouts')
    op.drop_constraint('fk_payouts_account_id', 'payouts', type_='foreignkey')
    op.drop_column('payouts', 'error')
    op.drop_column('payouts', 'sent_at')
    op.drop_column('payouts', 'account_id')
    op.drop_column('payout_accounts', 'number_encrypted')
