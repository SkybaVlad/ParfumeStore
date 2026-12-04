from conftest import PRODUCT

NEW = {"id": "new", "name": "New Perfume", "brand": "Test", "volume": 50, "price": "12.34"}


def test_listing_and_brand_filter(client, headers):
    assert client.post("/products", json=NEW, headers=headers).status_code == 201
    response = client.get("/products")
    assert response.status_code == 200
    assert [row["id"] for row in response.json()] == ["fixture", "new"]
    assert client.get("/products", params={"brand": "aroma"}).json() == [
        PRODUCT.model_dump(mode="json")
    ]
    assert client.get("/products", params={"brand": "Absent"}).json() == []


def test_product_detail_and_not_found(client):
    response = client.get("/products/fixture")
    assert response.status_code == 200
    assert response.json() == PRODUCT.model_dump(mode="json")
    assert client.get("/products/missing").status_code == 404


def test_validation(client, headers):
    response = client.post("/products", json=NEW | {"price": "12.345", "volume": 0}, headers=headers)
    assert response.status_code == 422
    assert {error["loc"][-1] for error in response.json()["detail"]} == {"price", "volume"}
    assert client.get("/products/new").status_code == 404


def test_duplicate_preserves_original(client, headers):
    duplicate = NEW | {"id": PRODUCT.id}
    assert client.post("/products", json=duplicate, headers=headers).status_code == 409
    assert client.get("/products/fixture").json() == PRODUCT.model_dump(mode="json")


def test_unauthorized_writes(client):
    assert client.post("/products", json=NEW).status_code == 401
    assert client.delete("/products/fixture").status_code == 401
    assert client.get("/products/new").status_code == 404
    assert client.get("/products/fixture").status_code == 200

