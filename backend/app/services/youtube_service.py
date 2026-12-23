"""YouTube identity, publisher-provided captions and user-supplied transcripts."""

from __future__ import annotations

import asyncio
import html
import json
import re
from dataclasses import dataclass
from html.parser import HTMLParser
from urllib.parse import urlencode, urljoin

import httpx

from app.core.errors import AppError
from app.services import web_source_service as web
from app.services.text_ingestion import PAGE_CHARS, decode_text

_TIME = r"(?:[0-9]{1,3}:)?[0-9]{1,3}:[0-9]{2}(?:[.,][0-9]{1,3})?"
_LINE = re.compile(rf"^\[?({_TIME})\]?(?:\s+(.*))?$")
_RANGE = re.compile(rf"^({_TIME})\s+-->\s+({_TIME})(?:\s+.*)?$")
_MAX_CAPTIONS = 5_000
_ESTIMATE_SECONDS = 6


@dataclass(frozen=True)
class Caption:
    start_sec: float
    end_sec: float
    text: str


def video_id(url: httpx.URL) -> str | None:
    """Discard sharing, start-time and playlist parameters. Import only the selected video."""
    host = url.raw_host.decode("ascii")
    if not re.search(r"(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$", host):
        return None
    path = url.path.removesuffix("/")
    if host in {"youtu.be", "www.youtu.be"}:
        candidate = path.removeprefix("/")
    elif path == "/watch" and len(url.params.get_list("v")) == 1:
        candidate = url.params["v"]
    elif match := re.fullmatch(r"/(?:shorts|embed|live)/([^/]+)", path):
        candidate = match[1]
    else:
        candidate = ""
    if not re.fullmatch(r"[A-Za-z0-9_-]{11}", candidate):
        raise AppError("INVALID_URL", "Paste a link to a single YouTube video.")
    return candidate


def _invalid_transcript() -> AppError:
    return AppError(
        "INVALID_TRANSCRIPT",
        "Paste readable text, ordered MM:SS or H:MM:SS lines, or a valid SRT or WebVTT transcript.",
        422,
    )


def _seconds(timestamp: str) -> float:
    *hours, minutes, seconds = timestamp.replace(",", ".").split(":")
    if (hours and int(minutes) >= 60) or float(seconds) >= 60:
        raise _invalid_transcript()
    return round((int(hours[0]) * 3600 if hours else 0) + int(minutes) * 60 + float(seconds), 3)


def _subtitles(text: str) -> list[Caption]:
    captions = []
    for block in re.split(r"\n[ \t]*\n", text):
        lines = block.strip().splitlines()
        if not lines or lines[0].startswith(("WEBVTT", "NOTE", "STYLE", "REGION")):
            continue
        if "-->" not in lines[0]:
            lines.pop(0)  # Optional SRT number or WebVTT cue identifier.
        match = _RANGE.fullmatch(lines[0].strip()) if lines else None
        if not match:
            raise _invalid_transcript()
        start, end = map(_seconds, match.groups())
        words = html.unescape(re.sub(r"<[^>]{1,100}>", "", " ".join(lines[1:]))).strip()
        if words:
            captions.append(Caption(start, end, words))
    return captions


def _lines(text: str) -> list[Caption]:
    """Keep pasted times. Estimate untimed rows and the final unspecified cue length."""
    timed = []
    waiting = None
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if match := _LINE.fullmatch(line):
            if waiting is not None:
                raise _invalid_transcript()
            waiting = _seconds(match[1])
            line = match[2]
            if not line:
                continue
        elif re.match(r"^\[?-?[0-9]+:[0-9]", line):
            raise _invalid_transcript()
        start = waiting if waiting is not None else (timed[-1][0] + _ESTIMATE_SECONDS if timed else 0.0)
        timed.append((start, line))
        waiting = None
    if waiting is not None:
        raise _invalid_transcript()
    return [
        Caption(start, timed[i + 1][0] if i + 1 < len(timed) else start + _ESTIMATE_SECONDS, words)
        for i, (start, words) in enumerate(timed)
    ]


def parse_transcript(text: str) -> list[Caption]:
    if len(text) > web.MAX_TEXT:
        raise AppError("SOURCE_TOO_LARGE", "Paste at most 200,000 characters.", 413)
    text = text.strip().lstrip("\ufeff")
    if not text:
        raise _invalid_transcript()
    text = decode_text(text.encode())
    captions = _subtitles(text) if "-->" in text or text.startswith("WEBVTT") else _lines(text)
    if not captions:
        raise _invalid_transcript()
    if len(captions) > _MAX_CAPTIONS or any(len(c.text) > PAGE_CHARS for c in captions):
        raise AppError("SOURCE_TOO_LARGE", "Use at most 5,000 lines with up to 4,000 characters each.", 413)
    last = -1.0
    for caption in captions:
        if caption.start_sec < last or caption.end_sec <= caption.start_sec:
            raise _invalid_transcript()
        last = caption.start_sec
    return captions


class _TrackParser(HTMLParser):
    """Read the English captions explicitly published for the matching OCW video."""

    def __init__(self, identifier: str) -> None:
        super().__init__()
        self.identifier = identifier
        self.active = False
        self.track = ""

    def handle_starttag(self, tag: str, attrs: list) -> None:
        fields = dict(attrs)
        if tag == "video":
            self.active = (fields.get("id") or "").startswith(f"video-player-{self.identifier}-")
        if tag == "track" and self.active and fields.get("kind") == "captions" and fields.get("srclang") == "en":
            self.track = fields.get("src") or ""

    def handle_endtag(self, tag: str) -> None:
        if tag == "video":
            self.active = False


async def _publisher_json(host: str, path: str, **params: str) -> dict:
    url = web.parse_url(f"https://{host}{path}?{urlencode(params)}")
    _, _, body = await web.fetch(url, {"application/json"}, publisher=host)
    data = json.loads(body)
    if not isinstance(data, dict):
        raise ValueError("Malformed publisher response")
    return data


async def _ocw_captions(title: str, identifier: str) -> list[Caption]:
    # A title search only locates candidates. Both the catalog and the player must
    # identify this exact YouTube video before accepting the publisher's captions.
    query = re.sub(r"^(?:lecture\s+)?\d+[.:\s-]+\s*", "", title, flags=re.I)
    catalog = await _publisher_json("api.learn.mit.edu", "/api/v1/content_file_search/", q=query, limit="20")
    for result in catalog.get("results") or []:
        if not isinstance(result, dict) or result.get("youtube_id") != identifier:
            continue
        page = web.parse_url(result["url"])
        page, _, body = await web.fetch(page, web.HTML, publisher="ocw.mit.edu")
        parser = _TrackParser(identifier)
        parser.feed(body)
        parser.close()
        if parser.track:
            track = web.parse_url(urljoin(str(page), parser.track))
            _, _, subtitles = await web.fetch(track, {"text/vtt"}, publisher="ocw.mit.edu")
            if subtitles.startswith("WEBVTT"):
                return parse_transcript(subtitles)
        break
    raise ValueError("No published captions")


async def public_captions(canonical: str, identifier: str) -> tuple[str, list[Caption]]:
    """Use oEmbed for identity. Only use tracks an approved publisher distributes openly."""
    try:
        async with asyncio.timeout(web.TIMEOUT):
            info = await _publisher_json("www.youtube.com", "/oembed", url=canonical, format="json")
            if info.get("author_url") == "https://www.youtube.com/@mitocw":
                title = decode_text(info["title"].encode()).strip()[:255]
                return title, await _ocw_captions(title, identifier)
    except (AppError, AttributeError, AssertionError, KeyError, RecursionError, TimeoutError, TypeError, ValueError):
        # No watch-page scraping, private caption endpoints or authentication retries.
        pass
    raise AppError(
        "TRANSCRIPT_UNAVAILABLE",
        "No public captions available here. Paste a transcript you have permission to use or upload text.",
        422,
    )
