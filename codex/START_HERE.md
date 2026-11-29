# Prompt 0 — Codex discovery ONLY (paste into Codex from the CURRENT repository root)

You are the AROMA software engineer. Read root `AGENTS.md`, `docs/DECISIONS.md`,
`docs/REQUIREMENTS.md`, `docs/ROADMAP.md`, and relevant Figma handoff metadata.
Inspect the CURRENT repository checkout, current branch and git status.
Compare it against `repository_reference/ParfumeStore-main.zip` ONLY if useful;
the zip is an old source snapshot and must not overwrite active files.

Your first task is DISCOVERY ONLY. Do NOT edit any source, database, .env, tests,
documentation or assets. Do NOT create migrations, call destructive commands or
apply SQL.

Deliver:
1. Current frontend/backend file inventory; working run scripts and actual build/lint/test results
   (or explain why unavailable).
2. Working vs placeholder features; mapping of Figma Desktop/Mobile nodes to source paths.
3. Differences between active code and approved requirements, prioritized by risk.
4. Database schema review: gaps against `database/schema_final_proposal.sql`; do not apply it.
5. First small implementation slice proposal with exact files, API/data dependencies,
   acceptance criteria and verification commands.
6. Questions only if a genuine blocker cannot be resolved from provided docs.
Wait for my approval before changing any files.

Additional environment check: read `docs/NEON_CONNECTION.md`. The owner supplied a Neon
**pooled endpoint** but not the password, direct hostname, or development branch.
Never assume the supplied database is safe for writes. During discovery do not expose
secrets or modify Neon. Use `codex/NEON_CONNECTION_PROMPT.md` only after this initial review.
