"""lessons: when each side joined the live room

Revision ID: a7d3e5f1c2b8
Revises: f2b7c4d9a1e3
Create Date: 2026-12-26 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'a7d3e5f1c2b8'
down_revision: Union[str, Sequence[str], None] = 'f2b7c4d9a1e3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('lessons', sa.Column('teacher_joined_at', sa.DateTime(timezone=True)))
    op.add_column('lessons', sa.Column('learner_joined_at', sa.DateTime(timezone=True)))


def downgrade() -> None:
    op.drop_column('lessons', 'learner_joined_at')
    op.drop_column('lessons', 'teacher_joined_at')
