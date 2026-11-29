# AROMA Store project structure and status

Snapshot of the local working tree on 2026-11-25. Branch `feature/aroma-ui-components`, HEAD `4c75016` (Configure Vite multi-page build and ESLint 9). The checkout already contained modified and untracked files, including the EJS component work and project handoff. The findings below include that local work. Paths are relative to the repository root.

The project targets a responsive perfume shop and an admin panel using HTML5, EJS, SCSS, vanilla JavaScript, Vite, FastAPI, and Neon PostgreSQL. The current frontend has a reusable shell, component preview, and generic mock list. The backend contains two demonstration routes. The business workflows are specified in the handoff and remain to be implemented.

## Frontend pages and Figma crosswalk

HTML entries live in `frontend/src/pages/` unless otherwise indicated. The frame IDs come from the local design handoff.

| Files | Current content | Desktop / mobile frames |
|---|---|---|
| `frontend/index.html`, `index.html` | Home entries with a common shell and a JavaScript Starter List backed by mock data. The designed hero and featured products are pending. | `41:2` / `110:616` |
| `catalog.html` | Empty main region. Search, filters, sort, and pagination are pending. | `61:44` / `110:640` |
| `details.html` | Empty main region. Gallery, variant selection, notes, and reviews are pending. | `89:188` / `89:689` |
| `compare.html` | Empty main region. Two-product selection and comparison are pending. | `62:133` / `110:667` |
| `cart.html`, `checkout.html` | Empty main regions. Cart state, order summary, delivery form, and order submission are pending. | Cart `89:202` / `89:816`, checkout `89:216` / `89:893` |
| `register.html`, `signin.html` | Header and empty main regions. Footer omitted as specified. Account forms and authentication are pending. | Register `64:137` / `110:692`, sign in `107:353` / `110:714` |
| `profile.html` | Empty main region. Profile data, order history, and cancellation are pending. | `89:230` / `89:1015` |
| `components.html` | Local showcase of button states, text fields and feedback, select, product cards, and price treatments. | Shared components |
| Admin Products, Orders, Discounts, Reports | Page entries pending. | `191:451` / `406:390`, `392:610` / `406:483`, `394:707` / `407:417`, `396:860` / `407:510` |
| Review and admin overlays | Review form, success confirmation, order detail, and two-policy editing implementations pending. | Review `235:477` / `343:951`, success `235:528` / `343:946`, order detail `392:934`, discount reference `394:1011` |

## Templates, JavaScript, styles, and assets

| Location | Contents and responsibility |
|---|---|
| `frontend/src/templates/partials/` | `header.ejs`, `navigation.ejs`, and `footer.ejs` provide the page shell. `button.ejs`, `dropdown.ejs`, `form-field.ejs`, and `field-message.ejs` provide shared controls and feedback. `product-card.ejs` and `price.ejs` render product and sale-price markup. The HTML entries compose these partials directly. |
| `frontend/src/js/main.js` | Fetches `/test/items` through axios, updates the observable store, and renders loading, error, and starter cards. Card markup interpolates mock item fields into `innerHTML`, a gap against the repository's safe DOM-text guidance for API data. |
| `frontend/src/js/api/` | `http.js` creates the axios client with a hard-coded local mock URL and 8-second timeout. `endpoints.js` defines items, categories, and reviews constants. Only the items route is wired in the mock route map. |
| `frontend/src/js/core/` | `store.js` provides shallow state updates and subscriber notifications. `utils.js` wraps DOM selectors and element creation. |
| `frontend/src/js/components/` | `site-shell.js` loads SCSS and controls mobile navigation, ARIA state, breakpoint reset, and Escape focus return. `product-card.js` exports DOM builders for prices and product cards. The showcase currently uses the EJS markup. |
| `frontend/src/js/component-preview.js` | Updates the showcase email field's validation message, status icon, and ARIA state using browser validity. |
| `frontend/src/styles/` | `main.scss` loads SCSS modules. `abstracts/` contains tokens, unit conversion, layout and responsive mixins. `base/` contains reset and typography. `layout/` covers grid, header, and footer. `components/` styles buttons, fields, dropdowns, and cards. `pages/` styles the starter home list and component showcase. |
| `frontend/public/aroma/` | Menu, close, chevron, helper, error, and success SVGs, a perfume PNG, and local Inter and Lora fonts with OFL licenses. The handoff calls for those two typefaces, warm neutral surfaces, and gold accents. |

## Build and mock API

- `frontend/package.json` defines `dev:vite`, `build:vite`, `preview:vite`, and `lint`. Development starts Vite and json-server concurrently. The default development ports are 5173 for Vite and 5174 for the mock API. Preview is configured for 4173.
- `frontend/vite.config.js` registers 11 HTML inputs, renders EJS before Vite processes each entry, and reloads the dev browser when a partial changes. It configures the modern Sass API and production source maps.
- `frontend/eslint.config.js` sets browser globals for source modules, Node globals for config files, recommended JavaScript rules, and a `dist` exclusion.
- `frontend/webpack.config.js` is the parallel starter configuration for Babel, Sass, and a single HTML template. It points to `./src/index.html`, a path absent in the checkout. Vite is the configured and verified multi-page path.
- `frontend/api/db.json` holds test items and ten generic topic fixture groups. `routes.json` maps friendly and nested URLs to their collections. `API_MAP.md` documents that starter API. AROMA-specific fixtures, configurable mock/FastAPI modes, `ItemService`, `ListView`, `Paginator`, persistent forms, and catalog filters remain open for Web Lab 4.
- The installed dependency tree and lockfile are present locally. `frontend/.gitignore` ignores the lockfile and dependencies. The root ignore rules cover generated outputs, local environment files, caches, and IDE files. Existing tracked IDE settings remain in the inventory.


## FastAPI and PostgreSQL

- `main.py` exposes `GET /` and `GET /hello/{name}`. `test_main.http` contains manual requests for both routes. `backend/.env.example` provides placeholders for pooled application and direct migration URLs. No operational AROMA API, ORM/migration setup, or PostgreSQL access layer appears in the inspected working tree.
- `database/schema_final_proposal.sql` defines 16 proposed tables for an empty database. They cover users, brands, products, variants, images, fragrance notes and their product joins, carts and items, discount policies, orders and items, discount snapshots, reviews, status history, and admin audit logs.
- `database/seed_initial_policies.sql` seeds VIP at 10% and large-order at 5% from a 15,000 UAH merchandise subtotal. Its conflict clause preserves edits on repeat execution. `schema_original_reference.sql` retains the earlier design, and `AROMA_PostgreSQL_Design_Final.docx` explains the proposed schema and includes its SQL.
- `docs/API_CONTRACTS.md` proposes catalog, authentication, cart, order, review, and admin routes with structured errors. `docs/NEON_CONNECTION.md` documents TLS and pooled/direct connection roles. Database connectivity and isolation remain unverified.

## Business rules and design differences

- Checkout requires an authenticated account and uses pay on parcel receipt. Delivery details and date are captured. Card collection, payment integration, and delivery fee calculation are outside scope.
- Prices and inventory belong to volume variants. A 1 ml sample is supported where available. Checkout must lock and check stock atomically, reject insufficient stock, and retain historical prices and discounts. Customers can cancel their own processing orders and restore inventory once.
- Administrators manually assign VIP and edit two discount policies. Apply VIP first and the large-order deduction to the remaining amount. Eligibility uses the original subtotal, and each deduction rounds to cents. Both policies can apply together.
- Reviews require an authenticated purchaser. The documented default uses a delivered order, one review per user and perfume, and self-editing. Review deletion remains undecided. Comparison requires exactly two different perfumes.
- One administrator role covers Products, Orders, Discounts, Reports, and VIP assignment. Preserve the same identity when switching to the storefront. Admin writes require permissions, transactions, conflict handling where applicable, audit, and refreshed data.
- The checkout design's card option is superseded by pay on delivery. The generic promotion creation design becomes editing the two supported policies. The design's example reporting values are placeholders. Responsive checks are due at 360, 768, and 1440 pixels, with keyboard and focus checks.

## Documentation and reference materials

| Files | Contents |
|---|---|
| `README.md`, `AGENTS.md` | Repository handoff, evidence precedence, owner rules, execution limits, and frontend architecture. |
| `FILE_MANIFEST.txt`, `GITIGNORE_ADDITIONS.txt` | Handoff package inventory and ignore-rule guidance. |
| `docs/DECISIONS.md`, `REQUIREMENTS.md`, `OPEN_ITEMS.md` | Approved business decisions, feature and role requirements, and pending details such as delivery validation, review deletion, session mechanism, and export format. |
| `docs/DATABASE.md`, `NEON_CONNECTION.md`, `API_CONTRACTS.md` | Schema inventory and transaction responsibilities, connection configuration, and proposed HTTP contracts. |
| `docs/DESIGN_IMPLEMENTATION.md`, `design/FIGMA_SOURCE_2026-11-25.md` | Design tokens, frame IDs, screen/component mapping, and policy-driven deviations. |
| `docs/LABS_AND_TESTS.md`, `ROADMAP.md`, `TRACEABILITY.md`, `CODEX_USAGE.md` | Course deliverables, test matrix, delivery phases, requirement traceability, and agent workflow. |
| `codex/START_HERE.md`, `FEATURE_PROMPT_TEMPLATE.md`, `BACKEND_TASK.md`, `NEON_CONNECTION_PROMPT.md`, `REVIEW_TASK.md` | Prompts for discovery, bounded implementation, backend setup, read-only connection checks, and review. |
| `frontend/README.md`, `DEVLOG.md`, `Prompts.md` | Frontend starter setup, development notes, and historical task prompts. |
| `sources/` | Earlier SQL in Word, Figma specifications in Word and Markdown, Web Labs 2–4 assignments, and Software Services lab reports or assignment material. Word document text was inspected. PDF roles were identified from filenames and the handoff. |
| `repository_reference/ParfumeStore-main.zip` | Historical checkout archive. Its 61 entries were listed as reference material. |

## Verification

| Check | Result |
|---|---|
| `npm.cmd run lint` | Passed. |
| Vite production build through its Node API with `build.write=false` | Passed with Vite 5.4.21. All 11 HTML outputs contained the shared header and resolved EJS markup. Nine had a footer, with sign-in and registration omitted as specified. The in-memory build preserved the existing `dist` contents. |
| `python -B -m pytest -p no:cacheprovider --collect-only -q ..` | Zero automated Python tests collected. |
| Browser interaction, responsive and accessibility checks, API integration, database tests | Pending. No service or database connection was opened during this inspection. |

The inventory below lists tracked and non-ignored untracked files from Git at the time of inspection. Generated outputs, dependency trees, ignored local files, and credentials are outside its scope. This report is included as the only deliverable added during discovery.

## File inventory


- `.gitignore`
- `.idea/.gitignore`
- `.idea/AromaStore.iml`
- `.idea/inspectionProfiles/Project_Default.xml`
- `.idea/inspectionProfiles/profiles_settings.xml`
- `.idea/misc.xml`
- `.idea/modules.xml`
- `.idea/vcs.xml`
- `AGENTS.md`
- `FILE_MANIFEST.txt`
- `GITIGNORE_ADDITIONS.txt`
- `README.md`
- `backend/.env.example`
- `codex/BACKEND_TASK.md`
- `codex/FEATURE_PROMPT_TEMPLATE.md`
- `codex/NEON_CONNECTION_PROMPT.md`
- `codex/REVIEW_TASK.md`
- `codex/START_HERE.md`
- `database/AROMA_PostgreSQL_Design_Final.docx`
- `database/schema_final_proposal.sql`
- `database/schema_original_reference.sql`
- `database/seed_initial_policies.sql`
- `design/FIGMA_SOURCE_2026-11-25.md`
- `docs/API_CONTRACTS.md`
- `docs/CODEX_USAGE.md`
- `docs/DATABASE.md`
- `docs/DECISIONS.md`
- `docs/DESIGN_IMPLEMENTATION.md`
- `docs/LABS_AND_TESTS.md`
- `docs/NEON_CONNECTION.md`
- `docs/OPEN_ITEMS.md`
- `docs/REQUIREMENTS.md`
- `docs/ROADMAP.md`
- `docs/TRACEABILITY.md`
- `frontend/.gitignore`
- `frontend/DEVLOG.md`
- `frontend/PROJECT_STRUCTURE.md`
- `frontend/Prompts.md`
- `frontend/README.md`
- `frontend/api/API_MAP.md`
- `frontend/api/db.json`
- `frontend/api/routes.json`
- `frontend/eslint.config.js`
- `frontend/index.html`
- `frontend/package.json`
- `frontend/public/aroma/chevron.svg`
- `frontend/public/aroma/close.svg`
- `frontend/public/aroma/error.svg`
- `frontend/public/aroma/fonts/Inter-OFL.txt`
- `frontend/public/aroma/fonts/Inter.ttf`
- `frontend/public/aroma/fonts/Lora-OFL.txt`
- `frontend/public/aroma/fonts/Lora.ttf`
- `frontend/public/aroma/helper.svg`
- `frontend/public/aroma/menu.svg`
- `frontend/public/aroma/perfume.png`
- `frontend/public/aroma/success.svg`
- `frontend/src/js/api/endpoints.js`
- `frontend/src/js/api/http.js`
- `frontend/src/js/component-preview.js`
- `frontend/src/js/components/product-card.js`
- `frontend/src/js/components/site-shell.js`
- `frontend/src/js/core/store.js`
- `frontend/src/js/core/utils.js`
- `frontend/src/js/main.js`
- `frontend/src/pages/cart.html`
- `frontend/src/pages/catalog.html`
- `frontend/src/pages/checkout.html`
- `frontend/src/pages/compare.html`
- `frontend/src/pages/components.html`
- `frontend/src/pages/details.html`
- `frontend/src/pages/index.html`
- `frontend/src/pages/profile.html`
- `frontend/src/pages/register.html`
- `frontend/src/pages/signin.html`
- `frontend/src/styles/abstracts/_functions.scss`
- `frontend/src/styles/abstracts/_mixins.scss`
- `frontend/src/styles/abstracts/_variables.scss`
- `frontend/src/styles/base/_reset.scss`
- `frontend/src/styles/base/_typography.scss`
- `frontend/src/styles/components/_button.scss`
- `frontend/src/styles/components/_dropdown.scss`
- `frontend/src/styles/components/_field.scss`
- `frontend/src/styles/components/_product-card.scss`
- `frontend/src/styles/layout/_footer.scss`
- `frontend/src/styles/layout/_grid.scss`
- `frontend/src/styles/layout/_header.scss`
- `frontend/src/styles/main.scss`
- `frontend/src/styles/pages/_components.scss`
- `frontend/src/styles/pages/_home.scss`
- `frontend/src/templates/partials/button.ejs`
- `frontend/src/templates/partials/dropdown.ejs`
- `frontend/src/templates/partials/field-message.ejs`
- `frontend/src/templates/partials/footer.ejs`
- `frontend/src/templates/partials/form-field.ejs`
- `frontend/src/templates/partials/header.ejs`
- `frontend/src/templates/partials/navigation.ejs`
- `frontend/src/templates/partials/price.ejs`
- `frontend/src/templates/partials/product-card.ejs`
- `frontend/vite.config.js`
- `frontend/webpack.config.js`
- `main.py`
- `repository_reference/ParfumeStore-main.zip`
- `sources/AROMA query(2).docx`
- `sources/AROMA_FIGMA_CODEX_SPEC_UPDATED.docx`
- `sources/AROMA_FIGMA_CODEX_SPEC_UPDATED.md`
- `sources/ЛР2_HTML-розмітка-та-семантика (1).pdf`
- `sources/ЛР3_SCSS-адаптив-архітектура.pdf`
- `sources/ЛР4_JS-інтерактивність-та-API.docx`
- `sources/Лаб 2 ТСПС.docx`
- `sources/Лаб 3 ТСПС.docx`
- `sources/ТСПС_лаб4.pdf`
- `sources/лаб1_тспс.docx`
- `test_main.http`
