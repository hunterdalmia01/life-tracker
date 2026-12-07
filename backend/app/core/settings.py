"""Application settings, loaded from environment variables (never hard-coded)."""

from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    app_name: str = "Life Tracker API"

    # Database. For Supabase use the pooler URL with the tracker_api role, e.g.
    # postgresql+asyncpg://tracker_api.<ref>:<password>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
    database_url: str = "sqlite+aiosqlite:///./dev.db"
    db_pool_size: int = 5

    # Supabase Auth. The API trusts only tokens issued by this project.
    supabase_url: str = ""  # https://<ref>.supabase.co
    supabase_jwt_secret: str = ""  # only for projects still on the legacy HS256 secret
    jwt_audience: str = "authenticated"

    # Comma-separated list of allowed browser origins (your Vercel URL, localhost for dev).
    cors_origins: str = "http://localhost:3000"

    # Abuse protection
    rate_limit_per_minute: int = 240
    write_rate_limit_per_minute: int = 90
    max_body_bytes: int = 600_000

    log_level: str = "INFO"

    @field_validator("supabase_url")
    @classmethod
    def _strip_slash(cls, v: str) -> str:
        return v.rstrip("/")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def jwt_issuer(self) -> str | None:
        return f"{self.supabase_url}/auth/v1" if self.supabase_url else None

    @property
    def jwks_url(self) -> str | None:
        return f"{self.supabase_url}/auth/v1/.well-known/jwks.json" if self.supabase_url else None

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    def validate_for_runtime(self) -> None:
        """Fail fast on unsafe production configuration."""
        if not self.is_production:
            return
        problems: list[str] = []
        if self.database_url.startswith("sqlite"):
            problems.append("DATABASE_URL must point to Postgres in production")
        if not self.supabase_url:
            problems.append("SUPABASE_URL is required in production")
        if any(o == "*" for o in self.cors_origin_list):
            problems.append("CORS_ORIGINS must not be '*' in production")
        if problems:
            raise RuntimeError("Unsafe configuration: " + "; ".join(problems))


@lru_cache
def get_settings() -> Settings:
    return Settings()
