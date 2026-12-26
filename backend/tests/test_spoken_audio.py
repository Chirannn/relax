import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.modules.podcasts.rss import parse_rss_feed, validate_public_http_url

client = TestClient(app)


def test_ssrf_and_xxe_protections() -> None:
    for blocked in (
        "http://127.0.0.1/feed.xml",
        "http://169.254.169.254/latest/meta-data",
        "http://localhost:8000/rss",
        "file:///etc/passwd",
    ):
        with pytest.raises(ValueError):
            validate_public_http_url(blocked)

    xxe_xml = """<?xml version="1.0"?>
<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
<rss version="2.0"><channel><title>&xxe;</title></channel></rss>"""
    with pytest.raises(ValueError):
        parse_rss_feed(xxe_xml)


def test_rss_parsing_and_opml_import_export() -> None:
    rss_xml = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
  <channel>
    <title>RELAX Tech Cast</title>
    <itunes:author>RELAX</itunes:author>
    <description><![CDATA[<p>Clean <b>audio</b></p><script>alert(1)</script>]]></description>
    <item>
      <title>Episode 1</title>
      <guid>ep-guid-1</guid>
      <itunes:duration>15:30</itunes:duration>
      <enclosure url="https://example.com/ep1.mp3" type="audio/mpeg" />
    </item>
  </channel>
</rss>"""
    parsed = parse_rss_feed(rss_xml)
    assert parsed.title == "RELAX Tech Cast"
    assert parsed.author == "RELAX"
    assert "<script>" not in parsed.description
    assert len(parsed.episodes) == 1
    assert parsed.episodes[0].duration_ms == 930000

    opml_xml = """<opml version="2.0"><body><outline text="Show A" xmlUrl="https://example.com/feed.xml"/></body></opml>"""
    imp = client.post("/api/v1/podcasts/opml/import", json={"opmlXml": opml_xml})
    assert imp.status_code == 200
    assert imp.json()["count"] == 1

    exp = client.get("/api/v1/podcasts/opml/export")
    assert exp.status_code == 200
    assert "<opml" in exp.json()["opmlXml"]


def test_audiobook_library_progress_and_bookmarks() -> None:
    book = client.post(
        "/api/v1/audiobooks/library",
        json={
            "title": "Meditations",
            "author": "Marcus Aurelius",
            "sourceType": "local",
            "chapters": [
                {"title": "Book 1", "index": 0, "startMs": 0, "durationMs": 120000, "sourceUri": "b1.mp3"},
                {"title": "Book 2", "index": 1, "startMs": 120000, "durationMs": 180000, "sourceUri": "b2.mp3"},
            ],
        },
    )
    assert book.status_code == 200
    assert book.json()["chapterCount"] == 2

    prog = client.put(
        "/api/v1/spoken-audio/progress",
        json={
            "contentId": "ep-prog-1",
            "contentType": "podcast_episode",
            "title": "Episode One",
            "positionMs": 45000,
            "durationMs": 300000,
            "completed": False,
        },
    )
    assert prog.status_code == 200

    cont = client.get("/api/v1/spoken-audio/continue-listening")
    assert cont.status_code == 200
    assert any(c["contentId"] == "ep-prog-1" for c in cont.json())

    bm = client.post(
        "/api/v1/spoken-audio/bookmarks",
        json={
            "contentId": "ep-prog-1",
            "positionMs": 45000,
            "title": "Important Point",
        },
    )
    assert bm.status_code == 200
    bms = client.get("/api/v1/spoken-audio/bookmarks/ep-prog-1")
    assert bms.status_code == 200
    assert len(bms.json()) >= 1
