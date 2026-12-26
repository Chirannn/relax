# RELAX — Blocking & Moderation

- **Blocking**: `/api/v1/social/block/{target_user_id}` enforces bidirectional relationship removal, blocks follows/friend requests/room joins, and excludes blocked users from search.
- **Moderation**: `/api/v1/social/reports` records `UserReportModel` entries (`pending_review`) without automated unverified punishment.
