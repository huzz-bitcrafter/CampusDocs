"""SQLAlchemy engine and session management."""

from __future__ import annotations

from collections.abc import Generator
from functools import lru_cache

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


def create_db_engine(database_url: str) -> Engine:
    kwargs: dict = {"pool_pre_ping": False, "pool_recycle": 120}
    if database_url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
    return create_engine(database_url, **kwargs)


@lru_cache(maxsize=4)
def _get_cached_engine(database_url: str) -> Engine:
    return create_db_engine(database_url)


def get_session_factory() -> sessionmaker[Session]:
    settings = get_settings()
    engine = _get_cached_engine(settings.DATABASE_URL)
    return sessionmaker(
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
        bind=engine,
    )


def get_db() -> Generator[Session, None, None]:
    factory = get_session_factory()
    db = factory()
    try:
        yield db
    finally:
        db.close()


def check_db_connectivity(database_url: str) -> bool:
    if not database_url.strip():
        return False
    try:
        engine = _get_cached_engine(database_url)
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False
