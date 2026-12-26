# RELAX — Offline Storage Management

- Managed downloads are stored in IndexedDB (`relax-offline-media`), separate from user-owned local files and browser `localStorage`.
- `StorageBudgetGuard` enforces configurable budgets (`500 MB`–`10 GB` or unlimited).
- `Remove All Managed Downloads` never deletes user-owned local music or audiobooks.
