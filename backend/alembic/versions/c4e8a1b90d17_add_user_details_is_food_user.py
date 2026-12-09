"""add is_food_user to user_details

Revision ID: c4e8a1b90d17
Revises: 8509ef619368
Create Date: 2026-12-09 16:55:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c4e8a1b90d17"
down_revision: Union[str, None] = "8509ef619368"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "user_details",
        sa.Column(
            "is_food_user",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )


def downgrade() -> None:
    op.drop_column("user_details", "is_food_user")
