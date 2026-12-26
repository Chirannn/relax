"""add google_sub and auth_provider to users

Revision ID: f3a1c2d4e5f6
Revises: 7cd426745faf
Create Date: 2026-12-26 20:31:00.000000
"""

import sqlalchemy as sa
from alembic import op

revision = "f3a1c2d4e5f6"
down_revision = "7cd426745faf"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    cols = {c["name"] for c in sa.inspect(bind).get_columns("users")}
    indexes = {idx["name"] for idx in sa.inspect(bind).get_indexes("users")}
    with op.batch_alter_table("users") as batch_op:
        if "google_sub" not in cols:
            batch_op.add_column(sa.Column("google_sub", sa.String(length=128), nullable=True))
        if "auth_provider" not in cols:
            batch_op.add_column(
                sa.Column("auth_provider", sa.String(length=32), nullable=False, server_default="local")
            )
        if "ix_users_google_sub" not in indexes:
            batch_op.create_index("ix_users_google_sub", ["google_sub"], unique=True)


def downgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_index("ix_users_google_sub")
        batch_op.drop_column("auth_provider")
        batch_op.drop_column("google_sub")
