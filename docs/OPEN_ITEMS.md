# Open items and implementation conventions — nonblocking

Owner has confirmed the core business policies. Do not repeat these as unanswered questions.

1. **Review deletion**: editing approved; deletion was not specified. Default: no delete endpoint.
2. **When purchased is sufficient for review**: owner said purchasers only; engineering recommendation
   is only after **Delivered** order. It is the proposed implementation rule pending owner objection.
3. **Exact delivery form validation/date window**: assignment requires a date; no carrier integration or
   delivery cost calculation. Use straightforward input validation and do not claim guaranteed arrival.
4. **Admin reports Export**: Figma has Export, format/fields not specified. Recommend CSV, but obtain
   approval before promising it as a required functional export.
5. **Admin order status changed beyond core progression**: use processing/shipped/delivered/cancelled;
   transitions proposed in decisions. No refunds/backorders/rescheduling.
6. **JWT vs cookie session**: choose a secure mechanism appropriate to deployment and document it.
   Hash passwords with an established safe algorithm; keep session tokens secure.
7. **Exact Figma asset downloads/typography rendering**: links and node metadata provided; original
   assets may need Figma MCP/export. Do not claim pixel match without comparing actual frames.
8. **Selected 1 ml variants**: volume supported, but no requirement that *every* product has 1 ml.
9. **Admin Discount generic modal**: original visual says Create Discount and lists product/brand promos;
   owner rules forbid those features. Design adaptation should retain visual patterns, only two rule rows.

## Resolved cart policy

DEC-01 requires authentication for production Add to Cart. Guests who attempt to add an item return from Sign In to Product Details and explicitly confirm the add. The development-only mock cart remains separate.

## Out of scope
Card payments, delivery fee/tariff calculations, delivery-carrier integration, coupons/seasonal
discounts/brand promotions, production guest carts, localStorage cart fallback, post-login guest-cart merging, guest checkout, review by non-purchaser, additional admin roles,
3+ simultaneous compared products, manual rescheduling of unavailable orders.
