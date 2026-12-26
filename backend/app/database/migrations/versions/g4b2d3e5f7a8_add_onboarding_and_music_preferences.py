"""add onboarding and music preference columns to user_profiles

Revision ID: g4b2d3e5f7a8
Revises: f3a1c2d4e5f6
Create Date: 2026-12-26 21:55:00.000000
"""

import sqlalchemy as sa
from alembic import op

revision = "g4b2d3e5f7a8"
down_revision = "f3a1c2d4e5f6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    cols = {c["name"] for c in sa.inspect(bind).get_columns("user_profiles")}
    with op.batch_alter_table("user_profiles") as batch_op:
        if "profile_type" not in cols:
            batch_op.add_column(
                sa.Column("profile_type", sa.String(length=32), nullable=False, server_default="user")
            )
        if "onboarding_completed" not in cols:
            batch_op.add_column(
                sa.Column("onboarding_completed", sa.Boolean(), nullable=False, server_default=sa.false())
            )
        if "onboarding_version" not in cols:
            batch_op.add_column(
                sa.Column("onboarding_version", sa.Integer(), nullable=False, server_default="1")
            )
        if "onboarding_current_step" not in cols:
            batch_op.add_column(
                sa.Column("onboarding_current_step", sa.Integer(), nullable=False, server_default="1")
            )
        if "onboarding_completed_at" not in cols:
            batch_op.add_column(
                sa.Column("onboarding_completed_at", sa.DateTime(timezone=True), nullable=True)
            )
        if "preferred_languages_json" not in cols:
            batch_op.add_column(
                sa.Column("preferred_languages_json", sa.Text(), nullable=False, server_default="[]")
            )
        if "favorite_artist_ids_json" not in cols:
            batch_op.add_column(
                sa.Column("favorite_artist_ids_json", sa.Text(), nullable=False, server_default="[]")
            )
        if "preferred_genres_json" not in cols:
            batch_op.add_column(
                sa.Column("preferred_genres_json", sa.Text(), nullable=False, server_default="[]")
            )
        if "strict_language_filtering" not in cols:
            batch_op.add_column(
                sa.Column("strict_language_filtering", sa.Boolean(), nullable=False, server_default=sa.true())
            )
        if "preferences_updated_at" not in cols:
            batch_op.add_column(
                sa.Column("preferences_updated_at", sa.DateTime(timezone=True), nullable=True)
            )


def downgrade() -> None:
    with op.batch_alter_table("user_profiles") as batch_op:
        for col in (
            "preferences_updated_at",
            "strict_language_filtering",
            "preferred_genres_json",
            "favorite_artist_ids_json",
            "preferred_languages_json",
            "onboarding_completed_at",
            "onboarding_current_step",
            "onboarding_version",
            "onboarding_completed",
            "profile_type",
        ):
            batch_op.drop_column(col)
