def test_status_smoke(client):
    response = client.get("/status")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/json"
    assert response.json() == {"status": "ok"}


def test_unknown_endpoint(client):
    assert client.get("/unknown").status_code == 404


def test_swagger_smoke(client):
    docs = client.get("/docs")
    assert docs.status_code == 200
    assert "SwaggerUIBundle" in docs.text
    paths = client.get("/openapi.json").json()["paths"]
    assert {(path, method) for path, methods in paths.items() for method in methods} == {
        ("/status", "get"), ("/health/db", "get"), ("/auth/login", "post"),
        ("/auth/me", "get"), ("/products", "get"), ("/products", "post"),
        ("/products/{product_id}", "get"), ("/products/{product_id}", "delete"),
    }
    assert paths["/products"]["post"]["security"] == [{"HTTPBearer": []}]

