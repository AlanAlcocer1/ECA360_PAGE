"""Contratos con firma electrónica.

Revision ID: 005_contracts
Revises: 004_comment_rating
Create Date: 2026-12-09
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "005_contracts"
down_revision: Union[str, None] = "004_comment_rating"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    insp = sa.inspect(op.get_bind())
    tables = set(insp.get_table_names())

    if "contracts" not in tables:
        op.create_table(
            "contracts",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("token", sa.String(64), nullable=False),
            sa.Column("status", sa.String(20), nullable=True),
            sa.Column("signer_name", sa.String(160), nullable=False),
            sa.Column("signer_email", sa.String(255), nullable=False),
            sa.Column("message", sa.Text(), nullable=True),
            sa.Column("original_filename", sa.String(255), nullable=False),
            sa.Column("original_path", sa.String(500), nullable=False),
            sa.Column("original_sha256", sa.String(64), nullable=False),
            sa.Column("page_count", sa.Integer(), nullable=True),
            sa.Column("fields", sa.JSON(), nullable=True),
            sa.Column("signed_path", sa.String(500), nullable=True),
            sa.Column("signed_sha256", sa.String(64), nullable=True),
            sa.Column("signer_typed_name", sa.String(160), nullable=True),
            sa.Column("signer_ip", sa.String(64), nullable=True),
            sa.Column("signer_user_agent", sa.String(500), nullable=True),
            sa.Column("audit", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("sent_at", sa.DateTime(), nullable=True),
            sa.Column("viewed_at", sa.DateTime(), nullable=True),
            sa.Column("signed_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
        )
        op.create_index("ix_contracts_id", "contracts", ["id"])
        op.create_index("ix_contracts_token", "contracts", ["token"], unique=True)
        op.create_index("ix_contracts_status", "contracts", ["status"])

    if "contract_settings" not in tables:
        op.create_table(
            "contract_settings",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("owner_name", sa.String(160), nullable=True),
            sa.Column("notify_email", sa.String(255), nullable=True),
            sa.Column("owner_signature", sa.Text(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
        )


def downgrade() -> None:
    op.drop_table("contract_settings")
    op.drop_index("ix_contracts_status", table_name="contracts")
    op.drop_index("ix_contracts_token", table_name="contracts")
    op.drop_index("ix_contracts_id", table_name="contracts")
    op.drop_table("contracts")
