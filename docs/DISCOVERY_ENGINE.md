# RELAX — Discovery Engine (`backend/app/modules/discovery/`)

- **Feeds:** `Home` (`/api/v1/discovery/home`), `Explore` (`/api/v1/discovery/explore`), `Trending` (`/api/v1/discovery/trending`), `Genres`, `Moods`, `Languages`, and `Radio`.
- **Ranking (`rank_and_filter`):** Deterministic ordering by playability, metadata completeness, and artist diversity cap (max 3 tracks per artist per feed), respecting hidden tracks/artists and explicit content preferences.
- **Caching:** 5-minute TTL cache with manual refresh (`?refresh=true`).
