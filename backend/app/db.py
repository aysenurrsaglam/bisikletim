import secrets
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL, create_engine
from sqlalchemy.orm import Session


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")
    environment: Literal["production", "development", "test"] = "development"
    postgres_password: str
    db_host: str = "127.0.0.1"
    db_port: int = 55432
    db_name: str = "bike"
    jwt_secret: str = ""
    secure_cookie: bool = False
    session_minutes: int = 120
    demo_password: str = ""
    upload_dir: Path = Path("uploads")
    max_mb: int = 5
    login_limit: int = 12
    report_limit: int = 12
    repeat_meters: int = 250
    repeat_days: int = 30


settings = Settings()
if settings.environment == "production" and (
    len(settings.jwt_secret) < 32 or not settings.secure_cookie or settings.demo_password
):
    raise RuntimeError("Configure a strong JWT_SECRET, SECURE_COOKIE and disable demo access.")
if not settings.jwt_secret:
    settings.jwt_secret = secrets.token_urlsafe(48)
engine = create_engine(
    URL.create(
        "postgresql+psycopg",
        username="bike",
        password=settings.postgres_password,
        host=settings.db_host,
        port=settings.db_port,
        database=settings.db_name,
    ),
    pool_pre_ping=True,
    connect_args={"options": "-c timezone=UTC"},
)


def session():
    with Session(engine, expire_on_commit=False) as db:
        from .storage import cleanup

        try:
            yield db
        finally:
            cleanup(db)
