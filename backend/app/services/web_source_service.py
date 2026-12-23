"""Bounded public HTTP retrieval and plain-text article extraction."""

from __future__ import annotations

import asyncio
import ipaddress
import re
import socket
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import httpx

from app.core.errors import AppError
from app.services.text_ingestion import decode_text

USER_AGENT = "CampusDocs/1.0"
MAX_BYTES = 2 * 1024 * 1024
MAX_TEXT = 200_000
MAX_REDIRECTS = 3
TIMEOUT = 20
HTML = {"text/html", "application/xhtml+xml"}
_DNS = ThreadPoolExecutor(max_workers=4, thread_name_prefix="source-dns")
_HOST_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
_SPECIAL = (
    ipaddress.ip_network("168.63.129.16/32"),  # Azure platform virtual address
    ipaddress.ip_network("192.0.0.0/24"),
    ipaddress.ip_network("64:ff9b::/96"),
    ipaddress.ip_network("64:ff9b:1::/48"),
    ipaddress.ip_network("2001::/23"),
    ipaddress.ip_network("2002::/16"),
)


def _invalid() -> AppError:
    return AppError("INVALID_URL", "Use a public HTTP or HTTPS link without credentials or custom ports.")


def _restricted() -> AppError:
    return AppError(
        "PAYWALL_OR_AUTH_REQUIRED", "This page limits access. Choose an openly available article.", 422
    )


def _unreachable() -> AppError:
    return AppError("SOURCE_UNREACHABLE", "Could not reach this source. Check the link or try again later.", 422)


def _check_ip(value: str) -> None:
    ip = ipaddress.ip_address(value)
    if (
        not ip.is_global or ip.is_multicast or ip.is_reserved or ip.is_loopback
        or ip.is_link_local or ip.is_unspecified
        or (ip.version == 6 and (ip.ipv4_mapped or ip.is_site_local))
        or any(ip in network for network in _SPECIAL)
    ):
        raise _invalid()


def parse_url(value: str) -> httpx.URL:
    """Normalize once, rejecting ambiguous authorities before any DNS lookup."""
    value = value.strip()
    if len(value) > 2048 or re.search(r"[\x00-\x20\x7f\\]", value):
        raise _invalid()
    try:
        authority = urlsplit(value).netloc
        url = httpx.URL(value).copy_with(fragment=None)
        host = url.raw_host.decode("ascii").removesuffix(".")
    except (ValueError, UnicodeError, httpx.InvalidURL) as exc:
        raise _invalid() from exc
    if (
        url.scheme not in {"http", "https"} or not host or url.port is not None
        or "@" in authority or "%" in authority or not authority or len(host) > 253
        or host.endswith((".localhost", ".local", ".lan", ".internal", ".home.arpa"))
    ):
        raise _invalid()
    if ":" in host or re.fullmatch(r"[0-9.]+", host):
        try:
            _check_ip(host)
        except ValueError as exc:
            raise _invalid() from exc
    elif "." not in host or not all(_HOST_LABEL.fullmatch(label) for label in host.split(".")):
        raise _invalid()
    return url.copy_with(host=host)


async def _address(url: httpx.URL) -> str:
    host = url.raw_host.decode("ascii")
    port = 443 if url.scheme == "https" else 80
    # Keep OS resolver waits off the event loop and bounded across requests.
    records = await asyncio.get_running_loop().run_in_executor(
        _DNS, socket.getaddrinfo, host, port, socket.AF_UNSPEC, socket.SOCK_STREAM
    )
    if not records:
        raise _unreachable()
    ips = [record[4][0] for record in records]
    for ip in ips:
        _check_ip(ip)
    return next((ip for ip in ips if ":" not in ip), ips[0])


async def _get(
    url: httpx.URL, allowed_types: set[str], *, robots: bool = False
) -> tuple[int, str, str]:
    """Pin the socket to a checked IP while verifying TLS against the original host."""
    ip = await _address(url)
    headers = {
        "Host": url.netloc.decode("ascii"),
        "User-Agent": USER_AGENT,
        "Accept": ", ".join(sorted(allowed_types)),
        "Accept-Encoding": "identity",
    }
    # A new client per hop prevents cookies, proxy settings or credentials carrying over.
    async with httpx.AsyncClient(trust_env=False, timeout=6, follow_redirects=False) as client:
        async with client.stream(
            "GET", url.copy_with(host=ip), headers=headers,
            extensions={"sni_hostname": url.raw_host.decode("ascii")},
        ) as response:
            if robots and response.status_code in {404, 410}:
                return 200, "text/plain", ""
            if response.is_redirect and response.headers.get("location"):
                return response.status_code, "", response.headers["location"]
            if response.status_code in {401, 402, 403, 407, 451}:
                raise _restricted()
            if response.status_code != 200:
                raise _unreachable()
            if not robots and _no_index(response.headers.get("x-robots-tag", "")):
                raise _restricted()
            mime = response.headers.get("content-type", "").split(";")[0].strip().lower()
            if mime not in allowed_types or response.headers.get("content-encoding", "identity") != "identity":
                raise AppError("UNSUPPORTED_SOURCE", "Use a public, readable HTML or plain text link.", 422)
            limit = 512_000 if robots else MAX_BYTES
            if int(response.headers.get("content-length", "0")) > limit:
                raise AppError("SOURCE_TOO_LARGE", "The source is too large to import.", 413)
            data = bytearray()
            async for chunk in response.aiter_raw():
                if len(data) + len(chunk) > limit:
                    raise AppError("SOURCE_TOO_LARGE", "The source is too large to import.", 413)
                data.extend(chunk)
            charset = (response.charset_encoding or "utf-8-sig").lower()
            if charset not in {"utf-8", "utf-8-sig", "utf8", "us-ascii", "iso-8859-1", "windows-1252"}:
                raise AppError("INVALID_TEXT", "Choose a source encoded as UTF-8.", 422)
            return 200, mime, data.decode(charset).lstrip("\ufeff")


async def _check_robots(url: httpx.URL) -> None:
    policy = url.copy_with(path="/robots.txt", query=None)
    status, _, text = await _get(policy, {"text/plain"}, robots=True)
    if status != 200:
        # Allow an HTTP site to direct its robots policy to its own HTTPS origin.
        policy = parse_url(urljoin(str(policy), text))
        if policy.raw_host != url.raw_host or policy.scheme != "https":
            raise _restricted()
        status, _, text = await _get(policy, {"text/plain"}, robots=True)
    parser = RobotFileParser()
    parser.parse(text.splitlines())
    if status != 200 or not parser.can_fetch(USER_AGENT, str(url)):
        raise _restricted()


async def fetch(
    url: httpx.URL, allowed_types: set[str], *, publisher: str | None = None
) -> tuple[httpx.URL, str, str]:
    """Validate each hop. Publisher API calls stay on their designated HTTPS origin."""
    try:
        for _ in range(MAX_REDIRECTS + 1):
            if publisher:
                if url.scheme != "https" or url.raw_host.decode("ascii") != publisher:
                    raise _invalid()
            else:
                await _check_robots(url)
            status, mime, body = await _get(url, allowed_types)
            if status == 200:
                return url, mime, body
            target = parse_url(urljoin(str(url), body))
            if url.scheme == "https" and target.scheme != "https":
                raise _invalid()
            url = target
    except (ValueError, httpx.HTTPError, httpx.InvalidURL, OSError) as exc:
        raise _unreachable() from exc
    raise _unreachable()


def _no_index(value: str) -> bool:
    return bool(re.search(r"\b(?:noindex|nosnippet|noai|none)\b", value, re.I))


_VOID = set("area base br col embed hr img input link meta param source track wbr".split())
_IGNORE = set("aside button canvas dialog footer form iframe nav noscript script select style svg template".split())
_BLOCK = set("article blockquote br dd div dt h1 h2 h3 h4 h5 h6 li main p pre section tr".split())
_CLUTTER = re.compile(
    r"(?:^|\s)(?:ad|ads|advertisement|banner|comments?|cookie|menu|newsletter|related|share|sidebar|social)\b"
)


class _ArticleParser(HTMLParser):
    """Keep article/main prose in preference to the page shell, excluding link-heavy blocks."""

    def __init__(self) -> None:
        super().__init__()
        self.stack = []
        self.title = []
        self.blocks = [[], [], [], []]
        self.parts = []
        self.links = 0
        self.priority = 0

    def _flush(self) -> None:
        raw = "".join(self.parts)
        text = " ".join(raw.split())
        if text and self.links * 2 < len(raw):
            self.blocks[self.priority].append(text)
        self.parts = []
        self.links = 0

    def handle_starttag(self, tag: str, attrs: list) -> None:
        fields = dict(attrs)
        role = (fields.get("role") or "").lower()
        labels = " ".join(fields.get(name) or "" for name in ("class", "id")).lower().replace("_", "-")
        if tag == "meta" and (fields.get("name") or "").lower() == "robots" and _no_index(fields.get("content") or ""):
            raise _restricted()
        if re.search(r"\b(?:paywall|subscription-wall|login-wall)\b", labels):
            raise _restricted()
        if tag in _BLOCK:
            self._flush()
        if tag in _VOID:
            return
        if len(self.stack) >= 128:
            raise AppError("UNSUPPORTED_SOURCE", "This page is too complex to read.", 422)
        parent = self.stack[-1][1] if self.stack else 0
        if (
            parent == -1 or tag in _IGNORE or "hidden" in fields or fields.get("aria-hidden") == "true"
            or role in {"navigation", "dialog", "banner", "contentinfo"}
            or _CLUTTER.search(labels)
            or re.search(r"(?:display\s*:\s*none|visibility\s*:\s*hidden)", fields.get("style") or "", re.I)
        ):
            level = -1
        elif tag == "title":
            level = -2
        elif tag == "article" or role == "article":
            level = 3
        elif tag == "main" or role == "main":
            level = max(parent, 2)
        elif tag in {"p", "pre", "blockquote", "h1", "h2", "h3"}:
            level = max(parent, 1)
        else:
            level = parent
        self.stack.append((tag, level))

    def handle_endtag(self, tag: str) -> None:
        if tag in _BLOCK:
            self._flush()
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break

    def handle_data(self, data: str) -> None:
        level = self.stack[-1][1] if self.stack else 0
        if level == -2:
            self.title.append(data)
        elif level >= 0:
            self.parts.append(data)
            self.priority = level
            if any(tag == "a" for tag, _ in self.stack):
                self.links += len(data)

    def result(self) -> tuple[str, str]:
        self.close()
        self._flush()
        title = " ".join("".join(self.title).split())
        text = next(("\n\n".join(group) for group in reversed(self.blocks) if group), "")
        return title, text


async def import_article(url: httpx.URL) -> tuple[str, str, str]:
    try:
        async with asyncio.timeout(TIMEOUT):
            final, mime, body = await fetch(url, HTML | {"text/plain"})
    except TimeoutError as exc:
        raise _unreachable() from exc
    title, text = "", body.strip()
    if mime in HTML:
        if re.search(r'"isAccessibleForFree"\s*:\s*"?false\b', body, re.I):
            raise _restricted()
        parser = _ArticleParser()
        try:
            parser.feed(body)
            title, text = parser.result()
        except (AssertionError, ValueError) as exc:
            raise AppError("UNSUPPORTED_SOURCE", "Could not read this page as an article.", 422) from exc
    if len(text) < 200:
        raise AppError("CONTENT_TOO_SHORT", "The page needs at least 200 readable characters.", 422)
    if len(text) > MAX_TEXT:
        raise AppError("SOURCE_TOO_LARGE", "Choose an article of at most 200,000 characters.", 413)
    title = (title or final.host)[:255]
    return str(final), decode_text(title.encode()), decode_text(text.encode())
