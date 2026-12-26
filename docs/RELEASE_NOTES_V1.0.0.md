# RELAX v1.0.0 — Release Notes

**Release Title:** RELAX v1.0.0 — Official Release  
**Tagline:** Music. Without distractions.

## Highlights
- Complete 20-phase modular architecture across Web, FastAPI backend, Tauri 2 desktop configuration, and Capacitor mobile configuration.
- Strict monochrome black-and-white design system (`#000000` / `#FFFFFF` / neutral grays).
- Offline-first local music, playlists, lyrics, recommendations, podcasts, audiobooks, SHA-256 verified downloads, and RELAX Connect cross-device handoff.
- Production hardening: route-level `React.lazy` code splitting (`387.80 kB` main chunk), production `SECRET_KEY` startup guard, HTTP security headers, and 0 production npm vulnerabilities.

## Known Limitations
- Native desktop (`.exe`/`.msi`/`.AppImage`/`.dmg`) and mobile (`.apk`/`.aab`/`.ipa`) installers require Rust, Android SDK, and Xcode toolchains not present on the local build host.
