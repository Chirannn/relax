import ipaddress
import re
import socket
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from urllib.parse import urlparse

MAX_XML_BYTES = 2 * 1024 * 1024
ITUNES_NS = "http://www.itunes.com/dtds/podcast-1.0.dtd"
TAG_RE = re.compile(r"<[^>]+>")


def strip_html(text: str | None) -> str:
    if not text:
        return ""
    return TAG_RE.sub("", text).strip()


def parse_itunes_duration_ms(raw: str | None) -> int:
    if not raw:
        return 0
    clean = raw.strip()
    if clean.isdigit():
        return int(clean) * 1000
    parts = [int(p) for p in clean.split(":") if p.isdigit()]
    if len(parts) == 3:
        return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000
    if len(parts) == 2:
        return (parts[0] * 60 + parts[1]) * 1000
    return 0


def validate_public_http_url(url: str) -> str:
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("Only valid http:// or https:// URLs are permitted.")
    host = parsed.hostname.lower()
    if host in ("localhost", "localhost.localdomain"):
        raise ValueError("Access to internal hostnames is blocked.")

    try:
        ip_obj = ipaddress.ip_address(host)
        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
        ):
            raise ValueError("Access to private or loopback IP addresses is blocked.")
        return url.strip()
    except ValueError as exc:
        if "blocked" in str(exc):
            raise

    try:
        infos = socket.getaddrinfo(host, None)
    except OSError as exc:
        raise ValueError(f"Unable to resolve host: {host}") from exc

    for info in infos:
        addr_str = info[4][0]
        ip_obj = ipaddress.ip_address(addr_str)
        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
        ):
            raise ValueError("Resolved IP address is private or loopback and is blocked.")

    return url.strip()


def safe_parse_xml(xml_text: str) -> ET.Element:
    if len(xml_text.encode("utf-8", errors="ignore")) > MAX_XML_BYTES:
        raise ValueError("XML feed exceeds maximum permitted size (2 MB).")
    upper = xml_text[:4096].upper()
    if "<!DOCTYPE" in upper or "<!ENTITY" in upper:
        raise ValueError("XML DOCTYPE and ENTITY declarations are prohibited.")
    return ET.fromstring(xml_text)


@dataclass
class ParsedEpisode:
    guid: str
    title: str
    description: str
    published_at: str | None
    duration_ms: int
    audio_url: str
    artwork_url: str | None
    explicit: bool


@dataclass
class ParsedPodcastFeed:
    title: str
    author: str | None
    description: str
    language: str | None
    artwork_url: str | None
    categories: list[str]
    explicit: bool
    episodes: list[ParsedEpisode]


def parse_rss_feed(xml_text: str) -> ParsedPodcastFeed:
    root = safe_parse_xml(xml_text)
    channel = root.find("channel")
    if channel is None:
        raise ValueError("Invalid RSS 2.0 feed: missing <channel> element.")

    title = (channel.findtext("title") or "Untitled Podcast").strip()
    description = strip_html(channel.findtext("description"))
    language = (channel.findtext("language") or "").strip() or None
    author = (
        channel.findtext(f"{{{ITUNES_NS}}}author")
        or channel.findtext("managingEditor")
        or ""
    ).strip() or None

    artwork_url: str | None = None
    itunes_img = channel.find(f"{{{ITUNES_NS}}}image")
    if itunes_img is not None and itunes_img.attrib.get("href"):
        artwork_url = itunes_img.attrib["href"].strip()
    else:
        img_url = channel.findtext("image/url")
        if img_url:
            artwork_url = img_url.strip()

    explicit_raw = (channel.findtext(f"{{{ITUNES_NS}}}explicit") or "").strip().lower()
    explicit = explicit_raw in ("yes", "true", "1", "explicit")

    categories: list[str] = []
    for cat in channel.findall(f"{{{ITUNES_NS}}}category"):
        name = cat.attrib.get("text")
        if name:
            categories.append(name.strip())

    episodes: list[ParsedEpisode] = []
    for idx, item in enumerate(channel.findall("item")):
        enc = item.find("enclosure")
        if enc is None or not enc.attrib.get("url"):
            continue
        audio_url = enc.attrib["url"].strip()
        ep_title = (item.findtext("title") or f"Episode {idx + 1}").strip()
        guid = (item.findtext("guid") or audio_url).strip()
        ep_desc = strip_html(item.findtext("description"))
        pub_date = (item.findtext("pubDate") or "").strip() or None
        dur_ms = parse_itunes_duration_ms(item.findtext(f"{{{ITUNES_NS}}}duration"))
        ep_img_el = item.find(f"{{{ITUNES_NS}}}image")
        ep_img = ep_img_el.attrib.get("href") if ep_img_el is not None else artwork_url
        ep_exp = (item.findtext(f"{{{ITUNES_NS}}}explicit") or "").strip().lower() in (
            "yes",
            "true",
            "1",
        )
        episodes.append(
            ParsedEpisode(
                guid=guid,
                title=ep_title,
                description=ep_desc,
                published_at=pub_date,
                duration_ms=dur_ms,
                audio_url=audio_url,
                artwork_url=ep_img,
                explicit=ep_exp,
            )
        )

    return ParsedPodcastFeed(
        title=title,
        author=author,
        description=description,
        language=language,
        artwork_url=artwork_url,
        categories=categories,
        explicit=explicit,
        episodes=episodes,
    )


def parse_opml(xml_text: str) -> list[dict[str, str]]:
    root = safe_parse_xml(xml_text)
    feeds: list[dict[str, str]] = []
    for outline in root.findall(".//outline"):
        xml_url = outline.attrib.get("xmlUrl") or outline.attrib.get("xmlurl")
        if xml_url:
            feeds.append(
                {
                    "title": (outline.attrib.get("title") or outline.attrib.get("text") or "Podcast").strip(),
                    "feedUrl": xml_url.strip(),
                }
            )
    return feeds


def export_opml(subscriptions: list[tuple[str, str]]) -> str:
    opml = ET.Element("opml", version="2.0")
    head = ET.SubElement(opml, "head")
    ET.SubElement(head, "title").text = "RELAX Podcast Subscriptions"
    body = ET.SubElement(opml, "body")
    for title, feed_url in subscriptions:
        ET.SubElement(
            body,
            "outline",
            type="rss",
            text=title,
            title=title,
            xmlUrl=feed_url,
        )
    return ET.tostring(opml, encoding="unicode")
