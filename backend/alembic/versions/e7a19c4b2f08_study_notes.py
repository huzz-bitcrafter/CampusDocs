"""Add study_notes table for persistent notes and summaries (C-06).

Revision ID: e7a19c4b2f08
Revises: d54c46f06d21
"""

from alembic import op
import sqlalchemy as sa


revision = "e7a19c4b2f08"
down_revision = "d54c46f06d21"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "study_notes",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("workspace_id", sa.Uuid(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
        sa.Column("note_kind", sa.String(24), nullable=False, server_default="note"),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("blocks_json", sa.JSON(), nullable=False, server_default="[]"),
        sa.Column("markdown_mirror", sa.Text(), nullable=False, server_default=""),
        sa.Column("citations_json", sa.JSON(), nullable=False, server_default="[]"),
        sa.Column("generation_config_json", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("version_group_id", sa.Uuid(), nullable=True),
        sa.Column("version_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("status", sa.String(24), nullable=False, server_default="ready"),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("indexed_document_id", sa.Uuid(), sa.ForeignKey("documents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "note_kind IN ('note', 'summary', 'study_guide', 'briefing_doc', 'faq')",
            name="ck_study_note_kind",
        ),
        sa.CheckConstraint(
            "status IN ('generating', 'ready', 'failed')",
            name="ck_study_note_status",
        ),
    )
    op.create_index("ix_study_notes_workspace_id", "study_notes", ["workspace_id"])
    op.create_index("ix_study_notes_version_group_id", "study_notes", ["version_group_id"])
    if op.get_bind().dialect.name == "postgresql":
        op.execute("REVOKE ALL ON TABLE study_notes FROM PUBLIC")
        op.execute("""
            DO $$
            BEGIN
                IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
                    REVOKE ALL ON TABLE study_notes FROM anon;
                END IF;
                IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
                    REVOKE ALL ON TABLE study_notes FROM authenticated;
                END IF;
            END
            $$
        """)


def downgrade() -> None:
    op.drop_table("study_notes")
