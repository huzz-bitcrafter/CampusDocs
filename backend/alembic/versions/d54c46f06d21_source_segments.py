"""Store timestamped transcripts and chapters.

Revision ID: d54c46f06d21
Revises: 8ab394f27c61
"""

from alembic import op
import sqlalchemy as sa


revision = "d54c46f06d21"
down_revision = "8ab394f27c61"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "source_segments",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("workspace_id", sa.Uuid(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
        sa.Column("document_id", sa.Uuid(), sa.ForeignKey("documents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("segment_kind", sa.String(16), nullable=False),
        sa.Column("start_sec", sa.Float(), nullable=False),
        sa.Column("end_sec", sa.Float(), nullable=False),
        sa.Column("title", sa.String(255)),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("summary", sa.Text()),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("document_id", "segment_kind", "sort_order", name="uq_source_segment_order"),
        sa.CheckConstraint("segment_kind IN ('transcript', 'chapter')", name="ck_source_segment_kind"),
        sa.CheckConstraint("start_sec >= 0 AND end_sec > start_sec", name="ck_source_segment_time"),
    )
    op.create_index("ix_source_segments_workspace_id", "source_segments", ["workspace_id"])
    if op.get_bind().dialect.name == "postgresql":
        # Browser roles must never bypass the API's workspace ownership checks.
        op.execute("REVOKE ALL ON TABLE source_segments FROM PUBLIC")
        op.execute("""
            DO $$
            BEGIN
                IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
                    REVOKE ALL ON TABLE source_segments FROM anon;
                END IF;
                IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
                    REVOKE ALL ON TABLE source_segments FROM authenticated;
                END IF;
            END
            $$
        """)


def downgrade() -> None:
    op.drop_table("source_segments")
