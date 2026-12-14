import os
import secrets
from pathlib import Path

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from alembic import command

os.environ.update(
    DB_NAME="bike_test",
    ENVIRONMENT="test",
    JWT_SECRET=secrets.token_urlsafe(40),
    SECURE_COOKIE="false",
    DB_HOST="127.0.0.1",
)
from app.db import engine, session, settings
from app.identity import hasher, limits
from app.main import app
from app.models import User
from app.storage import cleanup

PASSWORD = secrets.token_urlsafe()
HASH = hasher.hash(PASSWORD)


@pytest.fixture(scope="session", autouse=True)
def schema():
    assert engine.url.database == "bike_test" and settings.environment == "test"
    command.upgrade(Config("alembic.ini"), "head")


@pytest.fixture
def db(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", tmp_path)
    limits.clear()
    with engine.connect() as connection:
        tx = connection.begin()
        with Session(
            connection, join_transaction_mode="create_savepoint", expire_on_commit=False
        ) as db:
            for name, role in [
                ("boss", "supervisor"),
                ("ada", "field_worker"),
                ("efe", "field_worker"),
                ("admin", "admin"),
                ("inactive", "field_worker"),
            ]:
                db.add(
                    User(
                        email=name + "@bike.test",
                        full_name=name,
                        password_hash=HASH,
                        role=role,
                        is_active=name != "inactive",
                    )
                )
            db.commit()

            def override():
                try:
                    yield db
                finally:
                    cleanup(db)

            app.dependency_overrides[session] = override
            yield db
            app.dependency_overrides.clear()
        tx.rollback()


@pytest.fixture
def clients(db):
    def login(name: str | None = None):
        c = TestClient(app, base_url="http://testserver/api/v1/")
        if name:
            assert (
                c.post(
                    "auth/login", json={"email": name + "@bike.test", "password": PASSWORD}
                ).status_code
                == 200
            )
            c.headers["X-CSRF"] = c.cookies["csrf"]
        return c

    return login
