# Proposed FastAPI API contract — routes not yet implemented

Prefix `/api` is a recommendation, not a claim existing repo has these endpoints.
Use consistent JSON errors: `{ "error": {"code": "...", "message": "...", "details": { ... } } }`.

## Public GET
- `GET /api/products?search=&brand=&volume_ml=&min_price=&max_price=&sort=&page=&page_size=`
- `GET /api/products/{id}` (images, notes, available variants, rating aggregate)
- `GET /api/products/{id}/reviews`
- `GET /api/brands`, `GET /api/notes`
- `GET /api/discounts/public-summary` (optional descriptive policy text, no privileged info)

## Authenticated
- `POST /api/auth/register` -> creates **customer**, never admin/VIP from client payload.
- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, `PATCH /api/me`
- `GET /api/cart`, `PUT /api/cart/items/{variant_id}` body `{quantity}`,
  `DELETE /api/cart/items/{variant_id}`.
- `POST /api/orders` -> delivery name/email/phone/address/company/method/date, optional
  client_request_id. No `user_id`, price, discount, payment card data or delivery fee accepted.
  Response has server-calculated order summary, status `processing`, payment `pay_on_delivery`.
- `GET /api/orders`, `GET /api/orders/{id}`, `POST /api/orders/{id}/cancel` (owner+processing only).
- `POST /api/products/{id}/reviews` `{rating, review_title, review_text, display_name}`,
  `PATCH /api/products/{id}/reviews/me` same editable fields.
- `GET /api/compare?first={id}&second={id}` optional convenience; UI accepts exactly two unique IDs.

## Administrator only
- `GET/POST/PATCH /api/admin/products`, `GET/PATCH /api/admin/products/{id}`,
  variants and images managed through nested paths, with version preconditions.
- `GET /api/admin/orders`, `GET /api/admin/orders/{id}`,
  `PATCH /api/admin/orders/{id}/status` `{new_status, expected_version}`.
- `GET /api/admin/discounts` -> exactly two rules;
  `PATCH /api/admin/discounts/{strategy}` rate/threshold/active/version.
  **No create-third-discount endpoint.**
- `PATCH /api/admin/users/{id}/vip` `{is_vip, expected_version}`.
- `GET /api/admin/reports?from=&to=`, optional CSV export if owner approves format later.
- `GET /api/admin/audit` optional protected admin audit view, if included in UI scope.

## Error/authorization matrix
- `401` missing/invalid auth; `403` valid user lacks admin/ownership/eligible review.
- `404` missing/inaccessible resource; `409 OUT_OF_STOCK`, `409 CONFLICTING_UPDATE`,
  `409 REVIEW_ALREADY_EXISTS`, `409 ORDER_NOT_CANCELLABLE`, `409 INELIGIBLE_REVIEW`
  (or a consistent 403 for ineligible review; choose and document).
- `422` invalid data/quantity/date/rate.
- Never leak another user's order details, email/password hash or auth tokens.
- Use Pydantic response DTOs; no raw ORM objects that expose private fields.

## Tests/DTOs to define in first backend phase
- Auth and RBAC; product variants, filters; money calculations.
- Repeated order submission idempotency; insufficient stock; concurrent checkout; cancellation race.
- Discount changes don't retroactively alter history; multi-admin stale-version conflicts.
- Review with delivered purchase only; edit self; duplicate and foreign edit blocked.
