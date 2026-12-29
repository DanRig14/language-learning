"""Application configuration loaded from environment variables."""

from __future__ import annotations

from urllib.parse import urlparse

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the FastAPI backend."""

    environment: str = "development"
    database_url: str = "postgresql+psycopg://danielr@127.0.0.1:5432/japanese_learning"
    secret_key: str = "dev-secret-key-change-in-production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    audio_cache_dir: str | None = None
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_contact_email: str = "mailto:notifications@tulumi.app"
    push_scheduler_enabled: bool = True
    push_scheduler_interval_seconds: int = 300
    push_cron_secret: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() == "production"

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            origin.strip().rstrip("/")
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]

    @property
    def sqlalchemy_database_url(self) -> str:
        """Normalize Postgres URLs for psycopg3 and enforce SSL for remote hosts (e.g. Supabase)."""
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            url = "postgresql+psycopg://" + url[len("postgres://") :]
        elif url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://") :]

        parsed = urlparse(url)
        host = (parsed.hostname or "").lower()
        is_local = host in ("", "localhost", "127.0.0.1", "::1")
        if not is_local and "sslmode=" not in url.lower():
            sep = "&" if "?" in url else "?"
            url = f"{url}{sep}sslmode=require"
        return url


settings = Settings()
