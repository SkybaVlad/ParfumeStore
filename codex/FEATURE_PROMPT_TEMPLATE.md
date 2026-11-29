# Codex implementation prompt template — one vertical slice

Feature: [feature ID + exact behavior]
Read `AGENTS.md`, `docs/DECISIONS.md`, and only relevant feature/design/API docs.
Before editing inspect related files, git status and existing tests.
Do not change unrelated files, teammate work, schema, or stack.
Implement exactly this slice: [page/component/API] with:
- User workflow: [...]
- Data inputs and DTOs: [...]
- Figma nodes and viewport checks: [...]
- Required behavior, including error/empty/loading: [...]
- Security/authorization and concurrency: [...]
- Explicitly excluded behavior: [...]
- Acceptance tests: [...]

Plan briefly; make smallest reasonable changes; run available tests/lint/build.
Report changed files, test commands/results, screenshots or manual checks,
deviations from Figma caused by owner rules, and any remaining risks.
If a database migration or major architectural change is needed, STOP and propose it for approval.
