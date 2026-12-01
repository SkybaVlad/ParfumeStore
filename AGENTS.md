# AROMA Store — Codex repository guidance (owner-approved 2026-11-25)

This is a course project: a responsive perfume e-commerce store with an administrative interface.
Use **HTML5 + SCSS (BEM, 7-1) + vanilla JavaScript ES modules** for frontend, **FastAPI** for service API,
and the team's **own PostgreSQL** for operational data. Choose a single working Vite/Webpack path based on
repo checks; do not replace the stack with React/TypeScript/Tailwind.

## Read selectively before work
- `docs/DECISIONS.md` — owner decisions (highest priority for business behavior).
- `docs/REQUIREMENTS.md` — functions, roles and scope.
- `docs/REVIEW_OVERLAY_HANDOFF.md` — authoritative desktop and mobile reference for review overlay work.
- `docs/DESIGN_IMPLEMENTATION.md` and `design/FIGMA_SOURCE_2026-11-25.md` — Figma frames and tokens.
- `docs/DATABASE.md`, `docs/NEON_CONNECTION.md` and `database/schema_final_proposal.sql` — proposed **new empty database** and owner-supplied Neon endpoint metadata.
- `docs/API_CONTRACTS.md` — proposed FastAPI routes/contracts.
- `docs/LABS_AND_TESTS.md` — mandatory course compliance and tests.
- `docs/ROADMAP.md` — approved incremental sequence.
- `docs/OPEN_ITEMS.md` — remaining decisions; do not invent policies.
- `codex/START_HERE.md` — first-session prompt.
- `docs/CHECKOUT_DESKTOP_MOBILE_HANDOFF.md` — authoritative desktop and mobile Checkout visual reference.
- `docs/PROFILE_DESKTOP_MOBILE_HANDOFF.md` — authoritative desktop and mobile Profile visual reference.

## Hard invariants
1. Checkout requires authentication. Backend obtains user ID from authenticated identity.
2. Only pay upon parcel receipt; **no online/card payment option** and no payment integration.
3. Delivery prices / fee calculations **are not in project scope**.
4. Only two discount strategies: manually assigned VIP and subtotal-based large order. Initial editable
   database settings: VIP **10%**; large order **5%** for merchandise subtotal **>= 15,000 UAH**.
   Apply sequentially **VIP first, then large-order**, rounding each deduction to 2 decimals.
   Both may apply together. Threshold checked on merchandise subtotal before discounts.
5. Every perfume can have separately priced/stocked volume variants; a 1 ml variant is supported when
   that product has a sample. Do not invent an available size for every perfume.
6. Checkout must atomically lock/check inventory; insufficient stock returns a friendly, structured
   out-of-stock error and **rejects** the order. No backorder/reschedule workflows.
7. Customers can cancel their own **processing** orders only; one-time stock restoration is transactional.
   Proposed statuses: processing -> shipped -> delivered, or processing -> cancelled.
8. Reviews: authenticated, previously purchased product only; default implementation policy uses a
   **delivered** order to establish purchase. One review per user+perfume; owner can edit own review.
   Author identity comes from auth, not request body. Review deletion policy not approved.
9. Comparison UI accepts **exactly two** different perfumes.
10. All administrators have one role and full access. Their edits must be concurrency-safe: server-side
    permissions, transactions, version checks where needed, audit logs, and refresh/re-fetch after saves.
    Admins can switch Store <-> Admin Panel without switching identity.
11. Admin Discounts has **only two editable policies**. Do not implement the generic promotions pictured in
    Figma. Update the design copy/actions while preserving the visual language.
12. Preserve original order item prices and discount amounts for history. Never trust frontend totals.
13. Protect credentials; never commit .env secrets, real production data, or credentials.
    Neon metadata: pooled host `ep-hidden-resonance-bgjilid4-pooler.c-9.eu-central-1.aws.neon.tech`, port 5432, db `aroma_store_db`, user `aroma_store_db_owner`, SSL required.
    No password or verified direct host is provided. Read `docs/NEON_CONNECTION.md` and `backend/.env.example`.
    Use `DATABASE_URL` for application (pooled) and `DIRECT_DATABASE_URL` for migrations (direct); keep secrets in local environment only.
14. Keep `json-server` mock mode for Web Lab 4 (axios, ItemService, ListView, Paginator, filters,
    pagination, forms); it is **not** the operational PostgreSQL backend.
15. Never execute schema DDL against an existing/live database during discovery. First confirm an isolated Neon development branch; NEVER assume the supplied host is development. No destructive changes
    without owner approval. Never silently overwrite teammates' work.

## Source precedence
Owner's explicit decisions > mandatory lab rules (within their separate lab scope) >
verified Figma layout and wording > original project reports > implementation suggestions.
If Figma contradicts owner business rules, preserve style and change *behavior* per owner; record discrepancy.

## Working method
- First inspect current branch, git status, existing code and package scripts. Do not assume archive = live branch.
- Discovery task: report confirmed existing features vs stubs, gaps, build/test status, design-to-file map.
  **No code/DDL changes in discovery.**
- Before a feature: state exact scope, files, data contract, acceptance criteria, and risks; get approval for
  architectural/schema changes.
- Implement one vertical slice at a time; small diffs; reuse components; safe DOM text APIs.
- Run applicable frontend build/lint, FastAPI pytest, API integration and responsive/accessibility checks.
  If unable to run something, say so explicitly; never claim tests passed without execution.
- After each slice: summarize modified files, test commands/results, remaining gaps, and design deviations.
- Prefer Git commits/PRs per slice; don't mix academic mock requirements with production persistence.

## Mandatory EJS Template Architecture — AROMA Store

The AROMA frontend uses **HTML, EJS partials, SCSS (7-1 + BEM), vanilla JavaScript ES modules, and Vite**.

### 1. EJS is mandatory for shared HTML

- Use `.ejs` files for reusable HTML templates and partials.
- Create reusable partials for the header, footer, navigation, product cards, form controls, buttons, and other repeated markup where appropriate.
- Use EJS includes to compose page templates.
- Keep the templates modular; do not duplicate shared markup across storefront or admin pages.
- Preserve the existing multi-page Vite build.
- Configure a compatible EJS compilation integration so the browser receives generated HTML.
- Do not rely on browsers rendering `.ejs` files directly.

Suggested organization (adapt to the existing project structure):

```text
frontend/
  src/
    templates/
      layouts/
        storefront.ejs
        admin.ejs
      partials/
        header.ejs
        footer.ejs
        product-card.ejs
        form-field.ejs
      pages/
        home.ejs
        catalog.ejs
        details.ejs
        cart.ejs
        checkout.ejs
        compare.ejs
        signin.ejs
        register.ejs
        profile.ejs
    js/
      services/
      components/
      pages/
    scss/
```

### 2. Frontend–backend integration

EJS is the frontend templating mechanism. **It is not the API communication mechanism.**

- The backend remains Python FastAPI.
- The database remains PostgreSQL hosted on Neon.
- The frontend communicates with FastAPI through HTTP API endpoints using axios and vanilla JavaScript ES modules.
- Keep the existing class-based service architecture.
- Do not introduce Express, Node.js server rendering, React, Next.js, Vue, or another application backend without explicit approval.
- Do not expose database credentials or connect to Neon directly from browser JavaScript.

### 3. University Lab 4 compatibility

- Preserve the existing `json-server` mock API workflow.
- Service classes must be able to use the mock API during the lab and FastAPI during actual application development.
- Keep API base URLs configurable for development.
- Do not replace the backend architecture with EJS.

### 4. Build and verification

- Maintain Vite multi-page output for all AROMA pages.
- Compile EJS templates into browser-ready HTML.
- Keep `npm run lint` and the Vite production build working.
- Verify that EJS includes resolve correctly and shared components appear on every relevant page.
- Do not edit generated files inside `frontend/dist/`.
- Preserve Figma fidelity and responsive layouts at 360px, 768px, and 1440px.

### 5. Before making architectural changes

Inspect the existing frontend implementation and dependencies. If adding EJS requires changes to the current Vite HTML entry setup, propose the smallest compatible migration that preserves existing page routes and scripts. Do not break the already verified build.