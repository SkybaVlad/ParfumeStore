# Codex review prompt

Review the current AROMA code diff against `AGENTS.md`, `docs/DECISIONS.md`,
feature acceptance criteria and Figma reference nodes.

Focus on:
1. Payment restrictions (no card data or delivery pricing) and auth/role boundaries.
2. SQL correctness, transaction boundaries, oversell/cancel double-restock races.
3. Sequential discount policy math and immutable order historical snapshots.
4. Review eligibility and owner-only editing.
5. Admin stale-update handling/version increments and audit.
6. XSS-safe DOM rendering, input validation, escaping and secret handling.
7. 360/768/1440 responsive, semantic HTML and accessible dialogs.
8. Course mocks/json-server vs actual FastAPI separation.
9. Test coverage, failing commands, regressions and edge cases.

Report findings in priority order with file/line references and actionable fixes;
do not invent evidence and do not silently change code during a review-only task.
