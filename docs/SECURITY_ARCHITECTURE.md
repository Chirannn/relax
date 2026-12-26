# RELAX — Security Architecture

## Password Hashing
- Passwords are hashed with **Argon2id** via `argon2-cffi` (`PasswordHasher()`), generating unique per-password salts and storing `$argon2id$` encoded hashes.

## Session & Token Security
- Session tokens and one-time verification/reset tokens are generated using `secrets.token_urlsafe` and stored as **SHA-256 hashes** (`hash_token`) in PostgreSQL/SQLite.
- Web clients use `HttpOnly`, `SameSite=Lax` cookies (`relax_session`) alongside in-memory Bearer token support in `RelaxApiClient` (no plaintext tokens persisted in `localStorage`).

## Rate Limiting & Audit Logging
- `SlidingWindowRateLimiter` (`backend/app/modules/security/service.py`) throttles repeated authentication attempts (`429 Too Many Requests` after threshold).
- `SecurityEventModel` records non-sensitive security events (`register`, `login_success`, `login_failed`, `password_changed`, `password_reset`, `sessions_revoked`, `account_deleted`).

## Authorization Enforcement
- Playlist endpoints in `backend/app/api/v1/library.py` enforce ownership and collaborator roles (`owner`, `editor`, `viewer`) via `_can_read_playlist` and `_can_edit_playlist`, returning `403 Forbidden` on unauthorized cross-user access.
- Share links (`POST /api/v1/playlists/{id}/share`, `DELETE /api/v1/playlists/{id}/share`) and collaborator management (`POST /api/v1/playlists/{id}/collaborators`, `DELETE /api/v1/playlists/{id}/collaborators/{member_id}`) are restricted to playlist owners.
