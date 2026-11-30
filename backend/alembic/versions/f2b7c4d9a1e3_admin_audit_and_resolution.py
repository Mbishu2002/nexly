"""admin: audit trail, and who resolved each report and flag

Revision ID: f2b7c4d9a1e3
Revises: e6a1b9c3f4d2
Create Date: 2026-11-30 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f2b7c4d9a1e3'
down_revision: Union[str, Sequence[str], None] = 'e6a1b9c3f4d2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'admin_actions',
        sa.Column('id', sa.String(length=36), primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('actor_id', sa.String(length=36), sa.ForeignKey('users.id', ondelete='SET NULL')),
        sa.Column('actor_name', sa.String(length=160), nullable=False),
        sa.Column('action', sa.String(length=48), nullable=False),
        sa.Column('target_type', sa.String(length=24), nullable=False),
        sa.Column('target_id', sa.String(length=80), nullable=False),
        sa.Column('note', sa.Text(), nullable=False, server_default=''),
    )
    op.create_index('ix_admin_actions_created_at', 'admin_actions', ['created_at'])
    op.create_index('ix_admin_actions_action', 'admin_actions', ['action'])
    op.create_index('ix_admin_actions_target_id', 'admin_actions', ['target_id'])

    op.add_column('reports', sa.Column('resolved_by_id', sa.String(length=36), sa.ForeignKey('users.id', ondelete='SET NULL')))
    op.add_column('reports', sa.Column('resolution_note', sa.Text(), nullable=False, server_default=''))
    op.add_column('moderation_flags', sa.Column('resolved_at', sa.DateTime(timezone=True)))
    op.add_column('moderation_flags', sa.Column('resolved_by_id', sa.String(length=36), sa.ForeignKey('users.id', ondelete='SET NULL')))
    op.add_column('moderation_flags', sa.Column('resolution_note', sa.Text(), nullable=False, server_default=''))


def downgrade() -> None:
    op.drop_column('moderation_flags', 'resolution_note')
    op.drop_column('moderation_flags', 'resolved_by_id')
    op.drop_column('moderation_flags', 'resolved_at')
    op.drop_column('reports', 'resolution_note')
    op.drop_column('reports', 'resolved_by_id')
    op.drop_index('ix_admin_actions_target_id', table_name='admin_actions')
    op.drop_index('ix_admin_actions_action', table_name='admin_actions')
    op.drop_index('ix_admin_actions_created_at', table_name='admin_actions')
    op.drop_table('admin_actions')
