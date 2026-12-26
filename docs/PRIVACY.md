# RELAX — Privacy Architecture

## Guest Mode & Local-First Guarantee
- RELAX never requires an account to import, index, search, or play local music files.
- Local audio files remain on the user's device and are never uploaded to RELAX servers.

## Privacy Controls
- `GET /api/v1/users/me/privacy` and `PUT /api/v1/users/me/privacy` allow authenticated users to configure:
  - `profileVisibility` (`private` | `public`)
  - `playlistDefaultVisibility` (`private` | `public`)
  - `recordListeningHistory` (boolean)
  - `recordSearchHistory` (boolean)
- Managed in the `Privacy` tab of `SettingsPage` (`PrivacySettingsSection`).

## Data Minimization
- Registration requires only display name, email address, password, and terms acceptance.
- Data exports (`GET /api/v1/users/me/export`) exclude internal password hashes and session/reset token hashes.
