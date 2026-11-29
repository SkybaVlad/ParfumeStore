# AROMA Neon PostgreSQL — connection specification

Status: **owner-supplied non-secret settings, 25 November 2026**. This document does not contain credentials or prove that network access succeeds.

## Provided connection metadata

| Setting | Value | Notes |
|---|---|---|
| Pooled hostname | `ep-hidden-resonance-bgjilid4-pooler.c-9.eu-central-1.aws.neon.tech` | Supplied by project owner; suffix `-pooler` indicates Neon pooled endpoint |
| Port | `5432` | PostgreSQL |
| Database | `aroma_store_db` | Owner supplied |
| Role / username | `aroma_store_db_owner` | Owner supplied; prefer a separate least-privilege role for application runtime when feasible |
| SSL mode | `require` | TLS required |
| Direct hostname | **Not supplied** | Copy the exact unpooled host/string from **Neon Console → Connect** (pooling off); do not guess it |
| Password | **Not supplied and must not be committed** | Set locally or in trusted secret settings |
| Neon branch | **Not supplied** | Confirm connection points to intended development branch before writes |

## Two environment URLs (set securely; NOT in Git)

- `DATABASE_URL`: **pooled** SQLAlchemy/psycopg URL for FastAPI application connections.
- `DIRECT_DATABASE_URL`: **direct, unpooled** SQLAlchemy/psycopg URL for Alembic migrations, schema inspection requiring session features, `pg_dump`.

Recommended driver URL form:

`postgresql+psycopg://<USERNAME>:<URL_ENCODED_PASSWORD>@<HOST>:5432/<DATABASE>?sslmode=require`

In the application, read `DATABASE_URL`; in Alembic, read `DIRECT_DATABASE_URL` and **fail clearly when absent**, rather than falling back to pooled URL or making up an unpooled host. In the `.env.example` file, connection strings are intentionally placeholder-only. Never print connection strings, environment variable contents, credentials or SQLAlchemy engine reprs containing secrets.

The password may include `@`, `:`, `/`, `?` or `#`; when constructing SQL URLs, URL-encode the password or use `sqlalchemy.engine.URL.create` to avoid parsing errors. Prefer copying an official connection string from Neon Console and replacing the `postgresql://` driver prefix with `postgresql+psycopg://` when appropriate.

## Security and migration permission policy

1. Use a **dedicated Neon development branch/database** for Codex experiments; do not assume that a database named `aroma_store_db` is safe to mutate.
2. **Read-only first**: inspect the Git checkout, configuration (without outputting secrets), connectivity and non-sensitive schema metadata only.
3. Initial verification must not run `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `DELETE`, large data exports, or seed operations.
4. Before applying the proposed schema, verify current database and branch, inspect existing tables, propose migration plan and obtain explicit owner approval. Never use `Base.metadata.create_all()` against an existing database as a migration shortcut.
5. Use versioned Alembic migrations for changes, using direct URL. For a genuinely new empty DB, choose **one** schema bootstrap path (approved SQL **or** equivalent first Alembic migration), not both.
6. Avoid testing with owner credentials on a live branch; create test fixtures only in isolated test/dev databases. Never dump customer data to prompts or logs.
7. Application's pooled driver connections must keep transactions short, commit/rollback explicitly and not depend on session-level PostgreSQL state.
8. Test database connection failure with clear non-secret diagnostics. For Neon idle reconnect, use suitable SQLAlchemy pool liveness handling (`pool_pre_ping=True`) and moderate pool sizes.
9. Codex network restrictions may prevent connecting to Neon even with valid environment variables; report this as an environment limitation, not database corruption.
10. Frontend never receives any database URLs. Browser communicates with FastAPI only.

## Suggested FastAPI/Alembic setup (implementation design, not current source claim)

- FastAPI: Python, Pydantic settings or equivalent environment loading, SQLAlchemy 2.x, psycopg 3 driver.
- ORM sessions: one transaction per unit of work, no global shared mutable DB session.
- Alembic: async/sync mode consistent with application choice, direct unpooled URL.
- Secret-safe healthcheck: `SELECT 1` with timeouts (no personally identifying row values).
- PostgreSQL constraints + transactions enforce stock integrity, cancellation idempotency and discount snapshots.
- CI tests must use isolated test branch/db, never the primary customer database.

## Configuration workflow

1. In Neon Console confirm `aroma_store_db` exists on an isolated development branch.
2. Copy pooled and direct connection strings from the same target branch using Neon **Connect** toggle. Keep these secrets out of chat and Git.
3. Create `backend/.env` from `backend/.env.example` (or set environment variables in your trusted environment); replace placeholders with real URLs.
4. Keep `backend/.env` ignored by Git; validate that it is not tracked.
5. Use Codex `codex/NEON_CONNECTION_PROMPT.md` to perform *read-only connectivity assessment* before proposing any migration.
6. After reviewing current schema and owner approval, generate/apply migrations to development only and record migration revision, branch, and test results.

## Official background

- Neon pooling: https://neon.com/docs/connect/connection-pooling
- Codex repo instructions: https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex
