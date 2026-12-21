"""Add spaces and backward-compatible page, source, chat and podcast fields.

Revision ID: 8ab394f27c61
Revises: 47f62a7b52d9
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision = "8ab394f27c61"
down_revision = "47f62a7b52d9"
branch_labels = None
depends_on = None


def _columns() -> dict[str, list[sa.Column]]:
    # These defaults also cover existing rows and inserts from older API workers.
    json_type = sa.JSON().with_variant(JSONB(), "postgresql")
    return {
        "users": [
            sa.Column("default_chat_settings_json", json_type),
            sa.Column("daily_flashcard_goal", sa.Integer(), nullable=False, server_default="50"),
            sa.Column("oauth_provider", sa.String(32)),
            sa.Column("oauth_subject", sa.String(255)),
        ],
        "workspaces": [
            sa.Column("space_id", sa.Uuid(), sa.ForeignKey("spaces.id", ondelete="SET NULL")),
            sa.Column("parent_id", sa.Uuid(), sa.ForeignKey("workspaces.id", ondelete="SET NULL")),
            sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("page_type", sa.String(24), nullable=False, server_default="document"),
            sa.Column("visibility", sa.String(16), nullable=False, server_default="private"),
            sa.Column("is_starred", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("is_locked", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("ai_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("due_at", sa.DateTime(timezone=True)),
            sa.Column("properties_json", json_type, nullable=False, server_default="{}"),
            sa.Column("last_opened_at", sa.DateTime(timezone=True)),
        ],
        "documents": [
            sa.Column("source_type", sa.String(24), nullable=False, server_default="pdf"),
            sa.Column("display_name", sa.String(255)),
            sa.Column("source_url", sa.Text()),
            sa.Column("external_id", sa.String(128)),
            sa.Column("duration_seconds", sa.Integer()),
            sa.Column("scope_range_json", json_type),
            sa.Column("metadata_json", json_type, nullable=False, server_default="{}"),
        ],
        "conversations": [
            sa.Column("chat_mode", sa.String(16), nullable=False, server_default="hybrid"),
            sa.Column("model_name", sa.String(64)),
            sa.Column("chat_settings_json", json_type, nullable=False, server_default="{}"),
        ],
        "messages": [
            sa.Column("chat_mode", sa.String(16), nullable=False, server_default="sources"),
            sa.Column("grounding_status", sa.String(24)),
            sa.Column("web_citations_json", json_type, nullable=False, server_default="[]"),
            sa.Column("search_queries_json", json_type, nullable=False, server_default="[]"),
            sa.Column("mentioned_doc_ids_json", json_type, nullable=False, server_default="[]"),
        ],
        "media_artifacts": [
            sa.Column("style", sa.String(24)),
            sa.Column("length_preset", sa.String(24)),
            sa.Column("host_mode", sa.String(16)),
            sa.Column("secondary_voice_id", sa.String(128)),
            sa.Column("language", sa.String(16)),
            sa.Column("transcript_segments_json", json_type, nullable=False, server_default="[]"),
        ],
    }


def upgrade() -> None:
    op.create_table(
        "spaces",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("icon", sa.String(32)),
        sa.Column("is_open", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "home_workspace_id", sa.Uuid(),
            sa.ForeignKey("workspaces.id", name="fk_spaces_home_workspace", ondelete="SET NULL"),
        ),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    if op.get_bind().dialect.name == "postgresql":
        # Hosted databases can grant new public-schema tables to browser roles.
        # All access to spaces must go through the server's ownership checks.
        op.execute("REVOKE ALL ON TABLE spaces FROM PUBLIC")
        op.execute("""
            DO $$
            BEGIN
                IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
                    REVOKE ALL ON TABLE spaces FROM anon;
                END IF;
                IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
                    REVOKE ALL ON TABLE spaces FROM authenticated;
                END IF;
            END
            $$
        """)
    for table, columns in _columns().items():
        for column in columns:
            # Inline REFERENCES avoids rebuilding populated SQLite tables.
            op.add_column(table, column, inline_references=True)

    op.create_index("ix_spaces_user_id", "spaces", ["user_id"])
    op.create_index("ix_spaces_home_workspace_id", "spaces", ["home_workspace_id"])
    op.create_index("ix_workspaces_space_id", "workspaces", ["space_id"])
    op.create_index("ix_workspaces_parent_id", "workspaces", ["parent_id"])


def downgrade() -> None:
    # Remove the page references before dropping spaces. Existing pages survive.
    op.drop_index("ix_workspaces_parent_id", table_name="workspaces")
    op.drop_index("ix_workspaces_space_id", table_name="workspaces")
    for table, columns in reversed(_columns().items()):
        for column in reversed(columns):
            op.drop_column(table, column.name)
    op.drop_table("spaces")
