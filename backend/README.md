# AROMA ТСПС Lab 4

This FastAPI service was built for Lab 4 using the AROMA product catalog. Labs 1–3 supplied domain and design work. The course brief asks to test software developed in earlier labs, so this submission adapts that requirement to a newly implemented service. The Web Technologies storefront retains its independent json-server workflow.

## Start locally

Run in PowerShell from the repository root with Python 3.13.

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:AROMA_LAB_DEMO_USERNAME = 'aroma-demo'
$env:AROMA_LAB_DEMO_PASSWORD = Read-Host 'Choose a local demo password'
.\.venv\Scripts\python.exe -m app.seed --demo-account
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open [Swagger UI](http://127.0.0.1:8000/docs). Startup and seeding both initialize missing SQLite tables. The default file is `backend/lab4.sqlite3`. Set `AROMA_LAB_DB` to use a different file in an existing directory. Omit `--demo-account` for product-only import. Seeding the account preserves the first account on repeat runs. Use a fresh SQLite file to set different credentials. Use a local demo password and bind the server to loopback.

## Architecture and data

`main.py` wires FastAPI and health routes. `database.py` manages SQLite connections and transactions. `schemas.py` validates request and response models. `products.py` handles catalog access and `auth.py` handles Argon2id passwords and 15-minute Bearer tokens. The database stores each token's SHA-256 digest, expiration, and account reference. Each token contains 32 random bytes before encoding.

`seed.py` imports only `aroma_products` from `frontend/api/db.json`. It preserves string IDs and inserts missing rows in one transaction, preserving existing records. Re-seeding restores any deleted fixture products. It selects the first valid variant in the highest applicable tier.

1. Active in-stock 50 ml.
2. Another active in-stock variant.
3. Active 50 ml, then another active variant, regardless of stock.
4. Any valid 50 ml, then any valid variant.

Products without a valid candidate are skipped and counted. Each row stores ID, name, brand, integer price in UAH minor units, volume in ml, and nullable description. The HTTP API represents price as a two-decimal JSON string. Send decimal strings for exact price input.

| Method and route | Result |
|---|---|
| GET `/status` | 200 with `{"status":"ok"}` |
| GET `/health/db` | Real SQLite query against the products table. Returns 200 or 503 |
| POST `/auth/login` | Accepts JSON username and password. Returns 200 with token, 401, or 422 |
| GET `/auth/me` | Returns authenticated username or 401 |
| GET `/products` | ID-ordered array. Optional `?brand=AROMA` matches exactly with SQLite ASCII case folding |
| GET `/products/{id}` | 200 with product or 404 |
| POST `/products` | Bearer required. Returns 201, 401, 409 for duplicate ID, or 422 |
| DELETE `/products/{id}` | Bearer required. Returns 204 with an empty body, 401, or 404 |

## Verification

Run from `backend/`. Tests use pytest temporary SQLite files. Rerun the full suite after changes.

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m pytest -q -k smoke
.\.venv\Scripts\python.exe -m pytest --cov=app --cov-branch --cov-report=term-missing --cov-report=json
```

| Testing category | Evidence |
|---|---|
| Unit | Variant priorities and fallbacks tested directly |
| Integration | TestClient with SQLite, restart persistence, real database query and forced query failure |
| Functional | Authentication, filtering, lookup, protected writes and request validation |
| Smoke | Status, database health, Swagger HTML and OpenAPI contract |
| Regression | Re-seeding preserves unique IDs, duplicate writes preserve existing rows, expired tokens are rejected |
| Structural | 191/207 lines (92.27%), 22/28 branches (78.57%), combined coverage report 91% |
| Non-functional | 100 sequential TestClient requests for all 70 products. Median 5.99 ms, p95 7.52 ms |
| Manual | Swagger HTML and OpenAPI returned 200. Browser interaction remains pending |

Windows with Python 3.13.7 yielded **23 passed** in 2.43 s and **23 passed** in 5.36 s with coverage. Starlette emitted one deprecation warning for its httpx TestClient transport. The first seed inserted 70 products and skipped 0. The second inserted 0, leaving 70. Login with the seeded account and the subsequent identity request returned 200.

### Reproduce the response-time measurement

From `backend/` with a clean seed of 70 products, run the following through the virtual environment's Python interpreter. The measurement includes in-process HTTP handling and SQLite access.

```python
from statistics import median, quantiles
from time import perf_counter
from fastapi.testclient import TestClient
from app.main import app

with TestClient(app) as client:
    for _ in range(10):
        assert len(client.get("/products").raise_for_status().json()) == 70

    times = []
    for _ in range(100):
        start = perf_counter()
        response = client.get("/products")
        times.append((perf_counter() - start) * 1000)
        assert len(response.raise_for_status().json()) == 70
    p95 = quantiles(times, n=100, method="inclusive")[94]
    print(f"median={median(times):.2f} ms, p95={p95:.2f} ms")
```

### Manual Swagger demonstration

1. Open `http://127.0.0.1:8000/docs`. Expand `GET /status`, choose **Try it out**, then **Execute**. Check 200 and `{"status":"ok"}`. Repeat for `GET /health/db` and check `{"database":"up"}`.
2. Execute `POST /auth/login` with the seeded username and a wrong password. Expect 401. Repeat with the correct password and copy the `access_token` from the 200 response.
3. Select **Authorize**, paste the token value without the `Bearer` prefix, and confirm. Execute `GET /auth/me` and check the username.
4. Execute `GET /products` with brand `AROMA` and verify the results match the brand. Look up `golden-reverie` with `GET /products/{product_id}` and expect 200.
5. Execute `POST /products` with `{"id":"swagger-demo","name":"Swagger Demo","brand":"Lab","price":"12.34","volume":50}`. Expect 201. Repeat and expect 409. Use the detail route to confirm the saved row.
6. Delete `swagger-demo` with `DELETE /products/{product_id}` and expect 204. Verify subsequent GET returns 404. Use **Authorize → Logout**, then retry a protected write and check 401.

## Team allocation

| Teammate | Owns | Depends on |
|---|---|---|
| 1 — API and products | `app/main.py`, `app/products.py`, `app/schemas.py`, `tests/test_status.py`, `tests/test_products.py` | SQLite connection, Bearer dependency, test fixtures |
| 2 — Database and seed | `app/database.py`, `app/seed.py`, `tests/conftest.py`, `tests/test_database.py`, `tests/test_seed.py` | Source catalog, product validation and insertion, demo account seed |
| 3 — Authentication and verification | `app/auth.py`, `tests/test_auth.py`, `requirements.txt`, this README, smoke/regression/performance/coverage evidence | SQLite schema, request schemas, fixtures and API routes |

The service supports one local demo account and stores one variant per perfume. Production registration, roles, orders, inventory transitions, and discount flows are outside this Lab 4 slice. Network latency, stress, concurrent load, and browser compatibility remain unmeasured.

