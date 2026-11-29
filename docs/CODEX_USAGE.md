# Practical Codex workflow for AROMA

The official OpenAI Codex guidance recommends a concise `AGENTS.md`, bounded goals,
version control, verification, and small reviewed milestones. These instructions are project-specific.

## One-time setup
1. Open your actual `ParfumeStore` checkout in Codex CLI, IDE extension or Codex app.
2. Create a Git feature branch before edits. Ensure `.env`, access tokens and secrets are ignored.
3. Copy this package's `AGENTS.md`, `docs/`, `design/`, `database/`, `codex/` into the repo.
   Do not replace working source with `repository_reference/` archive.
4. Ensure Figma MCP/exports are available if visual precision is required.
5. Use `codex/START_HERE.md` for a discovery-only first turn.

## How to ask for a feature
- One page/one workflow per request rather than "build the whole e-commerce app".
- State outcome, inputs, excluded scope, Figma nodes, acceptance criteria, expected commands.
- Make Codex inspect actual working code and recent Git changes first.
- Require a short plan before changes that modify schema, auth, payment rules or module boundaries.
- Run targeted tests, lint/build and manual visual comparisons before accepting.
- Keep the report with changes + commands/results. Use a PR or commit after reviewing.
- Use Codex review separately on PRs; automated review never replaces tests.

## Suggested first 3 tasks
1. Discovery: `codex/START_HERE.md`.
2. Repair/confirm frontend multi-page build and lint without changing design.
3. Implement header/footer/tokens for Home at 1440/360 with Figma originals and screenshot evidence.

## Environment setup examples (adapt after Codex inspects package.json)
- Frontend: `cd frontend && npm install && npm run dev:vite`.
- Backend: create virtual env, install FastAPI/pytest deps after backend requirements file exists;
  never assume demo `main.py` already has auth or DB.
- SQL: create **isolated** empty PostgreSQL test DB; run proposed DDL only after explicit approval.
- Git: `git status --short`, `git diff`, targeted tests and `git commit` after owner review.

## Avoid
- An enormous one-shot code generation prompt; replacing stack with React/Tailwind.
- Putting every project document into `AGENTS.md`.
- Applying SQL or npm package changes without inspecting live repo requirements.
- Calling mock json-server a real backend.
- Using fake Figma report metrics or default product image placeholders in production.
- Trusting frontend discounts/price/authorization/stock.
- Letting two Codex tasks edit the same branch/files concurrently without coordination.

## Official sources consulted (2026)
- https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex
- https://developers.openai.com/cookbook/articles/codex_exec_plans
- https://developers.openai.com/blog/custom-code-review-rules-for-codex
- https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra

## Neon development workflow (final owner settings)
1. Open Neon Console and create/confirm a **separate development branch**. The supplied endpoint may point to a default/live branch; branch identity was not provided.
2. Fetch pooled and direct connection URLs for that same branch from Neon Console. Store real URLs in private environment settings (not chat, repository, `AGENTS.md`, or prompts). See `docs/NEON_CONNECTION.md`.
3. For local Codex, run it in the active Git checkout with private environment variables available to backend commands. For cloud Codex, use that environment's supported secret injection and networking; don't expect your laptop `.env` to be present in the cloud.
4. First run `codex/START_HERE.md` for repo inspection, then `codex/NEON_CONNECTION_PROMPT.md` for read-only database checks.
5. Ask Codex to propose (not automatically run) an initial Alembic migration for the approved fresh schema. Review and run against development only. Never mix raw schema bootstrap and initial migration without a plan.
6. For every backend slice, include unit/integration tests, verify financial snapshots, concurrency behavior, stock consistency, admin permissions and data isolation.

**Important:** `backend/.env.example` is a template inside the documentation package; use the actual backend location when integrating with the real code. `GITIGNORE_ADDITIONS.txt` contains lines to merge into the repository's existing `.gitignore`.
