"""Retain historical attribution when deleting personnel accounts."""

import sqlalchemy as sa

from alembic import op

revision = "63bc2d019ea0"
down_revision = "d33478abd5f2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("deleted_at", sa.DateTime(timezone=True)))
    op.alter_column("users", "email", nullable=True)
    op.alter_column("users", "password_hash", nullable=True)
    op.create_check_constraint(
        "user_account_state",
        "users",
        "(deleted_at IS NULL AND email IS NOT NULL AND password_hash IS NOT NULL) OR "
        "(deleted_at IS NOT NULL AND NOT is_active AND email IS NULL AND password_hash IS NULL)",
    )


def downgrade() -> None:
    op.drop_constraint("user_account_state", "users", type_="check")
    # Keep archived identities disabled. Removed credentials cannot be restored.
    op.execute(
        "UPDATE users SET email = 'deleted:' || id, password_hash = '!' "
        "WHERE deleted_at IS NOT NULL"
    )
    op.alter_column("users", "email", nullable=False)
    op.alter_column("users", "password_hash", nullable=False)
    op.drop_column("users", "deleted_at")
