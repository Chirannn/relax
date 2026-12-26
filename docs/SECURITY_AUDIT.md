# Security Audit & Threat Model Summary (Phase 19)

- **Authentication & Sessions**: Argon2id password hashing, SHA-256 hashed session/verification/reset/pairing tokens, HttpOnly cookie + Bearer token support, rate limiting, and session revocation on password reset.
- **Production Secret Guard**: `Settings.validate_production_security()` rejects default/placeholder `SECRET_KEY` values when `APP_ENV=production`.
- **HTTP Security Headers**: Middleware sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin`.
- **SSRF & XXE**: Podcast RSS ingestion blocks private/loopback/link-local hosts and disables external XML entities.
- **Native Bridges**: Tauri capabilities omit unrestricted shell/fs; Capacitor restricts `allowNavigation` to `localhost`/`127.0.0.1`; `DeepLinkValidator` rejects credentialed URLs and query tokens.
- **Secret Hygiene**: `.env.example` contains placeholders only; `SyncDiagnostics` redacts bearer tokens, query tokens, and local user paths.
