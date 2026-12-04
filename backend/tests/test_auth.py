import hashlib
import time

import pytest

from app.database import connect
from conftest import CREDENTIALS


def test_login_and_identity(client, db_path):
    response = client.post("/auth/login", json=CREDENTIALS.model_dump())
    assert response.status_code == 200
    token = response.json()
    assert token["token_type"] == "bearer"
    assert token["expires_in"] == 900
    with connect(db_path) as db:
        record = db.execute("SELECT digest, expires_at FROM tokens").fetchone()
        assert record["digest"] == hashlib.sha256(token["access_token"].encode()).hexdigest()
        assert time.time() < record["expires_at"] <= time.time() + 900
        account = db.execute("SELECT password_hash FROM demo_account").fetchone()
        assert account["password_hash"].startswith("$argon2id$")
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token['access_token']}"})
    assert me.status_code == 200
    assert me.json() == {"username": CREDENTIALS.username}


@pytest.mark.parametrize("change", [{"username": "other"}, {"password": "wrong"}])
def test_invalid_credentials(client, change):
    response = client.post("/auth/login", json=CREDENTIALS.model_dump() | change)
    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid credentials"}


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer invalid"}])
def test_missing_or_invalid_token(client, headers):
    response = client.get("/auth/me", headers=headers)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_expired_token(client, db_path, headers):
    with connect(db_path) as db:
        db.execute("UPDATE tokens SET expires_at = ?", (int(time.time()) - 1,))
    assert client.get("/auth/me", headers=headers).status_code == 401

