import os
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


def _default_database_url() -> str:
    raw = (
        os.environ.get("DATABASE_URL")
        or os.environ.get("POSTGRES_URL")
        or os.environ.get("POSTGRES_PRISMA_URL")
        or ""
    ).strip()
    if raw:
        if raw.startswith("postgres://"):
            return "postgresql+psycopg://" + raw[len("postgres://") :]
        if raw.startswith("postgresql://"):
            return "postgresql+psycopg://" + raw[len("postgresql://") :]
        return raw
    if os.environ.get("VERCEL") or os.environ.get("APP_ENV", "").lower() == "production":
        raise RuntimeError(
            "Production requires DATABASE_URL or POSTGRES_URL (PostgreSQL). "
            "Temporary /tmp SQLite fallback is disabled in production."
        )
    return "sqlite:///./relax_dev.db"


class Settings(BaseSettings):
    app_name: str = "RELAX"
    app_version: str = "1.1.0"
    app_env: str = "development"
    debug: bool = True
    secret_key: str = "dev-only-secret-key-change-in-production"
    api_v1_prefix: str = "/api/v1"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,https://relax-ten-orcin.vercel.app,https://localhost,capacitor://localhost"

    # PostgreSQL in production/Docker; SQLite fallback for local dev without Postgres
    database_url: str = _default_database_url()
    redis_url: str = "redis://localhost:6379/0"

    # Optional Online Streaming Provider Credentials (never hardcode secrets)
    spotify_client_id: str = ""
    spotify_client_secret: str = ""
    spotify_redirect_uri: str = "http://127.0.0.1:8000/settings"
    youtube_api_key: str = ""

    # Google Sign-In (OAuth 2.0 / OIDC — leave blank if unconfigured)
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = ""

    # Authentication & Email Delivery (Optional SMTP — leave blank if unconfigured)
    session_ttl_hours: int = 168
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""

    model_config = SettingsConfigDict(
        env_file="../.env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def validate_production_security(self) -> None:
        if self.app_env.lower() == "production" and (
            not self.secret_key
            or self.secret_key == "dev-only-secret-key-change-in-production"
            or self.secret_key == "change-me-to-a-secure-random-string-in-production"
        ):
            raise RuntimeError("SECRET_KEY must be set to a secure random value in production.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
