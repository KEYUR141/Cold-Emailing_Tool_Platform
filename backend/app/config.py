from urllib.parse import quote_plus
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Field-wise PostgreSQL credentials
    DB_HOST: str = "localhost"
    DB_PORT: int = 5432
    DB_NAME: str = "proofr_outreach"
    DB_USER: str = "postgres"
    DB_PASSWORD: str = ""

    # Optional full URL override (e.g. for cloud deployments)
    DATABASE_URL: str | None = None

    # App settings
    APP_ENV: str = "development"
    APP_PORT: int = 8000
    FRONTEND_URL: str = "http://localhost:5173"
    JWT_SECRET: str = "dev_secret_change_in_production"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Optional local Ollama (open-source LLM, zero API keys)
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "qwen2.5:3b"

    # Gmail App Password Setup (for Safe Test Send to your own inbox)
    GMAIL_ADDRESS: str = ""
    GMAIL_APP_PASSWORD: str = ""

    # Legacy optional SMTP fallback (Ethereal sandbox used automatically if blank)
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""

    @property
    def sqlalchemy_database_url(self) -> str:
        if self.DATABASE_URL:
            url = self.DATABASE_URL
            if url.startswith("postgres://"):
                url = url.replace("postgres://", "postgresql+psycopg://", 1)
            elif url.startswith("postgresql://"):
                url = url.replace("postgresql://", "postgresql+psycopg://", 1)
            return url

        encoded_user = quote_plus(self.DB_USER)
        encoded_pass = quote_plus(self.DB_PASSWORD)
        return (
            f"postgresql+psycopg://{encoded_user}:{encoded_pass}"
            f"@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}"
        )


settings = Settings()
