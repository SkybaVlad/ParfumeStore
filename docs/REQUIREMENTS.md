# AROMA functional and nonfunctional specification

## Actors / authorization
- Visitor: browse Home, Catalog, Details, Compare, and read reviews.
- Authenticated customer: all visitor features + Cart, Checkout, Profile, own Orders, eligible reviews.
- Administrator: same customer permissions plus Products, Orders, Discounts, Reports, VIP management and interface switching.
- Permission checks run in FastAPI on every protected action; UI hiding is not security.
- Customers may read public product reviews and edit only their own reviews. Order and cart access is limited to the account owner. Administrators can inspect orders for operations.

## Screens mapped to Figma (full node inventory in the supplied design spec)
| Screen | Main behaviors |
|---|---|
| Home | Hero, featured perfumes, Shop Now; responsive header/footer |
| Catalog | Search, brand/price/volume filters, sorting, pagination and cards |
| Compare | Exactly two perfumes side-by-side; compare notes, ratings, prices and volumes |
| Registration | Full name/email/password/confirmation; validation; email uniqueness |
| Sign In | Login/logout; registration link; forgot-password is visual only unless flow specified |
| Perfume Details | Gallery, notes, details, variant size/price/stock, authenticated Add to Cart, reviews, recommendations |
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
- `FR-REV-01`: FastAPI derives the reviewer identity from the authenticated session or token and verifies a qualifying purchase of the perfume on create and edit. The current implementation default is a prior **delivered** order containing any variant of that perfume. One review is allowed per user and perfume.
- `FR-REV-02`: rating integer 1–5; review editing preserves created date and updates modification date.

- `FR-REV-03`: Guests may read existing product reviews. When a guest selects **Write a Review**, send them to Sign In with a validated, same-origin local return destination for the same Product Details page. After successful sign-in, return to that page and wait for an explicit **Write a Review** action before checking eligibility and opening the form for an eligible customer. Sign-in does not open the form or submit a review.
- `FR-REV-04`: Explain the qualifying-purchase requirement when the customer is confirmed ineligible. If a request or service failure prevents eligibility verification, block submission, show an error, and offer **Retry**. FastAPI rejects submissions from authenticated but ineligible customers with HTTP `403 INELIGIBLE_REVIEW`.

The current Write a Review → Review Submitted interaction is a clearly labeled development-only simulation. Production review creation and editing require FastAPI authentication and review endpoints.

### Production cart

- `FR-CART-01`: Production Add to Cart requires an authenticated customer. Guests may browse perfumes, select variants, and adjust the displayed quantity on Product Details. A guest attempting Add to Cart is directed to Sign In with a validated same-origin return destination restricted to Product Details. After sign-in, the customer must explicitly confirm Add to Cart before any cart write.
- `FR-CART-02`: FastAPI authenticates every production cart endpoint and derives ownership from the current account. PostgreSQL persists the account cart. Guests cannot access account carts. Production has no guest cart, localStorage fallback, or post-login guest-cart merging. The development-only mock cart stays isolated from production. Checkout requires authentication and payment remains pay on delivery.

### Checkout / order
- `FR-ORD-01`: unauthenticated checkout sends to sign-in/register then resumes intended flow.
- `FR-ORD-02`: backend validates variants, quantities, availability, current prices, delivery inputs, and applicable discounts.
- `FR-ORD-03`: lock variant inventory and revalidate stock, current prices, and discounts in the order creation transaction. Reject insufficient stock atomically.
- `FR-ORD-04`: return structured 409 with `OUT_OF_STOCK`, product/variant identifier and user-friendly message.
- `FR-ORD-05`: no guest, no card fields; payment method fixed to pay-on-delivery; no delivery-price arithmetic.
- `FR-ORD-06`: persist item price/name/volume snapshots, two discount snapshots and order status history.
- `FR-ORD-07`: customer can cancel own processing order; stock restored once, with race-safe status check.
- `FR-ORD-08`: stale/retried order creation should not double-purchase (optional client request ID).
- `FR-ORD-09`: authenticated checkout obtains a read-only quote for the account cart before Place Order. The quote reserves no stock and guarantees no future price. Empty or blocked carts show their blocking reasons and prevent ordering.
- `FR-ORD-10`: submit the explicitly reviewed quote revision. If the server returns `409 QUOTE_CHANGED`, show the refreshed quote and changed amounts. Require a separate explicit customer confirmation before retrying with the refreshed revision. The rejected attempt creates no order.
- `FR-ORD-11`: render the same server-provided quote amounts and discount breakdown on desktop and mobile. Static Figma example amounts serve only as visual references.

### Production Order History (DEC-18)
- `FR-HIST-01`: require authentication and scope storefront order reads to the caller's own account.
- `FR-HIST-02`: show purchase-time item snapshots and authoritative saved order amounts. Later edits to Profile, products, addresses, prices, or discounts must leave historical recipient, shipping, payment, and monetary data unchanged.
- `FR-HIST-03`: list orders newest first by placement time and descending order ID, with cursor pagination. Use the existing order ID as the customer-visible reference and show order dates in `Europe/Kyiv`.
- `FR-HIST-04`: start with every production card collapsed. View Order and View Details open accessible, keyboard-operable read-only details inline in the selected card and expose the expanded state to assistive technology. At most one card is expanded.
- `FR-HIST-05`: show saved pay-on-delivery information. Track Order remains unavailable until a real source and destination exist. The four AR-prefixed development fixtures, including the initially open first card, remain visual reference data only.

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
