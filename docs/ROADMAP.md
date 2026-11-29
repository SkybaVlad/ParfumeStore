# Incremental delivery plan for Codex

Do not start all phases in one prompt. Each phase has a bounded PR / commit and review gate.

| Phase | Work | Exit criteria |
|---|---|---|
| 0 | Read current checkout, status, scripts, source and Figma metadata; no edits | audited gap report, verified commands, source-to-frame map |
| 1 | Fix build baseline (Vite/Webpack route choice, ESLint) without redesign | lint/build succeeds, existing start works |
| 2 | Shared Figma tokens/header/footer/button/input/card and semantic page navigation | screenshot at 1440/360, keyboard nav, 768 responsive |
| 3 | Home, Catalog, Details, Compare (exactly 2) with course JSON mock | functional filters/search/sort/pagination + json-server lab compliance |
| 4 | PostgreSQL schema review/setup and FastAPI scaffolding/auth | isolated DB tests, register/login/RBAC tests |
| 5 | Products/variants/images/notes APIs, carts and variants | API integration, admin product edits safe |
| 6 | Checkout, sequential discounts, transactional stock and cancellation | concurrency, money, stock/cancel tests |
| 7 | Purchaser-only reviews, profile/order history | auth/eligibility/edit tests |
| 8 | Admin Products, Orders, Discount two-rule UI, Reports, Store switch | role & version-conflict tests; desktop/mobile parity |
| 9 | Final service lab tests, regression and documentation | smoke/integration/structural/concurrency report, README demo steps |

## Gate on every phase
Scope summary + exact files + dependencies -> owner approval for major changes -> implementation ->
commands/results -> screenshots when UI -> change log -> commit/PR.
