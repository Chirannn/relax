# RELAX — Account Management

## User Profiles
- `GET /api/v1/users/me` returns the authenticated user's account and profile metadata.
- `PATCH /api/v1/users/me/profile` updates display name, optional username, bio, preferred language/region, and profile visibility (`private` or `public`).

## Session & Device Management
- `GET /api/v1/auth/sessions` lists active and revoked sessions with device name, platform, last activity, and current-session indicator.
- `POST /api/v1/auth/sessions/revoke` revokes a specific session or all sessions (`revokeAll: true`).
- `GET /api/v1/users/me/devices` and `DELETE /api/v1/users/me/devices/{device_id}` allow users to inspect and remove registered devices.

## Data Export & Account Deletion
- `GET /api/v1/users/me/export` exports the user's profile, privacy settings, devices, playlists, and liked tracks as JSON without exposing password hashes or session token hashes.
- `POST /api/v1/users/me/delete` requires password re-entry and explicit confirmation, deleting the user account, sessions, profile, and server-stored playlists while leaving local device audio files untouched.

## Settings UI
- `apps/web/src/components/settings/AccountSettingsSection.tsx` integrates profile editing, password updates, active session revocation, device removal, JSON export, and account deletion into the `Settings` page.
