# Codex backend/database implementation preparation

Review `database/schema_final_proposal.sql`, `database/seed_initial_policies.sql`,
`docs/DATABASE.md`, `docs/API_CONTRACTS.md`, `docs/DECISIONS.md`.
Identify ORM model choices and DB transaction boundaries.

Prepare a plan for the FastAPI project folder, settings loaded from env, SQLAlchemy or equivalent,
migrations (e.g. Alembic), auth password hashing, Pydantic DTOs, RBAC, tests and isolated PostgreSQL.
Use only the team's own PostgreSQL; no assumption of Neon or Docker.
Never connect to or mutate live database unless specifically authorized.
Never create default admin passwords. Provide one-time safe bootstrap procedure.

Keep all money in Python Decimal and PostgreSQL NUMERIC.
Enforce order inventory lock, price/discount snapshots, transactionally cancelled-stock restoration,
review-by-delivered-purchaser eligibility, only two editable discount policies,
versioned admin edits and audit trail.

Output design/plan first. Implement only when explicitly authorized, by small approved phase.
