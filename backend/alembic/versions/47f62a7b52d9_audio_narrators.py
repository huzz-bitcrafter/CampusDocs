"""Track narrator versions and deduplicate active overview jobs.

Revision ID: 47f62a7b52d9
Revises: cece6c217eb6
"""

from alembic import op
import sqlalchemy as sa

revision = "47f62a7b52d9"
down_revision = "cece6c217eb6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Existing files cannot be attributed to a particular voice retrospectively.
    op.add_column("media_artifacts", sa.Column("voice_id", sa.String(128), nullable=True))
    for key in ("voice_version", "audio_source_key", "audio_cache_key"):
        op.add_column("media_artifacts", sa.Column(key, sa.String(64), nullable=True))
    op.create_index("ix_media_artifacts_audio_source_key", "media_artifacts", ["audio_source_key"])
    op.create_index("ix_media_artifacts_audio_cache_key", "media_artifacts", ["audio_cache_key"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_media_artifacts_audio_cache_key", table_name="media_artifacts")
    op.drop_index("ix_media_artifacts_audio_source_key", table_name="media_artifacts")
    for key in ("audio_cache_key", "audio_source_key", "voice_version", "voice_id"):
        op.drop_column("media_artifacts", key)
