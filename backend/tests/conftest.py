import pytest
from fastapi.testclient import TestClient

from app.auth import seed_account
from app.database import connect, initialize
from app.main import create_app
from app.products import insert_product
from app.schemas import Login, Product

CREDENTIALS = Login(username="lab-test", password="test fixture password")
PRODUCT = Product(id="fixture", name="Fixture", brand="AROMA", price="19.90", volume=50)


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "test.sqlite3"
    initialize(path)
    with connect(path) as db:
        seed_account(db, CREDENTIALS)
        insert_product(db, PRODUCT)
    return path


@pytest.fixture
def client(db_path):
    with TestClient(create_app(db_path)) as session:
        yield session


@pytest.fixture
def headers(client):
    response = client.post("/auth/login", json=CREDENTIALS.model_dump())
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}

