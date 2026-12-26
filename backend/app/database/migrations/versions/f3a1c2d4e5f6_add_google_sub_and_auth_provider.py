"""add google_sub and auth_provider to users

Revision ID: f3a1c2d4e5f6
Revises: 7cd426745faf
Create Date: 2026-12-26 20:31:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "f3a1c2d4e5f6"
down_revision = "7cd426745faf"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(sa.Column("google_sub", sa.String(length=128), nullable=True))
        batch_op.add_column(
            sa.Column("auth_provider", sa.String(length=32), nullable=False, server_default="local")
        )
        batch_op.create_index("ix_users_google_sub", ["google_sub"], unique=True)


def downgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_index("ix_users_google_sub")
        batch_op.drop_column("auth_provider")
        batch_op.drop_column("google_sub")
