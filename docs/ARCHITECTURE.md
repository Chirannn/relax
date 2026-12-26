# RELAX — Architecture

## 1. Environment & Repository Assessment (Phase 01)
- **Repository:** Initialized as a greenfield git monorepo (`c:\Users\lucky\Desktop\relax`).
- **Available Runtimes:** Node.js `v20.18.0`, npm `10.8.2`, Python `3.13.15` (`py`), Git `2.46.2`.
- **Missing Local Infrastructure:** PostgreSQL, Redis, Docker, and Rust/Cargo (for Tauri 2) are not installed on the local PATH. Docker Compose configuration is provided in `infrastructure/docker/docker-compose.yml`, and the backend supports SQLite fallback for local development until PostgreSQL is provisioned.

## 2. Layered Monorepo Architecture

```
RELAX/
├── apps/
│   ├── web/        # React + TypeScript + Vite + Tailwind CSS + Zustand
│   ├── desktop/    # Tauri 2 (Phase 18)
│   └── mobile/     # Capacitor (Phase 18)
├── backend/        # FastAPI + Pydantic + SQLAlchemy + Alembic
├── packages/       # Shared workspace packages
│   ├── shared-types/
│   ├── design-system/
│   ├── ui/
│   ├── player-core/
│   ├── audio-engine/
│   ├── api-client/
│   ├── provider-sdk/
│   └── utilities/
└── infrastructure/
    └── docker/
```

## 3. Core Architectural Principles
1. **Unified Track & Playback Abstraction:** Local music (`sourceType: 'local'`) and online streaming (`sourceType: 'stream'`) implement the shared `Track` contract in `@relax/shared-types` and feed the same `@relax/audio-engine` and `@relax/player-core` interfaces.
2. **Strict Monochrome Identity:** All UI and artwork presentation adheres to `#000000` / `#101010` / `#191919` / `#292929` / `#FFFFFF` / `#A0A0A0` / `#686868`.
3. **Offline-First Local Playback:** Local files are never required to be uploaded to the backend.
4. **Provider-Independent Streaming:** Online providers implement `MusicProviderAdapter` in `@relax/provider-sdk`.
