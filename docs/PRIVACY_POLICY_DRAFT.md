# Privacy Policy Draft (Requires Owner & Legal Review)

- **Local Audio**: User-owned local audio files and private filesystem paths remain on the user's device and are never uploaded to RELAX servers.
- **Account Data**: When creating an account, RELAX stores display name, email address, Argon2id password hash, and session metadata.
- **Listening & Search History**: Controlled by user privacy settings (`recordListeningHistory`, `recordSearchHistory`, `allowPersonalization`).
- **Data Export & Deletion**: Authenticated users can export or permanently delete their account data via `/api/v1/users/me/export` and `/api/v1/users/me`.
