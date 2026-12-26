# RELAX — Database Architecture

## Engine & Migrations
- **ORM:** SQLAlchemy 2.0 (`backend/app/database/base.py`, `backend/app/database/session.py`)
- **Migrations:** Alembic (`backend/alembic.ini`, `backend/app/database/migrations/`)
- **Production Target:** PostgreSQL 16+ (`postgresql+psycopg://...`)
- **Local Dev Fallback:** SQLite (`sqlite:///./relax_dev.db`) when `DATABASE_URL` is not overridden.

## Planned Relational Models (Phases 05–17)
Users, UserProfiles, UserSessions, Devices, ProviderAccounts, Tracks, Artists, Albums, Genres, TrackArtists, AlbumTracks, Playlists, PlaylistTracks, CollaborativePlaylistMembers, UserLibrary, LikedTracks, FollowedArtists, ListeningHistory, PlaybackSessions, UserPreferences, UserFollows, Notifications, Lyrics, Podcasts, PodcastEpisodes, PodcastSubscriptions, Downloads, DeviceSyncState, SearchHistory, RecommendationFeedback.
