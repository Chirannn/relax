# Sync Security

- All `/api/v1/sync/*` and `/api/v1/connect/*` endpoints require an authenticated session (`get_current_session`), and `/api/v1/connect/ws` validates `token_hash` and `revoked` status before accepting.
- Revoked devices (`is_authorized = False`) are immediately blocked from receiving remote commands (`403 Forbidden`) or playback handoffs (`403 Forbidden`).
- Remote commands include a unique `commandId` checked against `last_command_id` to prevent replay (`409 Conflict`).
- `SyncDiagnostics` (`sanitizeDiagnosticMessage`) redacts bearer tokens, query tokens, and local filesystem paths before logging or display.
