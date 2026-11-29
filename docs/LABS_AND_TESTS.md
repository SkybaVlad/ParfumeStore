# Academic compliance and test plan

## Web Technologies Lab 2 (HTML)
- At least 4 cohesive key pages implemented with semantic HTML: header/nav/main/footer, correct
  headings/labels, working links, `alt`, responsive image sources.
- Preserve English UI text/alt/aria/placeholder requirements.

## Web Technologies Lab 3 (SCSS)
- SCSS/Sass 7-1 directory organization, BEM naming, variables, mixins and functions.
- Test 360–390px, 768px, >=1280px; use webp/srcset for responsive images.
- Vite or Webpack; no TypeScript. ES modules/classes/custom DOM. ESLint required.
- Build must succeed without lint errors; record issues inherited from starter if any.

## Web Technologies Lab 4 (JavaScript + json-server)
- Local `json-server` with Aroma fixture `db.json` + documented start command.
- `axios` HTTP wrapper in `api/http.js`, class-based `ItemService`, `ListView`, `Paginator`.
- Search/filter/sort, pagination, validated form (`required`, `pattern`, `min`, `maxlength`).
- Persist mock form via localStorage and/or POST to json-server.
- Extra-credit: request caching, loading/error indicators, small hash router; optimistic rating with
  rollback only if feasible and within time.
- Maintain **two environment modes**: course mock API and FastAPI production API. Never represent mock
  transactions as real checkout.

## Software Services Labs 1–3
- Preserve domain rationale, customer/admin use cases and UML class/activity descriptions.
- 7 domain class concepts: User/Customer/SystemAdministrator/Cart/Order/Product/Discount;
  ORM implementation may use normalized tables rather than literal inheritance hierarchy.

## Software Services Lab 4 (provided ТСПС_лаб4.pdf)
- Functional: unit, API integration, smoke tests for Aroma endpoints, authentication and order flows.
- Nonfunctional: concurrency/load and cross-browser/responsiveness checks as feasible.
- Structural: exercise branches/paths of discount and status logic and report coverage.
- Change-related: rerun regression suite after changes.
- Use pytest + FastAPI test client + temporary PostgreSQL testing database for service tests.
- Warehouse sample endpoints and credentials in PDF are **examples for unrelated software**, not Aroma requirements.

## Mandatory test cases
| ID | Test | Expected |
|---|---|---|
| T01 | register/login customer | successful auth, not admin |
| T02 | guest POST order | 401 |
| T03 | variant volume price/stock | independent values |
| T04 | stock quantity 0 or insufficient | 409, no order created/stock negative |
| T05 | simultaneous final-unit checkout | at most one succeeds |
| T06 | VIP-only on 10,000 | 9,000 |
| T07 | large-order-only on 20,000 | 19,000 |
| T08 | both on 20,000 | 17,100 |
| T09 | subtotal 14,999.99 even after VIP | large-order ineligible |
| T10 | cancel own processing order | success, stock restored once |
| T11 | repeat cancel | no second stock restoration |
| T12 | cancel shipped/delivered | rejected |
| T13 | review w/o delivered purchase | rejected |
| T14 | delivered purchaser review then edit | success, one review |
| T15 | another customer's review edit | denied |
| T16 | nonadmin change discounts/VIP | 403 |
| T17 | concurrent admin updates stale version | 409, no lost update |
| T18 | historic order unchanged when discount edited | snapshots preserved |
| T19 | compare same product twice/third | disallowed |
| T20 | administrator Store/Admin Panel navigation | same login, correct permissions |
| T21 | mocked lab list/filter/sort/page/form | all working using json-server |
| T22 | mobile desktop screenshot + keyboard dialog | matches available frames and accessible |

Do not report a test as passed until actually run, with exact command and outputs.
