from fastapi.testclient import TestClient

from app.database import connect
from app.main import create_app

NEW = {"id": "new", "name": "New Perfume", "brand": "Test", "volume": 50, "price": "12.34"}


def test_database_health_smoke(client, db_path):
    assert client.get("/health/db").json() == {"database": "up"}
    with connect(db_path) as db:
        db.execute("DROP TABLE products")
    response = client.get("/health/db")
    assert response.status_code == 503
    assert response.json() == {"detail": "Database unavailable"}


def test_product_persistence_and_delete(client, db_path, headers):
    response = client.post("/products", json=NEW, headers=headers)
    assert response.status_code == 201
    assert response.json() == NEW | {"description": None}
    with connect(db_path) as db:
        assert db.execute("SELECT price_minor FROM products WHERE id = 'new'").fetchone()[0] == 1234
    with TestClient(create_app(db_path)) as restarted:
        assert restarted.get("/products/new").json() == response.json()
        deleted = restarted.delete("/products/new", headers=headers)
        assert deleted.status_code == 204
        assert deleted.content == b""
        assert restarted.get("/products/new").status_code == 404
        assert restarted.delete("/products/new", headers=headers).status_code == 404

