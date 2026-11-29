# Prompt — verify AROMA's Neon development connection (READ-ONLY)

Before doing anything, read `AGENTS.md`, `docs/NEON_CONNECTION.md`,
`docs/DATABASE.md`, `docs/DECISIONS.md`, and `docs/OPEN_ITEMS.md`.

This task is **discovery and read-only connectivity validation**, not implementation.

1. Inspect current backend structure and Git branch/status.
2. Identify existing Python driver, SQLAlchemy configuration and Alembic setup.
3. Check whether `DATABASE_URL` and `DIRECT_DATABASE_URL` are configured,
   without printing their values or credentials. Do not echo `.env`.
4. Confirm the target is an intentionally isolated development branch/database;
   if branch identity cannot be established, stop before any write.
5. If network and credentials permit, run a read-only `SELECT 1` and inspect
   non-sensitive schema metadata. Never write to database in this task.
6. Compare existing tables to `database/schema_final_proposal.sql` and explain
   whether fresh DB bootstrap or migration is appropriate.
7. Propose exact, non-destructive setup steps for FastAPI + psycopg/SQLAlchemy +
   Alembic, and the next small implementation task.
8. Report commands run, sanitized outputs, inaccessible services, and questions.

Do not migrate, seed, reset, drop tables, or update rows. Request my approval
before any schema/data changes. Never reveal secrets in terminal output.
