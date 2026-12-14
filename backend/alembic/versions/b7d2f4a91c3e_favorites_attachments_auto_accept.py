"""favourite teachers, message attachments, teacher auto-accept

Revision ID: b7d2f4a91c3e
Revises: a3c9e1f20b7d
Create Date: 2026-11-29 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

import app.models

revision: str = 'b7d2f4a91c3e'
down_revision: Union[str, Sequence[str], None] = 'a3c9e1f20b7d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('favorite_teachers',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('user_id', sa.String(length=36), nullable=False),
    sa.Column('teacher_id', sa.String(length=80), nullable=False),
    sa.Column('created_at', app.models.UtcDateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['teacher_id'], ['teachers.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('user_id', 'teacher_id'),
    )
    op.create_index(op.f('ix_favorite_teachers_user_id'), 'favorite_teachers', ['user_id'], unique=False)

    op.add_column('chat_messages', sa.Column('attachment_asset_id', sa.String(length=36), nullable=True))
    op.add_column('chat_messages', sa.Column('attachment_name', sa.String(length=255), nullable=True))
    op.create_index(op.f('ix_chat_messages_attachment_asset_id'), 'chat_messages', ['attachment_asset_id'], unique=False)
    op.create_foreign_key(
        'fk_chat_messages_attachment_asset_id', 'chat_messages', 'media_assets',
        ['attachment_asset_id'], ['id'], ondelete='SET NULL',
    )

    # Existing teachers keep today's behaviour: bookings confirm instantly.
    op.add_column('teachers', sa.Column('auto_accept', sa.Boolean(), nullable=False, server_default=sa.true()))
    op.alter_column('teachers', 'auto_accept', server_default=None)


def downgrade() -> None:
    op.drop_column('teachers', 'auto_accept')
    op.drop_constraint('fk_chat_messages_attachment_asset_id', 'chat_messages', type_='foreignkey')
    op.drop_index(op.f('ix_chat_messages_attachment_asset_id'), table_name='chat_messages')
    op.drop_column('chat_messages', 'attachment_name')
    op.drop_column('chat_messages', 'attachment_asset_id')
    op.drop_index(op.f('ix_favorite_teachers_user_id'), table_name='favorite_teachers')
    op.drop_table('favorite_teachers')
