# AROMA functional and nonfunctional specification

## Actors / authorization
- Visitor: browse Home, Catalog, Details, Compare, and read reviews.
- Authenticated customer: all visitor features + Cart, Checkout, Profile, own Orders, eligible reviews.
- Administrator: same customer permissions plus Products, Orders, Discounts, Reports, VIP management and interface switching.
- Permission checks run in FastAPI on every protected action; UI hiding is not security.
- Customer cannot read/change another customer's order/cart/review; administrators can inspect orders for operations.

## Screens mapped to Figma (full node inventory in the supplied design spec)
| Screen | Main behaviors |
|---|---|
| Home | Hero, featured perfumes, Shop Now; responsive header/footer |
| Catalog | Search, brand/price/volume filters, sorting, pagination and cards |
| Compare | Exactly two perfumes side-by-side; compare notes, ratings, prices and volumes |
| Registration | Full name/email/password/confirmation; validation; email uniqueness |
| Sign In | Login/logout; registration link; forgot-password is visual only unless flow specified |
| Perfume Details | Gallery, notes, details, variant size/price/stock, add cart, reviews, recommendations |
| Shopping Cart | Variant-specific lines, editable quantities, remove, order summary, checkout link |
| Checkout | Login required; contact, delivery address/company/method/date, pay-on-delivery fixed, server totals |
| Profile | Editable personal details, own order history and statuses |
| Admin / Products | List/search/filter/edit product, variants, images, stock; favor deactivate over deleting sold products |
| Admin / Orders | List/search/filter/paginate; details modal; admin-only status actions |
| Admin / Discounts | Two rule rows (VIP and large order), editable percent and threshold; no campaign creation |
| Admin / Reports | Real server-generated revenue, order counts/statuses, top perfumes and discount usage; date filter |
| Review dialogs | Only qualifying signed-in purchasers; rating and review body/title/display name, editing |

## Detailed workflows and acceptance criteria

### Catalog/product
- `FR-CAT-01`: query/paginate/sort filter products and variants from API or course mock.
- `FR-CAT-02`: price, stock and volume derived from chosen variant; never mix stock across volumes.
- `FR-CAT-03`: product card links reliably to detail; image alt text and responsive srcset/webp.
- `FR-COMP-01`: two different products required; third selection must replace one with user confirmation
  or be rejected consistently; never silently show three.

**Lab 4 Catalog variant filtering**

- Price and Volume default to All (empty option values). With both set to All, include every perfume,
  including records with incomplete variant data. With one selected filter, apply only that condition.
- For a specific price or volume filter, require a valid, active, in-stock variant. When both filters are
  selected, the same variant must satisfy both. Volume option values are in millilitres.
- Price Range values are in UAH. The lower bound is inclusive and the upper bound is exclusive for
  `0-1000`, `1000-2000`, `2000-4000`, `4000-7000`, and `7000-10000`.
  The value `10000-plus` has an inclusive lower bound and no upper bound. These bounds include prices
  with kopiykas.
- Display the volume and price of the preferred eligible variant, using only matching variants when a
  price or volume filter is active. Prefer 50 ml when eligible, otherwise use the smallest eligible
  volume. If none is eligible in the All view, show unavailable details. Keep one card per perfume
  through filtering and sorting.

### Authentication/reviews
- `FR-AUTH-01`: password hashes never plaintext; validate unique case-insensitive email.
- `FR-AUTH-02`: no self-registration as administrator and no client-controlled VIP state.
- `FR-REV-01`: review create/edit requires identity and a prior **delivered** order for this perfume
  (recommendation/initial rule); one row per user/perfume.
- `FR-REV-02`: rating integer 1–5; review editing preserves created date and updates modification date.

### Checkout / order
- `FR-ORD-01`: unauthenticated checkout sends to sign-in/register then resumes intended flow.
- `FR-ORD-02`: backend validates variants, quantities, availability, current prices, delivery inputs.
- `FR-ORD-03`: lock variant inventory in a database transaction, reject insufficient stock atomically.
- `FR-ORD-04`: return structured 409 with `OUT_OF_STOCK`, product/variant identifier and user-friendly message.
- `FR-ORD-05`: no guest, no card fields; payment method fixed to pay-on-delivery; no delivery-price arithmetic.
- `FR-ORD-06`: persist item price/name/volume snapshots, two discount snapshots and order status history.
- `FR-ORD-07`: customer can cancel own processing order; stock restored once, with race-safe status check.
- `FR-ORD-08`: stale/retried order creation should not double-purchase (optional client request ID).

### Discounts
- `FR-DISC-01`: config has exactly VIP and large-order policies; initial rates 10%, 5%, threshold 15000 UAH.
- `FR-DISC-02`: only administrators edit rates/threshold, enable/disable rules and VIP user state.
- `FR-DISC-03`: sequential calculation; original subtotal sets eligibility; persist immutable historical amounts.
- `FR-DISC-04`: disallow third discount/promotion type despite generic Figma admin modal text.

### Administration
- `FR-ADM-01`: one admin role with access to all management pages.
- `FR-ADM-02`: edit conflicts produce meaningful response, e.g. `409 CONFLICTING_UPDATE`; refresh to retry.
- `FR-ADM-03`: business-changing admin actions logged with actor, target, change metadata and timestamp.
- `FR-ADM-04`: admin Store/Admin Panel links keep the same login session.
- `FR-ADM-05`: Reports computed from actual persisted orders; never treat Figma example KPI numbers as production truth.

## Nonfunctional
- `NFR-01`: English UI text, labels, placeholders, aria labels as specified in Web Labs.
- `NFR-02`: Figma-faithful Desktop 1440px and Mobile 360px; responsive also 768px and 1280+.
- `NFR-03`: SCSS (variables/mixins/functions), BEM, 7-1 structure; semantic HTML.
- `NFR-04`: keyboard-operable navigation, visible focus, accessible dialogs/validation/errors.
- `NFR-05`: SQL transactions and server validation for financial and inventory correctness.
- `NFR-06`: no secrets checked into git, no sensitive data logged.
- `NFR-07`: meaningful loading/empty/error UI; api errors map to friendly UI copy.
- `NFR-08`: unit/integration/smoke/regression tests plus documented commands and expected outcomes.
- `NFR-09`: Web Lab 4 remains demonstrable using local json-server and axios, alongside FastAPI mode.
