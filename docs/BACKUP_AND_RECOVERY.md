# Backup & Disaster Recovery

## PostgreSQL Backups
- Schedule daily logical backups (`pg_dump -Fc`) to encrypted off-host storage.
- Test restoration into an isolated staging database before relying on backups.

## Rollback Strategy
- Application rollbacks use pinned container tags; database rollbacks require explicit verification of Alembic downgrade compatibility (`alembic downgrade -1`) and a pre-migration snapshot.
- Local user libraries (IndexedDB / local SQLite) are never deleted during upgrades.
