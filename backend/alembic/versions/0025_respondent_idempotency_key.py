"""respondents.idempotency_key for duplicate-submit protection

Revision ID: 0025_respondent_idempotency
Revises: 0024_org_cso_profile
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision = "0025_respondent_idempotency"
down_revision = "0024_org_cso_profile"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "respondents",
        sa.Column("idempotency_key", sa.Text(), nullable=True),
    )
    op.create_unique_constraint(
        "uq_respondents_version_idempotency",
        "respondents",
        ["survey_version_id", "idempotency_key"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_respondents_version_idempotency",
        "respondents",
        type_="unique",
    )
    op.drop_column("respondents", "idempotency_key")
