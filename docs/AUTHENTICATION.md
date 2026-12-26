# RELAX — Authentication Architecture

## Overview
RELAX uses a centralized authentication system built on FastAPI, SQLAlchemy, and Argon2id (`argon2-cffi`). Guest Mode remains fully supported for offline local music playback and device-local library management.

## Flows
- **Registration (`POST /api/v1/auth/register`)**: Validates email format, password length (`>= 8`), password confirmation, and terms acceptance. Stores Argon2id password hashes, initializes `UserProfileModel` and `UserPrivacySettingsModel`, registers the client device, and issues a session.
- **Login (`POST /api/v1/auth/login`)**: Verifies Argon2id hash, supports `rememberMe` (`session_ttl_hours` vs 24h), registers/updates the device, and issues an HttpOnly session cookie (`relax_session`) plus a Bearer token for API clients.
- **Session Refresh (`POST /api/v1/auth/refresh`)**: Rotates the session token hash and extends expiration.
- **Logout (`POST /api/v1/auth/logout`)**: Revokes the active session and clears the `relax_session` cookie.
- **Email Verification (`POST /api/v1/auth/verify-email`)**: Single-use SHA-256 hashed tokens with expiration. Live email delivery requires SMTP configuration (`SMTP_HOST`); when unconfigured, `emailDeliveryConfigured` is `false` and verification is not fabricated.
- **Password Recovery (`POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`)**: Returns a generic response to prevent account enumeration. Single-use reset tokens revoke all active sessions upon password reset.

## Frontend Integration
- `packages/api-client/src/index.ts`: Typed auth & user methods with `credentials: 'include'`.
- `apps/web/src/store/useAuthStore.ts`: Centralized Zustand store for `guest` / `authenticated` state, profile, sessions, and devices.
- `apps/web/src/pages/AuthPage.tsx`: Accessible monochrome Sign In, Create Account, and Password Recovery views with Guest Mode continuation.
