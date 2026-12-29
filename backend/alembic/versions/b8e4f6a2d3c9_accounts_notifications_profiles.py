"""accounts, notifications, teacher profiles, group descriptions

Revision ID: b8e4f6a2d3c9
Revises: a7d3e5f1c2b8
Create Date: 2026-12-26 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = 'b8e4f6a2d3c9'
down_revision: Union[str, Sequence[str], None] = 'a7d3e5f1c2b8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_JSON = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), 'postgresql')
_AT = sa.DateTime(timezone=True)


def _text(name: str) -> sa.Column:
    return sa.Column(name, sa.Text(), nullable=False, server_default='')


def upgrade() -> None:
    op.add_column('users', sa.Column('password_changed_at', _AT))
    op.add_column('users', sa.Column('avatar_url', sa.Text()))
    op.add_column('teachers', _text('bio_fr'))
    op.add_column('teachers', _text('bio_en'))
    op.add_column(
        'teachers',
        sa.Column('is_hidden', sa.Boolean(), nullable=False, server_default=sa.text('false')),
    )
    op.add_column('lessons', _text('description_fr'))
    op.add_column('lessons', _text('description_en'))
    op.add_column(
        'courses', sa.Column('language_slug', sa.String(32), nullable=False, server_default='')
    )
    op.add_column(
        'teacher_applications',
        sa.Column('profile', _JSON, nullable=False, server_default=sa.text("'{}'")),
    )
    op.add_column('teacher_applications', sa.Column('charter_accepted_at', _AT))
    with op.batch_alter_table('reports') as batch:
        batch.add_column(sa.Column('thread_id', sa.String(36)))
        batch.create_foreign_key(
            'reports_thread_id_fkey', 'threads', ['thread_id'], ['id'], ondelete='SET NULL'
        )

    op.create_table(
        'notifications',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column(
            'user_id', sa.String(36), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False
        ),
        sa.Column('kind', sa.String(48), nullable=False),
        sa.Column('data', _JSON, nullable=False),
        sa.Column('created_at', _AT, nullable=False),
        sa.Column('read_at', _AT),
        sa.Column('delivered_at', _AT),
    )
    for column in ('user_id', 'created_at', 'delivered_at'):
        op.create_index(f'ix_notifications_{column}', 'notifications', [column])

    # The first schema left this constraint unnamed; the convention gives it
    # the name Postgres chose, so SQLite can find it too.
    with op.batch_alter_table(
        'session_reviews', naming_convention={'uq': '%(table_name)s_%(column_0_name)s_key'}
    ) as batch:
        batch.drop_constraint('session_reviews_lesson_id_key', type_='unique')
        batch.create_unique_constraint(
            'uq_session_reviews_lesson_author', ['lesson_id', 'author_id']
        )


def downgrade() -> None:
    with op.batch_alter_table('session_reviews') as batch:
        batch.drop_constraint('uq_session_reviews_lesson_author', type_='unique')
        batch.create_unique_constraint('session_reviews_lesson_id_key', ['lesson_id'])
    op.drop_table('notifications')
    with op.batch_alter_table('reports') as batch:
        batch.drop_constraint('reports_thread_id_fkey', type_='foreignkey')
        batch.drop_column('thread_id')
    for table, columns in {
        'teacher_applications': ('charter_accepted_at', 'profile'),
        'courses': ('language_slug',),
        'lessons': ('description_en', 'description_fr'),
        'teachers': ('is_hidden', 'bio_en', 'bio_fr'),
        'users': ('avatar_url', 'password_changed_at'),
    }.items():
        for column in columns:
            op.drop_column(table, column)
