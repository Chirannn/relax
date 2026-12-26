# RELAX — API Reference

Base URL: `/api/v1`

## Phase 01 Endpoints

### `GET /api/v1/health`
Returns application and database connectivity status.

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "app": "RELAX",
  "version": "0.1.0",
  "environment": "development",
  "database": "connected"
}
```
