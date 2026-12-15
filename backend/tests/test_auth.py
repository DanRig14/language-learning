"""Tests for authentication endpoints against PostgreSQL."""

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.database import Base, get_db
from app.main import app

TEST_DATABASE_URL = "postgresql+psycopg://danielr@127.0.0.1:5432/japanese_learning_test"

test_engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="session", autouse=True)
def setup_test_database() -> Generator[None, None, None]:
    """Create tables once per test session and clean up afterward."""
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)


@pytest.fixture(autouse=True)
def clean_tables() -> Generator[None, None, None]:
    """Truncate user tables between tests."""
    yield
    with test_engine.begin() as conn:
        conn.execute(text("TRUNCATE TABLE oauth_accounts, users RESTART IDENTITY CASCADE"))


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    """FastAPI TestClient wired to the test PostgreSQL database."""

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_register_and_get_me(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "Kenji@Example.com",
            "username": "Kenji",
            "password": "password123",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "kenji@example.com"
    assert data["user"]["username"] == "Kenji"
    assert "password_hash" not in data["user"]

    me_response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {data['access_token']}"},
    )
    assert me_response.status_code == 200
    assert me_response.json()["username"] == "Kenji"


def test_register_duplicate_email_returns_409(client: TestClient) -> None:
    payload = {
        "email": "yumi@example.com",
        "username": "Yumi",
        "password": "password123",
    }
    first = client.post("/api/v1/auth/register", json=payload)
    assert first.status_code == 201

    second = client.post("/api/v1/auth/register", json=payload)
    assert second.status_code == 409


def test_login_success_and_wrong_password(client: TestClient) -> None:
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "sora@example.com",
            "username": "Sora",
            "password": "password123",
        },
    )

    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "sora@example.com", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401

    good_login = client.post(
        "/api/v1/auth/login",
        json={"email": "sora@example.com", "password": "password123"},
    )
    assert good_login.status_code == 200
    assert good_login.json()["user"]["username"] == "Sora"


def test_me_requires_authentication(client: TestClient) -> None:
    unauth = client.get("/api/v1/auth/me")
    assert unauth.status_code == 401

    invalid = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer invalid-token"})
    assert invalid.status_code == 401
