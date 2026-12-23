"""Exercise provider parsing and HTTP policy with a mock transport, no live requests."""

import asyncio
import json
import socket
from unittest.mock import Mock

import httpx
import pytest

from app.core.errors import AppError
from app.services import web_source_service as web
from app.services.public_sources import Caption, import_source

ARTICLE = "https://reading.example/lesson"
YOUTUBE = "https://www.youtube.com/watch?v=abcdef12345"
PROSE = ("A router forwards data between networks. " * 7).strip()
PUBLIC_IP = "93.184.216.34"


def _address(ip):
    family = socket.AF_INET6 if ":" in ip else socket.AF_INET
    return family, socket.SOCK_STREAM, 6, "", (ip, 443)


def _reply(body="", mime="text/html", status=200, **headers):
    return httpx.Response(
        status, headers={"content-type": mime, **headers}, stream=httpx.ByteStream(body.encode())
    )


@pytest.fixture(autouse=True)
def dns(monkeypatch):
    resolver = Mock(return_value=[_address(PUBLIC_IP)])
    monkeypatch.setattr(socket, "getaddrinfo", resolver)
    return resolver


@pytest.fixture(autouse=True)
def http(monkeypatch):
    responses = Mock(side_effect=AssertionError("Unexpected HTTP request"))
    client = httpx.AsyncClient

    def mock_client(**kwargs):
        assert kwargs["trust_env"] is False and kwargs["follow_redirects"] is False
        return client(transport=httpx.MockTransport(responses), **kwargs)

    monkeypatch.setattr(httpx, "AsyncClient", mock_client)
    return responses


@pytest.mark.parametrize("url", [
    "http://127.0.0.1", "https://169.254.169.254/latest/meta-data/", "http://10.2.3.4",
    "http://localhost.", "http://test.local", "http://metadata.google.internal",
    "http://[::1]", "http://[::ffff:127.0.0.1]", "http://[64:ff9b::a00:1]", "http://[fc00::1]",
    "http://[fe80::1%25eth0]", "http://100.64.0.1", "http://0.0.0.0", "http://168.63.129.16",
    "http://224.0.0.1", "http://127.1", "http://2130706433", "http://0177.0.0.1",
    "ftp://reading.example", "file:///etc/hosts", "https://reading.example:8080/a", "https://foo",
    "https://name:pw@reading.example", "https://@reading.example", "http://foo.test\\@127.0.0.1",
    "http://example.org/a\r\nInjected: header", "http://%31%32%37.0.0.1", "http://[invalid",
])
def test_invalid_target_fails_before_resolution(url, dns, http):
    with pytest.raises(AppError, match="INVALID_URL"):
        import_source(url)
    dns.assert_not_called()
    http.assert_not_called()


def test_dns_mixed_private_and_public_answers_are_blocked(dns, http):
    dns.return_value = [_address(PUBLIC_IP), _address("fd00::2")]
    with pytest.raises(AppError, match="INVALID_URL"):
        import_source(ARTICLE)
    http.assert_not_called()


def test_dns_change_between_policy_and_article_cannot_reach_private_ip(dns, http):
    dns.side_effect = [[_address(PUBLIC_IP)], [_address("192.168.0.1")]]
    http.side_effect = [_reply(status=404)]
    with pytest.raises(AppError, match="INVALID_URL"):
        import_source(ARTICLE)
    assert http.call_count == 1
    assert http.call_args.args[0].url.host == PUBLIC_IP


def test_web_article_pins_addresses_revalidates_redirects_and_keeps_only_prose(http):
    http.side_effect = [
        _reply(status=404),
        _reply(status=302, location="//books.example/a?x=4#skip", **{"set-cookie": "id=ignored"}),
        _reply("User-agent: *\nAllow: /", "text/plain"),
        _reply(f"""
            <title>Data &amp; Networks</title><nav>Menu</nav><div>Store</div>
            <section class="main-content with-left-sidebar" role="main">
            <article><h1>Routing</h1><div class="ads">Never import</div><p>{PROSE}</p>
            <aside>Subscribe</aside><p hidden>Hidden</p><div style="display:none">Secret</div>
            <script>code()</script><p><a href="/menu">Other links</a></p></article>
            <p>Suggested reading</p></section><footer>About us</footer>
        """),
    ]
    result = import_source(ARTICLE)
    assert result.source_type == "web" and result.url == "https://books.example/a?x=4"
    assert result.title == "Data & Networks" and result.text == f"Routing\n\n{PROSE}"
    assert result.segments == [] and result.external_id is None and result.duration_seconds is None
    requests = [call.args[0] for call in http.call_args_list]
    assert [r.url.path for r in requests] == ["/robots.txt", "/lesson", "/robots.txt", "/a"]
    for request, host in zip(requests, ["reading.example"] * 2 + ["books.example"] * 2, strict=True):
        assert request.url.host == PUBLIC_IP
        assert request.headers["host"] == request.extensions["sni_hostname"] == host
        assert request.headers["accept-encoding"] == "identity"
        assert "cookie" not in request.headers and "authorization" not in request.headers


def test_plain_public_page_at_minimum_length(http):
    http.side_effect = [_reply(status=404), _reply("é" * 200, "text/plain; charset=UTF-8")]
    result = import_source(ARTICLE + "#fragment")
    assert result.url == ARTICLE and result.title == "reading.example" and result.text == "é" * 200


@pytest.mark.parametrize("location", [
    "https://169.254.169.254", "http://reading.example/a", "//10.0.0.1", "file:///etc/passwd",
])
def test_rejects_private_or_unsafe_redirect_without_sending_next_request(location, http):
    http.side_effect = [_reply(status=404), _reply(status=302, location=location)]
    with pytest.raises(AppError, match="INVALID_URL"):
        import_source(ARTICLE)
    assert http.call_count == 2


def test_redirect_loop_is_bounded(http):
    http.side_effect = lambda req: (
        _reply(status=404) if req.url.path == "/robots.txt" else _reply(status=301, location="/next")
    )
    with pytest.raises(AppError, match="SOURCE_UNREACHABLE"):
        import_source(ARTICLE)
    assert http.call_count == (web.MAX_REDIRECTS + 1) * 2


def test_robots_disallow_prevents_article_request(http):
    http.side_effect = [_reply("User-agent: *\nDisallow: /lesson", "text/plain")]
    with pytest.raises(AppError, match="PAYWALL_OR_AUTH_REQUIRED"):
        import_source(ARTICLE)
    assert http.call_count == 1


@pytest.mark.parametrize(("response", "code"), [
    (_reply(status=401), "PAYWALL_OR_AUTH_REQUIRED"),
    (_reply(status=403), "PAYWALL_OR_AUTH_REQUIRED"),
    (_reply(status=503), "SOURCE_UNREACHABLE"),
    (_reply(PROSE, "application/pdf"), "UNSUPPORTED_SOURCE"),
    (_reply(PROSE, **{"content-encoding": "gzip"}), "UNSUPPORTED_SOURCE"),
    (_reply(PROSE, **{"x-robots-tag": "noindex, nosnippet"}), "PAYWALL_OR_AUTH_REQUIRED"),
    (_reply(PROSE, **{"content-length": str(web.MAX_BYTES + 1)}), "SOURCE_TOO_LARGE"),
    (_reply(f'<meta name="robots" content="none"><p>{PROSE}</p>'), "PAYWALL_OR_AUTH_REQUIRED"),
    (_reply(f'<aside id="paywall">Sign in</aside><p>{PROSE}</p>'), "PAYWALL_OR_AUTH_REQUIRED"),
    (_reply('<script>{"isAccessibleForFree": false}</script>'), "PAYWALL_OR_AUTH_REQUIRED"),
    (_reply("x" * 199, "text/plain"), "CONTENT_TOO_SHORT"),
    (_reply(f"<nav>{PROSE}</nav><article>Too short</article>"), "CONTENT_TOO_SHORT"),
])
def test_unreadable_or_restricted_pages_fail_closed(http, response, code):
    http.side_effect = [_reply(status=404), response]
    with pytest.raises(AppError, match=code):
        import_source(ARTICLE)


def test_response_body_limited_without_content_length(monkeypatch, http):
    monkeypatch.setattr(web, "MAX_BYTES", 128)
    http.side_effect = [_reply(status=404), _reply(PROSE)]
    with pytest.raises(AppError, match="SOURCE_TOO_LARGE"):
        import_source(ARTICLE)


def test_whole_fetch_deadline_includes_name_resolution(monkeypatch):
    async def slow_dns(url):
        await asyncio.sleep(1)

    monkeypatch.setattr(web, "_address", slow_dns)
    monkeypatch.setattr(web, "TIMEOUT", 0.01)
    with pytest.raises(AppError, match="SOURCE_UNREACHABLE"):
        import_source(ARTICLE)


@pytest.mark.parametrize("url", [
    YOUTUBE + "&list=foo", "https://youtu.be/abcdef12345?t=11",
    "https://m.youtube.com/shorts/abcdef12345", "https://www.youtube-nocookie.com/embed/abcdef12345",
    "https://youtube.com/live/abcdef12345/",
])
def test_manual_import_is_offline_and_canonical(url, dns, http):
    source = import_source(url, "[00:02] First\n00:04.75\nSecond\n1:00:00 Last")
    assert source.source_type == "youtube" and source.url == YOUTUBE
    assert source.external_id == "abcdef12345" and source.duration_seconds == 3606
    assert source.text == "First\nSecond\nLast"
    assert source.segments == [
        Caption(2, 4.75, "First"), Caption(4.75, 3600, "Second"), Caption(3600, 3606, "Last")
    ]
    dns.assert_not_called()
    http.assert_not_called()


def test_plain_transcript_and_srt_timings():
    plain = import_source(YOUTUBE, "One\nTwo")
    assert plain.segments == [Caption(0, 6, "One"), Caption(6, 12, "Two")]
    srt = import_source(YOUTUBE, "1\r\n00:00:01,250 --> 00:00:03,750\r\nHi\r\nthere")
    assert srt.segments == [Caption(1.25, 3.75, "Hi there")] and srt.duration_seconds == 4


@pytest.mark.parametrize("url", [
    "https://youtu.be/no", "https://www.youtube.com/playlist?list=abcdef12345",
    YOUTUBE + "&v=other", "https://youtube.com/watch?v=abcdef12345extra",
    "https://youtube.com.evil.example/watch?v=abcdef12345", ARTICLE,
])
def test_paste_requires_one_valid_youtube_id(url, dns):
    with pytest.raises(AppError, match="INVALID_URL"):
        import_source(url, "Pasted text")
    dns.assert_not_called()


@pytest.mark.parametrize("text", [
    "  ", "00:60 Invalid", "01:02 Later\n00:05 Earlier", "00:34", "-1:20 Invalid",
    "00:01.000 --> 00:00.001\nBad times", "WEBVTT\n\nbroken",
])
def test_invalid_manual_transcript(text):
    with pytest.raises(AppError, match="INVALID_TRANSCRIPT"):
        import_source(YOUTUBE, text)


@pytest.mark.parametrize("text", ["a" * 200_001, "a" * 4_001, "a\n" * 5_001])
def test_manual_transcript_size_limits(text):
    with pytest.raises(AppError, match="SOURCE_TOO_LARGE"):
        import_source(YOUTUBE, text)


def _metadata():
    return _reply(json.dumps({
        "title": "1. Data Networks", "author_url": "https://www.youtube.com/@mitocw"
    }), "application/json")


def _catalog():
    return _reply(json.dumps({"results": [
        {"youtube_id": "wrong", "url": "https://other.example/not-this"},
        {"youtube_id": "abcdef12345", "url": "https://ocw.mit.edu/courses/example/"},
    ]}), "application/json")


def _player(identifier="abcdef12345", path="/lecture.vtt"):
    return _reply(f'<video id="video-player-{identifier}-abc">'
                  f'<track kind="captions" srclang="en" src="{path}"></video>')


def test_public_caption_track_requires_matching_publisher_and_video(http):
    http.side_effect = [
        _metadata(), _catalog(), _player(),
        _reply("WEBVTT\n\n00:01.200 --> 00:05.700\n<i>Alpha</i> &amp; beta", "text/vtt"),
    ]
    source = import_source(YOUTUBE)
    assert source.title == "1. Data Networks" and source.duration_seconds == 6
    assert source.segments == [Caption(1.2, 5.7, "Alpha & beta")]
    requests = [call.args[0] for call in http.call_args_list]
    assert [r.headers["host"] for r in requests] == [
        "www.youtube.com", "api.learn.mit.edu", "ocw.mit.edu", "ocw.mit.edu"
    ]
    assert requests[0].url.path == "/oembed" and requests[0].url.params["url"] == YOUTUBE
    assert requests[1].url.params["q"] == "Data Networks"


@pytest.mark.parametrize("responses", [
    [_reply(status=403)],
    [_reply("{}", "application/json")],
    [_reply(status=302, location="https://elsewhere.example")],
    [_metadata(), _reply('{"results":[]}', "application/json")],
    [_metadata(), _catalog(), _player("another_id")],
    [_metadata(), _catalog(), _player(path="https://outside.example/private.vtt")],
    [_metadata(), _catalog(), _player(path="https://127.0.0.1/private.vtt")],
    [_metadata(), _catalog(), _player(), _reply("WEBVTT\n\nbroken", "text/vtt")],
])
def test_unsupported_captions_offer_manual_paste_only(http, responses):
    http.side_effect = responses
    with pytest.raises(AppError, match="TRANSCRIPT_UNAVAILABLE.*Paste a transcript"):
        import_source(YOUTUBE)
    assert http.call_count == len(responses)
