# AROMA | Final Codex Handoff — 25 November 2026

This package updates the earlier Claude/Codex context with **all owner decisions through 25 Nov 2026**.
It is a **documentation handoff + proposed schema** and NOT a completed running application.
The existing `ParfumeStore-main.zip` is included as a reference snapshot, not automatically merged.

## Neon configuration (owner supplied, no secrets)
- Pooled host: `ep-hidden-resonance-bgjilid4-pooler.c-9.eu-central-1.aws.neon.tech`
- Port: `5432`; database: `aroma_store_db`; user: `aroma_store_db_owner`; TLS `sslmode=require`.
- Password and direct/unpooled host are **not supplied**. Never guess or commit them. Confirm a dedicated development branch in Neon Console before using.
- Read `docs/NEON_CONNECTION.md` and copy `backend/.env.example` into a private local environment file (adapt file location to the actual backend).
- `DATABASE_URL` is the pooled FastAPI connection; `DIRECT_DATABASE_URL` is direct for Alembic migration. Discovery is READ-ONLY.

## Quick start
1. Clone/open your **current** ParfumeStore working checkout. `git status --short` and create a branch.
2. Copy `AGENTS.md`, `docs/`, `design/`, `database/`, and `codex/` into the repository root.
   Do not overwrite actual source files with the archive snapshot.
3. Put exported Figma assets in your project asset folder when available and verify nodes using Figma MCP.
4. Open Codex in this repository. Start with `codex/START_HERE.md`; first request **discovery only**. Then use `codex/NEON_CONNECTION_PROMPT.md` for a separate **read-only** Neon connection check.
5. Approve the roadmap and fresh database design before applying schema.
6. Implement in testable stages; use `codex/FEATURE_PROMPT_TEMPLATE.md` for each.

## Authority and caveats
- `docs/DECISIONS.md`: current approved product rules.
- `docs/OPEN_ITEMS.md`: low-impact residual choices and recommendations, marked clearly.
- `database/schema_final_proposal.sql`: executable **proposed DDL for a new empty PostgreSQL DB**.
- `database/seed_initial_policies.sql`: two initial editable discount configuration records.
- `database/AROMA_PostgreSQL_Design_Final.docx`: Word description + SQL listing.
- `design/FIGMA_SOURCE_2026-11-25.md`: latest supplied Figma metadata, including desktop/mobile Admin.
- `sources/`: original submitted academic/design documents preserved for traceability.
- `repository_reference/ParfumeStore-main.zip`: initial code snapshot; live branch may differ.

## Academic course tracks
- Web Labs: semantic HTML, SCSS 7-1/BEM, Vite or Webpack, responsive 360–390/768/1280+,
  vanilla JS ES modules, ESLint, axios + local json-server, UI states, pagination.
- Software Services Labs: domain analysis/UML, FastAPI/PostgreSQL service implementation and
  tests covering functional/integration/nonfunctional/structural/regression behaviors.

The `ТСПС_лаб4.pdf` sample warehouse endpoints/passwords are unrelated examples and must not be copied.

## Files overview
- `AGENTS.md` – short persistent Codex rules
- `docs/DECISIONS.md`, `REQUIREMENTS.md`, `DESIGN_IMPLEMENTATION.md`
- `docs/DATABASE.md`, `API_CONTRACTS.md`, `LABS_AND_TESTS.md`
- `docs/ROADMAP.md`, `OPEN_ITEMS.md`, `TRACEABILITY.md`
- `codex/START_HERE.md`, `FEATURE_PROMPT_TEMPLATE.md`, `BACKEND_TASK.md`, `REVIEW_TASK.md`

See `docs/CODEX_USAGE.md` for setup, first prompts and best practices. Additional Neon files: `docs/NEON_CONNECTION.md`, `backend/.env.example`, `codex/NEON_CONNECTION_PROMPT.md`, `GITIGNORE_ADDITIONS.txt`.
