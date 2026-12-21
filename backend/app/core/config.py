"""Application configuration loaded from environment / .env."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class ConfigurationError(RuntimeError):
    """Raised at startup when mandatory secrets or database settings are missing."""


class Settings(BaseSettings):
    """Runtime settings parsed from root .env and environment variables."""

    model_config = SettingsConfigDict(
        env_file=str(REPO_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "CampusDocs API"
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = ""
    JWT_SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_FALLBACK_MODEL: str = "gemini-3.1-flash-lite"

    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"
    TTS_PROVIDER: str = "piper"
    TTS_PIPER_VOICE: str = "en_US-amy-medium"
    PIPER_BIN_PATH: str = ""
    PIPER_VOICE_MODEL_PATH: str = ""
    PIPER_VOICE_CONFIG_PATH: str = ""
    PIPER_EXTRA_VOICES: dict[str, str] = Field(default_factory=dict)
    PIPER_SAMPLE_RATE_HZ: int = 22050
    PIPER_TIMEOUT_SECONDS: int = 60

    CHROMA_PERSIST_DIR: str = "data/chroma"
    STORAGE_DIR: str = "data"
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:5173"

    MAX_PDF_BYTES: int = 25 * 1024 * 1024
    MAX_WORKSPACE_DOCS: int = 50
    MAX_COVER_IMAGE_BYTES: int = 5 * 1024 * 1024

    GEMINI_FREE_RPM_LIMIT: int = 15
    GEMINI_FREE_RPD_LIMIT: int = 1500
    GEMINI_FREE_TPM_LIMIT: int = 250000
    MIN_SIMILARITY_THRESHOLD: float = 0.28
    MAX_CONTEXT_CHARS: int = 5000
    MAX_HISTORY_TURNS: int = 4

    @field_validator("PIPER_EXTRA_VOICES", mode="before")
    @classmethod
    def parse_extra_voices(cls, value: object) -> object:
        # CLI tools using dotenv_values pass raw JSON as a constructor argument.
        return json.loads(value) if isinstance(value, str) else value

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def storage_root(self) -> Path:
        p = Path(self.STORAGE_DIR)
        return p if p.is_absolute() else (REPO_ROOT / p)

    @property
    def chroma_root(self) -> Path:
        p = Path(self.CHROMA_PERSIST_DIR)
        return p if p.is_absolute() else (REPO_ROOT / p)


def validate_runtime_settings(settings: Settings) -> None:
    """Fail loudly at boot if mandatory secrets or DB URL are missing (Rules.md §2.1)."""
    missing: list[str] = []
    if not settings.DATABASE_URL.strip():
        missing.append("DATABASE_URL")
    if not settings.JWT_SECRET_KEY.strip():
        missing.append("JWT_SECRET_KEY")
    if not settings.GEMINI_API_KEY.strip():
        missing.append("GEMINI_API_KEY")
    if missing:
        raise ConfigurationError(
            "Missing mandatory backend environment configuration: "
            + ", ".join(missing)
            + ". Populate root .env before booting CampusDocs API (Rules.md §2.1)."
        )
    if len(settings.JWT_SECRET_KEY.strip()) < 32:
        raise ConfigurationError(
            "JWT_SECRET_KEY must be at least 32 characters (recommended >= 48) for HS256 signing."
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
