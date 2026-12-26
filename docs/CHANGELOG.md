# Changelog

## [1.1.0-youtube-zero-cost] - 2026-12-26 — Zero-Cost YouTube Music Integration
- Added Zero-Credential Mode to `YouTubeProvider` (`parse_youtube_url`, `import_url` via official YouTube oEmbed + playlist `videoseries` embed, and `fetch_channel_atom_feed` via official public Atom XML feeds).
- Added `POST /api/v1/youtube/import` and `GET /api/v1/youtube/channel-feed`, plus `zeroCredentialMode` status reporting.
- Updated `YouTubeEmbedPlayer.tsx` for playlist embeds and `SearchPage.tsx` with an inline **Play YouTube URL** importer and direct **YouTube Music** / **YouTube** search links.
- Evaluated `ytmusicapi` and `YouTube.js` in `docs/YOUTUBE_ALTERNATIVES_EVALUATION.md` and added tests in `test_youtube.py` and `youtube.test.tsx`.

## [1.1.0-migration] - 2026-12-25 — Spotify & YouTube Music Provider Migration
- Removed `audius`, `internet_archive`, `jamendo`, and `apple_music` placeholder from `ProviderRegistryService` and `DiscoveryService`.
- Implemented official YouTube Data API v3 adapter (`backend/app/integrations/music_providers/youtube.py`, `backend/app/api/v1/youtube.py`) with official channel prioritization, ISO8601 duration parsing, version classification, and quota handling.
- Added `YouTubeEmbedPlayer.tsx` in `FullPlayerModal.tsx` for official YouTube IFrame playback and `Open in Spotify` links.
- Updated `test_streaming.py`, `test_discovery.py`, and added `test_youtube.py` and `youtube.test.tsx`.

## [1.1.0] - 2026-12-25 — Spotify Catalogue Expansion & Automatic New Releases
- Replaced the static Spotify placeholder in `ProviderRegistryService` with `SpotifyProvider` (`backend/app/integrations/music_providers/spotify.py`) and `backend/app/api/v1/spotify.py`.
- Added Spotify OAuth 2.0 PKCE (`/oauth/start`, `/callback`, `/refresh`, `/disconnect`), paginated search (`offset`, `total`, `hasMore`), dynamic `/new-releases` with rate-limit-aware 300s cache and edition classification, `/followed-releases`, `/artists/{id}/discography`, and `/albums/{id}/tracks`.
- Added `offset` pagination to `/api/v1/streaming/search`, created `useSpotifyStore.ts`, and wired Spotify New Releases, Market selector, PKCE Connect button, and paginated Search Results into `ExplorePage.tsx`, `SettingsPage.tsx`, and `SearchPage.tsx`.
- Added mocked integration tests in `backend/tests/test_spotify.py` and UI/store tests in `apps/web/src/test/spotify.test.tsx`, plus `docs/SPOTIFY_INTEGRATION.md`.

## [1.0.0] - 2026-12-25 — Phase 20: Production Deployment, Packaging & Official Release v1.0.0
- Synchronized version `1.0.0` across `package.json`, `apps/web`, `apps/desktop` (`Cargo.toml`, `tauri.conf.json`), `apps/mobile` (`Info.plist`), and `backend` (`pyproject.toml`, `config.py`).
- Added monochrome PWA assets (`manifest.webmanifest`, `relax-icon.svg`, `sw.js`) and updated `apps/web/index.html`.
- Added production containerization (`infra/docker/Dockerfile.backend`, `Dockerfile.web`, `nginx.conf`, `docker-compose.prod.yml`) and GitHub Actions workflows (`.github/workflows/ci.yml`, `release.yml`).
- Packaged Web v1.0.0 release artifact in `release/v1.0.0/web/` with SHA-256 `CHECKSUMS.sha256` and finalized repository & release documentation (`README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `DEPLOYMENT_GUIDE.md`, `INSTALLATION_GUIDE.md`, `USER_GUIDE.md`, `RELEASE_NOTES_V1.0.0.md`, `FINAL_PROJECT_REPORT.md`).

## [0.19.0] - 2026-12-25 — Phase 19: Comprehensive Testing, Optimization & System Hardening
- Hardened `backend/app/core/config.py` with `validate_production_security()` (fail-fast if `APP_ENV=production` uses default `SECRET_KEY`).
- Added HTTP security headers middleware (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) in `backend/app/main.py`.
- Implemented route-level `React.lazy` + `Suspense` code-splitting in `apps/web/src/App.tsx` to eliminate the `> 500 kB` main bundle warning.
- Added Phase 19 regression tests (`backend/tests/test_hardening.py`, `apps/web/src/test/hardening.test.tsx`) and audit/readiness docs (`SYSTEM_INVENTORY.md`, `DEFECT_REGISTER.md`, `SECURITY_AUDIT.md`, `DEPENDENCY_AUDIT.md`, `PERFORMANCE_BENCHMARKS.md`, `RELEASE_READINESS.md`, `KNOWN_LIMITATIONS.md`).

## [0.18.0] - 2026-12-25 — Phase 18: Native Platform Integration & System-Level Experience
- Created `packages/platform-core/` (`PlatformDetectionService`, `PlatformCapabilityManager`, `AudioFocusManager`, `AudioRouteManager`, `ApplicationLifecycleManager`, `CrashRecoveryManager`, `DeepLinkValidator`, `PermissionManager`, `SecureStorageManager`, `PlatformEventBus`).
- Configured Tauri 2 desktop shell (`apps/desktop/src-tauri/` with scoped capabilities, CSP, system tray, and close-to-tray) and Capacitor mobile shell (`apps/mobile/` with Android `RelaxMediaPlugin.kt`, `AndroidManifest.xml`, and iOS `RelaxMediaPlugin.swift`, `Info.plist`).
- Created `usePlatformStore.ts`, extended `useMediaSession.ts` and `useKeyboardShortcuts.ts`, and added the `Platform & Native` section to `SettingsPage.tsx`.
- Added 3 tests in `packages/platform-core/src/test/platformCore.test.ts`, 2 tests in `apps/web/src/test/platform.test.tsx`, and Phase 18 documentation.

## [0.17.0] - 2026-12-25 — Phase 17: Intelligent Cross-Device Synchronization & RELAX Connect
- Created `packages/sync-core/` (`OfflineOutboxManager`, `ConflictResolver`, `HandoffStateMachine`, `SyncDiagnostics`).
- Created `backend/app/modules/sync/` (`models.py`, `realtime.py`) and `backend/app/api/v1/sync.py` (`/sync/*`, `/connect/*`, authenticated WebSocket `/connect/ws`) with Alembic migration `7cd426745faf`.
- Extended `@relax/api-client`, created `useSyncStore.ts` and `ConnectPage.tsx`, and wired `/connect` into `App.tsx`, `AppShell.tsx`, and `PlayerBar.tsx`.
- Added 4 tests in `packages/sync-core/src/test/syncCore.test.ts`, 3 backend tests in `backend/tests/test_sync.py`, 1 UI test in `apps/web/src/test/connect.test.tsx`, and 8 Phase 17 docs.

## [0.16.0] - 2026-12-25 — Phase 16: Offline Playback & Intelligent Download Management
- Created `packages/offline-core/` (`DownloadStateMachine`, `DownloadQueueManager`, `IntegrityVerifier`, `IndexedDbOfflineBlobStore`, `StorageBudgetGuard`, `OfflineLicenseManager`).
- Created `backend/app/modules/downloads/models.py` and `backend/app/api/v1/downloads.py` (`/capabilities`, `/authorize`, `/manifests`, `/preferences`, `/status`) with Alembic migration `744752127a5c`.
- Extended `@relax/api-client`, created `useOfflineStore.ts` (with `ManagedOfflineResolverAdapter` registered on `playbackController.resolver`) and `DownloadsPage.tsx`, and wired `/downloads` into `App.tsx`, `AppShell.tsx`, and `PodcastsPage.tsx`.
- Added 3 tests in `packages/offline-core/src/test/offlineCore.test.ts`, 2 backend tests in `backend/tests/test_downloads.py`, 1 UI test in `apps/web/src/test/offline.test.tsx`, and 7 Phase 16 docs.

## [0.15.0] - 2026-12-25 — Phase 15: Podcasts, Audiobooks & Spoken Audio Engine
- Created `packages/spoken-audio-core/` (`SleepTimerManager`, `ChapterManager` with natural filename sorting, `ProgressAndBookmarkManager`).
- Created `backend/app/modules/podcasts/` (`rss.py` with SSRF & XXE/XML-expansion protections, `models.py`) and `backend/app/api/v1/spoken_audio.py` (`/podcasts/*`, `/audiobooks/*`, `/spoken-audio/*`) with Alembic migration `c8f0bfeac9f9`.
- Extended `@relax/api-client`, created `useSpokenAudioStore.ts`, `PodcastsPage.tsx`, `AudiobooksPage.tsx`, and added `-15s`/`+30s` skip, `Bookmark`, and `Sleep Timer` controls to `FullPlayerModal.tsx`.
- Added 2 tests in `packages/spoken-audio-core/src/test/spokenAudioCore.test.ts`, 3 backend tests in `backend/tests/test_spoken_audio.py`, 2 UI tests in `apps/web/src/test/spokenAudio.test.tsx`, and 7 Phase 15 docs.

## [0.14.0] - 2026-12-25 — Phase 14: Social & Collaborative Music Experience
- Created `packages/social-core/` (`SessionSyncEngine`, `ShareLinkResolver`).
- Created `backend/app/modules/social/` (`models.py`, `realtime.py`) and `backend/app/api/v1/social.py` (user discovery, follow/unfollow, friend requests, blocking, moderation reports, music sharing, notifications, social privacy, RELAX Together listening rooms + authenticated WebSocket `/ws/rooms/{room_id}`) with Alembic migration `889d0f232f8c`.
- Extended `@relax/api-client`, created `useSocialStore.ts` and `SocialPage.tsx`, and wired `/social` into `App.tsx` and `AppShell.tsx`.
- Added 2 tests in `packages/social-core/src/test/socialCore.test.ts`, 2 backend tests in `backend/tests/test_social.py`, 2 UI tests in `apps/web/src/test/social.test.tsx`, and 12 Phase 14 docs.

## [0.13.0] - 2026-12-25 — Phase 13: Intelligent Music Recommendation Engine
- Created `packages/recommendation-engine/` (`BehaviorAnalyzer`, `ContentBasedEngine`, `HybridRanker`, `MixAndRadioGenerator`, `RecommendationEvaluator`).
- Created `backend/app/modules/recommendations/` (`models.py`, `service.py`) and `backend/app/api/v1/recommendations.py` with Alembic migration `8d2e2085c0c7`.
- Extended `@relax/api-client`, created `useRecommendationStore.ts` (offline + online recommendations, Intelligent Autoplay, Taste Profile), and integrated `Your Daily Mixes`, `Made for You`, `Discover This Week`, and Taste Profile controls into `HomePage.tsx` and `SettingsPage.tsx`.
- Added 5 tests in `packages/recommendation-engine/src/test/recommendationEngine.test.ts` (including 10k-track benchmark), 2 backend tests in `backend/tests/test_recommendations.py`, 1 UI/store test in `apps/web/src/test/recommendations.test.tsx`, and 11 Phase 13 docs.

## [0.12.0] - 2026-12-25 — Phase 12: Intelligent Lyrics & Synchronization Engine
- Created `packages/lyrics-engine/` (`LrcParser`, `LyricsSyncEngine`, `LyricsMatcher`, `LyricsCapabilityManager`) supporting LRC, Enhanced LRC word-level sync, WebVTT, plain text, binary-search synchronization, and confidence scoring.
- Created `backend/app/modules/lyrics/` (`models.py`, `providers.py`) and `backend/app/api/v1/lyrics.py` with LRCLIB integration and Alembic migration `0e5dce622c47`.
- Extended `@relax/api-client`, created `useLyricsStore.ts`, `LyricsPanel.tsx`, `LyricsEditorModal.tsx`, and `LyricsDrawerAndModal.tsx`, and wired Lyrics controls into `PlayerBar.tsx`, `FullPlayerModal.tsx`, and `AppShell.tsx`.
- Added 5 tests in `packages/lyrics-engine/src/test/lyricsEngine.test.ts`, 3 backend tests in `backend/tests/test_lyrics.py`, 1 UI test in `apps/web/src/test/lyrics.test.tsx`, and 10 Phase 12 docs.

## [0.11.0] - 2026-12-25 — Phase 11: Advanced Audio Engine & Sound Enhancements
- Extended `@relax/shared-types` and `AudioEventEmitter` with DSP, equalizer, normalization, crossfade, playback speed, output device, capability, diagnostics, and profile contracts.
- Implemented `DspPipeline`, `EqualizerPresets` (20 built-in presets + JSON import/export), `NormalizationEngine`, `CrossfadeManager`, `AudioCapabilityManager`, `AudioOutputManager`, `AudioVisualizerEngine`, and `AudioProfileManager` in `@relax/audio-engine`.
- Integrated Web Audio DSP, playback speed, output device routing, and diagnostics into `Html5AudioAdapter` and `AudioEngineService`.
- Created `useAudioEnhancementsStore.ts`, `EqualizerPanel.tsx`, `VisualizerCanvas.tsx`, and `AudioSettingsSection.tsx`, and integrated them into `SettingsPage.tsx` and `FullPlayerModal.tsx`.
- Added 5 DSP/signal tests (`packages/audio-engine/src/test/dspPipeline.test.ts`), 2 UI/store tests (`apps/web/src/test/audioEnhancements.test.tsx`), and 12 Phase 11 documentation files.

## [0.10.0] - 2026-12-25 — Phase 10: User Accounts, Authentication & Security
- Added `backend/app/modules/auth/` (`models.py`, `dependencies.py`), `backend/app/modules/security/service.py` (Argon2id, SHA-256 token hashing, sliding-window rate limiter, security event logging), and Alembic migration `da87001b2a84`.
- Added `backend/app/api/v1/auth.py` and `backend/app/api/v1/users.py` for registration, login, refresh, logout, password recovery/change, sessions, devices, privacy settings, JSON data export, and account deletion.
- Enforced playlist ownership, sharing links (`/playlists/shared/{share_token}`), and collaborator roles in `backend/app/api/v1/library.py`.
- Extended `packages/api-client/src/index.ts`, created `useAuthStore.ts`, `AuthPage.tsx`, and `AccountSettingsSection.tsx` (`Account` & `Privacy` tabs in `SettingsPage.tsx`) while preserving offline Guest Mode.
- Added 6 backend tests (`backend/tests/test_auth.py`) and 2 frontend tests (`apps/web/src/test/auth.test.tsx`), plus Phase 10 documentation.

## [0.9.0] - 2026-12-25 — Phase 09: Global Search & Metadata Engine
- Created `apps/web/src/services/searchEngine.ts` (structured syntax parser, intent detection, Damerau-Levenshtein typo correction, Tamil/Hindi/alias matching, relevance ranking, entity version deduplication, autocomplete).
- Created `backend/app/modules/search/` (`models.py`, `service.py`) and `backend/app/api/v1/search.py` (`/api/v1/search`, `/history`, `/status`, `/api/v1/metadata/enrich`) with Alembic migration `25b9cb347283`.
- Updated `catalogService.ts`, `SearchPage.tsx` (Top Result, Autocomplete dropdown, `"Did you mean?"`, Source filter, Private Search toggle), and `useKeyboardShortcuts.ts` (`Ctrl/Cmd + K`).
- Added 6 frontend tests (`apps/web/src/test/searchEngine.test.ts` including 10k-track benchmark) and 2 backend tests (`backend/tests/test_search.py`).
- Created `docs/GLOBAL_SEARCH.md`, `docs/SEARCH_RANKING.md`, `docs/MULTILINGUAL_SEARCH.md`, `docs/ENTITY_RESOLUTION.md`, and `docs/phases/PHASE_09_REPORT.md`.

## [0.8.0] - 2026-12-25 — Phase 08: Library & Playlist Management
- Implemented unified `useLibraryStore`, Smart Playlists, Custom Collections, M3U/CSV/JSON Import/Export, and Backend Library/Playlist API.
