"""media asset name: the uploader's filename, for display only

Revision ID: e6a1b9c3f4d2
Revises: d1f5c3a7e9b2
Create Date: 2026-11-30 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e6a1b9c3f4d2'
down_revision: Union[str, Sequence[str], None] = 'd1f5c3a7e9b2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'media_assets',
        sa.Column('name', sa.String(length=255), nullable=False, server_default=''),
    )


def downgrade() -> None:
    op.drop_column('media_assets', 'name')
