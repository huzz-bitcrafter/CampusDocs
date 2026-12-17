"""Health check and Gemini free-tier quota telemetry schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class HealthStatusOut(BaseModel):
    status: Literal["ok", "degraded"]
    db: Literal["connected", "disconnected", "mock"]
    chroma: Literal["connected", "disconnected", "mock"]
    ffmpeg: Literal["available", "unavailable", "simulated"]
    piper: Literal["available", "unavailable", "simulated"] = "unavailable"
    gemini_configured: bool
    mode: Literal["mock", "live"]


class QuotaSnapshotOut(BaseModel):
    model: str
    tier: Literal["Free Tier"] = "Free Tier"
    rpm_used: int
    rpm_limit: int
    rpd_used: int
    rpd_limit: int
    tpm_used: int
    tpm_limit: int
    cache_hit_rate: float
    last_429_at: datetime | None = None
