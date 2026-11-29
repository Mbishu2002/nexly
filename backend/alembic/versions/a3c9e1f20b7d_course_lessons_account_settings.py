"""course lessons, course descriptions, notification preferences, onboarding choices

Revision ID: a3c9e1f20b7d
Revises: 568be281ed8c
Create Date: 2026-11-29 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

import app.models
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'a3c9e1f20b7d'
down_revision: Union[str, Sequence[str], None] = '568be281ed8c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_JSON = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), 'postgresql')


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table('course_lessons',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('course_id', sa.String(length=80), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('title_fr', sa.Text(), nullable=False),
    sa.Column('title_en', sa.Text(), nullable=False),
    sa.Column('minutes', sa.Integer(), nullable=False),
    sa.Column('media_asset_id', sa.String(length=36), nullable=True),
    sa.Column('created_at', app.models.UtcDateTime(timezone=True), nullable=False),
    sa.Column('updated_at', app.models.UtcDateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['course_id'], ['courses.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['media_asset_id'], ['media_assets.id'], ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('course_id', 'position'),
    )
    op.create_index(op.f('ix_course_lessons_course_id'), 'course_lessons', ['course_id'], unique=False)

    # NOT NULL on populated tables: backfill through a server default, then
    # drop it so new rows take the model's Python-side default.
    op.add_column('courses', sa.Column('description_fr', sa.Text(), nullable=False, server_default=''))
    op.add_column('courses', sa.Column('description_en', sa.Text(), nullable=False, server_default=''))
    op.alter_column('courses', 'description_fr', server_default=None)
    op.alter_column('courses', 'description_en', server_default=None)

    op.add_column('users', sa.Column('notification_prefs', _JSON, nullable=False, server_default='{}'))
    op.alter_column('users', 'notification_prefs', server_default=None)
    op.add_column('users', sa.Column('learning_languages', _JSON, nullable=False, server_default='[]'))
    op.add_column('users', sa.Column('goals', _JSON, nullable=False, server_default='[]'))
    op.alter_column('users', 'learning_languages', server_default=None)
    op.alter_column('users', 'goals', server_default=None)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('users', 'goals')
    op.drop_column('users', 'learning_languages')
    op.drop_column('users', 'notification_prefs')
    op.drop_column('courses', 'description_en')
    op.drop_column('courses', 'description_fr')
    op.drop_index(op.f('ix_course_lessons_course_id'), table_name='course_lessons')
    op.drop_table('course_lessons')
