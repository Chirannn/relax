# Native Bridge Security & Permissions

## Tauri 2 (`apps/desktop/src-tauri/`)
- Capabilities (`capabilities/default.json`) are strictly scoped to `core:default`, `core:window:*`, and `core:event:default`.
- Unrestricted shell execution and arbitrary filesystem access are NOT enabled.
- CSP (`tauri.conf.json`) restricts origins to `'self'`, local backend (`127.0.0.1:8000`), and HTTPS media/image sources.

## Capacitor (`apps/mobile/`)
- `capacitor.config.ts` restricts `allowNavigation` to `localhost` and `127.0.0.1`.
- `AndroidManifest.xml` requests only `INTERNET`, `WAKE_LOCK`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, and `POST_NOTIFICATIONS`. Contacts, camera, microphone, and precise location are never requested.
- `Info.plist` configures `UIBackgroundModes` (`audio`) and `relax` URL scheme without unrelated privacy usage descriptions.
