# Database — proposed fresh PostgreSQL schema

## Files
- `database/schema_final_proposal.sql` — full PostgreSQL DDL, intended for a **new empty DB** only.
- `database/seed_initial_policies.sql` — initial admin-editable discount settings.
- `database/schema_original_reference.sql` — original supplied eight-table academic schema, retained.
- `database/AROMA_PostgreSQL_Design_Final.docx` — readable Word deliverable with full SQL.

## Table inventory
1. `app_user`: login, role customer/administrator, manually managed VIP, version.
2. `brand`: perfume brand.
3. `product`: perfume identity, description/concentration/target group.
4. `product_variant`: specific available volume (ml), SKU, price, stock, independent active state, version.
5. `product_image`: referenced original images.
6. `fragrance_note`: note dictionary.
7. `product_fragrance_note`: top/heart/base relationships.
8. `cart`: per-user persistent cart.
9. `cart_item`: cart variants and quantities.
10. `discount`: **exactly two** policy rows (vip_customer/large_order), active/rate/threshold/version.
11. `customer_order`: payment on delivery, delivery details/date, status, subtotal/discounts/final, optional idempotency request key, version.
12. `order_item`: immutable snapshots of items and purchase prices.
13. `order_discount`: immutable applied strategy/rate/base/amount snapshots.
14. `review`: verified-purchase reviews, edit timestamps, user+perfume uniqueness.
15. `order_status_history`: status transition history, actor and reason.
16. `admin_audit_log`: significant admin actions.

Sixteen tables; optimized for current scope (no payment gateways, brand campaigns, coupon
promotions, delivery tariffs or shipping integration). `BIGINT` identities; money `NUMERIC(12,2)`.
All SQL dates are timestamptz/DATE as appropriate.

## Important transaction/authorization logic outside SQL
- FastAPI must validate logged-in identity; FK is not authentication.
- Check review eligibility using delivered order + item -> variant -> product join before insert/update.
- Lock inventory rows in fixed variant-ID order on checkout, verify all stock, decrement and create
  order/items/discounts/history in one transaction. 409 `OUT_OF_STOCK` on failure.
- Cancellation locks `customer_order`; allow only `processing`, update to `cancelled`, increment each
  variant stock exactly once, append history, all in one transaction.
- In multi-admin workflows use version comparison or row locks; 409 on stale writes, with current
  data returned/available for refresh. Log significant actions.
- Calculate monetary amounts in FastAPI using Decimal and ROUND_HALF_UP; never float.
- Discounts are sampled from **current** config when order placed. Store immutable applied details.
- No shipping charges calculated; order total = merchandise subtotal less two possible discounts.
- Application rejects invalid status transitions, role edits and cross-user reads.
- Never delete sold product variants / referenced users casually. Prefer `is_active = false`.

## Migration execution
1. Only after explicit approval: create isolated empty PostgreSQL DB (not current team DB).
2. Run `schema_final_proposal.sql` via psql, then `seed_initial_policies.sql`.
3. Test constraint behavior / full order transaction and compare schema with ORM models.
4. Existing data requires a dedicated reviewed migration; **do not DROP/CREATE live tables**.
