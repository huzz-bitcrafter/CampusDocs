"""Single entry point for importing a public article or one YouTube video."""

from __future__ import annotations

import asyncio
import math
from dataclasses import dataclass, field
from typing import Literal

from app.core.errors import AppError
from app.services import web_source_service as web
from app.services import youtube_service as youtube
from app.services.youtube_service import Caption


@dataclass(frozen=True)
class ImportedSource:
    url: str
    source_type: Literal["web", "youtube"]
    title: str
    text: str
    external_id: str | None = None
    duration_seconds: int | None = None
    segments: list[Caption] = field(default_factory=list)


def import_source(url: str, transcript: str | None = None) -> ImportedSource:
    """Called in a sync route worker. A pasted transcript never uses the network."""
    target = web.parse_url(url)
    video_id = youtube.video_id(target)
    if not video_id:
        if transcript is not None:
            raise AppError("INVALID_URL", "A transcript requires a single YouTube video link.")
        article_url, title, text = asyncio.run(web.import_article(target))
        return ImportedSource(article_url, "web", title, text)

    canonical = f"https://www.youtube.com/watch?v={video_id}"
    if transcript is None:
        title, captions = asyncio.run(youtube.public_captions(canonical, video_id))
    else:
        title = f"YouTube video {video_id}"
        captions = youtube.parse_transcript(transcript)
    return ImportedSource(
        url=canonical,
        source_type="youtube",
        title=title,
        text="\n".join(line.text for line in captions),
        external_id=video_id,
        # The last caption bounds the indexed transcript, not necessarily the full video.
        duration_seconds=math.ceil(max(line.end_sec for line in captions)),
        segments=captions,
    )
