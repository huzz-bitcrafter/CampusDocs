"""Structured application error hierarchy and FastAPI exception handlers (Rules.md §2.2)."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger("campusdocs.errors")


class AppError(Exception):
    """Canonical structured error mapped directly to frontend AppErrorPayload."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        details: dict[str, Any] | None = None,
    ) -> None:
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}
        super().__init__(f"[{code}] {message}")

    def to_payload(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "error": {
                "code": self.code,
                "message": self.message,
            }
        }
        if self.details:
            payload["error"]["details"] = self.details
        return payload


async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    logger.warning(
        "Handled AppError path=%s code=%s status=%s",
        request.url.path,
        exc.code,
        exc.status_code,
    )
    return JSONResponse(status_code=exc.status_code, content=exc.to_payload())


async def validation_error_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    logger.warning("Validation error on path=%s: %s", request.url.path, exc.errors())
    err = AppError(
        code="VALIDATION_ERROR",
        message="Invalid request payload.",
        status_code=422,
        details={"errors": exc.errors()},
    )
    return JSONResponse(status_code=err.status_code, content=err.to_payload())
