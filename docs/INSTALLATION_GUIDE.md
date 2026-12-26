# RELAX v1.0.0 — Installation Guide

## Web / PWA (Verified)
- Serve `release/v1.0.0/web/` (or `apps/web/dist/`) behind HTTPS or run `npm run preview --workspace=@relax/web`.
- Installable as a standalone PWA via `manifest.webmanifest` and `sw.js`.

## Desktop (Tauri 2 — Windows / Linux / macOS)
- Build locally with Rust/Cargo + Tauri CLI (`npm run tauri:build --workspace=@relax/desktop`) or via `.github/workflows/release.yml`.
- Native binary builds were not generated on the local workstation (`rustc`/`cargo` not installed).

## Mobile (Capacitor — Android / iOS)
- Sync web assets (`npx cap sync` in `apps/mobile/`) and build via Android Studio / Gradle or Xcode.
- Native mobile binaries were not generated locally (`javac`/`gradle`/`adb`/Xcode not installed).
