# RELAX — Entity Resolution & Metadata Enrichment

- **Entity Deduplication (`deduplicateRankedTracks`):** Uses ISRC or normalized `(title, artist)` combined with version signature (`live`, `remix`, `acoustic`, `remastered`, `instrumental`, `cover`) so distinct versions are never wrongly merged.
- **Metadata Enrichment (`/api/v1/metadata/enrich`):** Queries MusicBrainz & Cover Art Archive with `User-Agent: RELAX/0.1.0` and confidence scoring; never uploads local paths or treats MusicBrainz as a streaming source.
