from __future__ import annotations

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "sqlite:///./gtm.db"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-sonnet-20241022"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    hubspot_access_token: str = ""
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"
    request_timeout_seconds: float = 10.0
    max_job_retries: int = 3

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_claude_configured(self) -> bool:
        return bool(self.anthropic_api_key.strip())

    @property
    def is_gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip())

    @property
    def active_ai_provider(self) -> str:
        if self.is_claude_configured:
            return "anthropic"
        if self.is_gemini_configured:
            return "gemini"
        return "demo"

    @property
    def active_ai_model(self) -> str:
        if self.is_claude_configured:
            return self.anthropic_model
        if self.is_gemini_configured:
            return self.gemini_model
        return "demo-rule-engine"

    @property
    def is_hubspot_configured(self) -> bool:
        return bool(self.hubspot_access_token.strip())

    @property
    def database_kind(self) -> str:
        return "postgresql" if self.database_url.startswith("postgres") else "sqlite"


@lru_cache
def get_settings() -> Settings:
    return Settings()
