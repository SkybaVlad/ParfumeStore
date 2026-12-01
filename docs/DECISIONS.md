# Owner decisions — approved requirements (25 November 2026)

| ID | Area | Owner-approved rule |
|---|---|---|
| DEC-01 | Auth | Sign-in required for production Add to Cart, cart access, and checkout. |
| DEC-02 | Payments | Only pay on parcel receipt. No online payment gateway/card collection. |
| DEC-03 | Delivery | Customer enters delivery details/date; delivery fee calculation is out of scope. |
| DEC-04 | Stock | If chosen variant lacks requested units: reject with helpful "Sorry, this product is out of stock…" error. Never silently reorder or move delivery date. |
| DEC-05 | Products | One perfume has multiple purchasable volume variants, with price and inventory per volume. |
| DEC-06 | Reviews | Only purchasers may review; customer can modify own review. Authenticated user ID comes from server session/token. |
| DEC-07 | VIP | Only admins assign/unassign VIP manually. |
| DEC-08 | Discounts | Exactly two strategies. Editable VIP 10%; editable large-order 5% when original merchandise subtotal >= 15,000 ₴. |
| DEC-09 | Stacking | VIP and large-order both apply, **sequentially**. |
| DEC-10 | Orders | Customer can cancel own order when Processing; once Shipped/Delivered, cannot self-cancel. |
| DEC-11 | Comparison | Exactly two different perfumes. |
| DEC-12 | Admin | A single role `administrator`, all admins have access to Products, Orders, Discounts, Reports, users' VIP state. |
| DEC-13 | Admin consistency | Support multiple simultaneous admins and prevent lost updates. |
| DEC-14 | Navigation | Admin can switch from Admin Panel to regular Store and back, under same account. |
| DEC-15 | Stack | Team-operated PostgreSQL and FastAPI backend; HTML/SCSS/vanilla JS existing frontend conventions. |
| DEC-16 | Design | Updated Figma handoff includes desktop/mobile admin Products, Orders, Discounts and Reports screens. |
| DEC-17 | Checkout quote | Authenticated read-only quote, followed by explicit reconfirmation if payable amounts change. |
| DEC-18 | Order History | Authenticated historical reads, cursor pagination, and accessible inline details. |

## Production review access (DEC-06)

- Guests may read existing product reviews. A guest who selects **Write a Review** goes to Sign In with a validated, same-origin local return destination for the same Product Details page. Reject arbitrary external redirect destinations.
- After successful sign-in, return to Product Details. The customer must explicitly select **Write a Review** again. Sign-in never opens the form or submits a review automatically.
- Only authenticated customers with a qualifying purchase may submit a review. FastAPI derives the account identity from the authenticated session or token and verifies eligibility against authoritative order records. Client-supplied eligibility flags cannot authorize a write.
- Explain the qualifying-purchase requirement to an authenticated customer whose ineligibility is confirmed. If a request or service failure prevents verification, block submission, show an error, and offer **Retry**.
- FastAPI rejects a review submission from an authenticated but ineligible customer with HTTP `403 INELIGIBLE_REVIEW`. Existing error handling for other cases still applies.

The current Write a Review → Review Submitted interaction remains a clearly labeled development-only simulation until production authentication and review submission are available.

## Production cart authentication (DEC-01)

Production Add to Cart requires an authenticated customer. Guests may browse perfumes, select variants, and adjust the displayed quantity on Product Details. A guest attempting Add to Cart is directed to Sign In with a validated same-origin return destination restricted to Product Details. After sign-in, the customer must explicitly confirm Add to Cart before any cart write.

FastAPI authenticates every production cart endpoint and derives ownership from the current account. PostgreSQL persists the account cart. Guests cannot access account carts. Production has no guest cart, localStorage fallback, or post-login guest-cart merging. The development-only mock cart stays isolated from production. Checkout requires authentication and payment remains pay on delivery.

## Checkout quote and reconfirmation (DEC-17)

- Authenticated `GET /api/checkout/quote` returns current checkout amounts for the account cart with an ISO 8601 `quoted_at` timestamp and an opaque `quote_revision`. The quote is read-only, reserves no stock, and guarantees no future prices.
- Empty and blocked carts return HTTP 200 with a structured state and `final_total: null`. Only a ready quote can be submitted for order placement.
- Customers explicitly review the quote before submitting its revision to `POST /api/orders`. If authoritative payable amounts change, return HTTP `409 QUOTE_CHANGED` with a refreshed quote and create no order. Show the changed amounts and require a separate explicit confirmation before retrying with the refreshed revision.
- Order creation revalidates stock, prices, and discounts transactionally. Payment remains due upon receipt, and delivery fees stay out of scope. Desktop and mobile use the same authoritative amounts.

## Production Order History (DEC-18)

- Customers read their own historical orders through the authenticated list and detail routes. Use the existing `customer_order.order_id` as the customer-visible reference without an AR prefix. Read from saved order, item, and discount snapshots.
- Sort by `placed_at DESC, order_id DESC`. The list uses opaque, account-bound cursor pagination with a default limit of 20 and a maximum of 100. Serialize timestamps as ISO 8601 UTC and display storefront order dates in `Europe/Kyiv`.
- Production cards start collapsed. View Order and View Details open accessible, read-only details inline in the selected card, with at most one card expanded. Track Order remains unavailable until an actual tracking source and destination exist.
- The development-only Figma preview retains all four AR-prefixed reference orders and the initially expanded first card. Its reference payment and delivery content stays within the fixture. Production uses saved pay-on-delivery data.

## Calculation contract (implementation convention, clearly specified)
1. `subtotal = sum(unit_price * quantity)` of items before discounts (UAH, 2-decimal money).
2. Eligibility for large order is checked on **original subtotal**, not VIP-reduced amount.
3. If user is VIP, VIP deduction = round-to-cents(`subtotal * current vip_rate/100`).
4. If original subtotal >= active threshold, large-order deduction =
   round-to-cents(`(subtotal - vip_deduction) * current large_order_rate/100`).
5. `total = subtotal - vip_deduction - large_order_deduction`. Delivery fees are not computed.
6. Save rule rates/names/amounts at checkout in immutable order discount snapshots.
7. Financial rounding uses deterministic Decimal ROUND_HALF_UP, not binary floats.

**Example**: 20,000 UAH VIP customer eligible for both: VIP 2,000; large-order 900; total 17,100.

## Implementation defaults for unresolved details (not additional owner approvals)
- A qualifying purchase for a review is a **Delivered** order containing any variant of that perfume.
- One review per user+perfume, editable, no delete endpoint until requested.
- Proposed transitions: `processing -> shipped -> delivered`; `processing -> cancelled`.
- Inventory is decremented at order creation, restored *once* on processing cancellation.
- UAH only; local mock mode uses separate fixtures and no fake live metrics.

See `docs/OPEN_ITEMS.md` for the few remaining small policy clarifications.
