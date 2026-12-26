# RELAX — RSS Feed Engine & Security

`backend/app/modules/podcasts/rss.py` parses RSS 2.0 + iTunes podcast namespaces (`itunes:author`, `itunes:duration`, `itunes:image`, `itunes:category`, `itunes:explicit`, `<enclosure>`).
- **SSRF Protection**: `validate_public_http_url()` blocks `localhost`, private, loopback, link-local, multicast, and reserved IPs and revalidates redirects.
- **XXE / XML Expansion Protection**: `safe_parse_xml()` rejects `<!DOCTYPE` and `<!ENTITY` declarations and enforces a `2 MB` size limit.
- **XSS Protection**: HTML tags are stripped from RSS descriptions.
