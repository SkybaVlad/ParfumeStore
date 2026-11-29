# Owner decisions — approved requirements (25 November 2026)

| ID | Area | Owner-approved rule |
|---|---|---|
| DEC-01 | Auth | Account creation/sign-in required before checkout; no guest orders. |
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
