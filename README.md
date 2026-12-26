# RELAX — Music. Without distractions.

**Version:** 1.0.0  
**Category:** Cross-platform music, podcast, and audiobook player

RELAX is a monochrome (`#000000` / `#FFFFFF` / neutral grays) music streaming, local playback, podcast, audiobook, and cross-device synchronization platform built with React, TypeScript, Vite, Tailwind CSS, FastAPI, SQLAlchemy, Alembic, Tauri 2, and Capacitor.

## Core Capabilities
- **Local Music & Guest Mode**: Works offline without an account or backend (`@relax/local-music`, IndexedDB, ID3v2/FLAC/WAV metadata extraction, duplicate detection, M3U/CSV/JSON playlists).
- **Authorized Online Streaming & Discovery**: Modular `@relax/provider-sdk` with Audius and Internet Archive live integrations, trending, charts, radio, and global search.
- **Audio Engine & DSP**: Single authoritative `PlaybackController`, Web Audio 10-band graphic EQ + 20 presets, LUFS normalization, crossfade, playback speed, and FFT visualizer.
- **Lyrics, Recommendations & Social**: LRC/Enhanced LRC/WebVTT sync + LRCLIB, hybrid local/online recommendations, user profiles, friend rooms (`RELAX Together`).
- **Podcasts, Audiobooks & Offline Downloads**: SSRF/XXE-safe RSS/OPML, chapter navigation, bookmarks, sleep timer, and SHA-256 verified downloads (`@relax/offline-core`).
- **RELAX Connect & Cross-Device Sync**: Offline outbox, conflict resolution with tombstones, single-use device pairing, playback handoff, and replay-protected remote commands (`@relax/sync-core`).

## Local Development
```bash
# Frontend & shared workspaces
npm install
npm run dev:web

# Backend (Python 3.11+)
cd backend
python -m venv .venv
.venv/Scripts/python -m pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload
```

## Documentation
See `docs/` for [INSTALLATION_GUIDE.md](docs/INSTALLATION_GUIDE.md), [USER_GUIDE.md](docs/USER_GUIDE.md), [DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md), [RELEASE_NOTES_V1.0.0.md](docs/RELEASE_NOTES_V1.0.0.md), and [KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).
