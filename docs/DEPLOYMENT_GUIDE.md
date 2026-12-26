# RELAX v1.0.0 — Deployment Guide

## Production Docker Compose
1. Copy `.env.example` to `.env` and set strong values for `SECRET_KEY`, `POSTGRES_PASSWORD`, and `CORS_ORIGINS`.
2. Start services:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml up -d --build
   ```
3. Run database migrations inside the backend container:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml exec backend alembic upgrade head
   ```

## Architecture
Client Apps → Nginx Reverse Proxy (`80`/`443`) → FastAPI Backend (`8000`) → PostgreSQL (`5432`, internal) + Redis (`6379`, internal).
Local music playback remains 100% client-side and never routes user-owned audio through cloud servers.
