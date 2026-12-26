# RELAX — Playlist Sharing & Collaboration

- **Sharing Contracts:** `PlaylistModel.visibility` (`private` | `unlisted` | `public`), `share_token`, `POST/DELETE /api/v1/playlists/{id}/share`.
- **Collaboration Contracts:** `CollaborativePlaylistMemberModel` with `owner`, `editor`, and `viewer` roles + `revision` optimistic concurrency.
- **Phase 10 Gate:** Multi-user public sharing and live multi-user collaboration are gated until Phase 10 user authentication is implemented.
