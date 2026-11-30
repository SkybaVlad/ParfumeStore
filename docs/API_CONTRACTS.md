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

## Product reviews (DEC-06)

`GET /api/products/{id}/reviews` is public. A guest selecting **Write a Review** is directed by the frontend to Sign In with a validated, same-origin local return destination for the same Product Details page. Successful sign-in returns to that page and waits for the customer to select **Write a Review** again. The frontend does not open the form or submit a review automatically.

FastAPI checks authentication and purchase eligibility on both `POST /api/products/{id}/reviews` and `PATCH /api/products/{id}/reviews/me`. It derives the reviewer identity from the session or token and checks authoritative order records for the requested perfume. The request body has no reviewer account ID or eligibility flag. The existing implementation default is a delivered order containing any variant of that perfume. One review is allowed per account and perfume. Editing applies only to the caller's own review.

| HTTP | Code | Condition | Details |
| --- | --- | --- | --- |
| 401 | `AUTH_REQUIRED` | Authentication is missing or invalid on a review write | `{}` |
| 403 | `INELIGIBLE_REVIEW` | The authenticated customer has no qualifying purchase for this perfume | `{}` |

Use the existing `{"error":{"code":"...","message":"...","details":{}}}` envelope. For `INELIGIBLE_REVIEW`, provide a human-readable explanation that a qualifying purchase is required. If a request or service failure prevents verification, reject the write without recording a review. The frontend shows a verification error and offers **Retry**. Reserve `INELIGIBLE_REVIEW` for confirmed ineligibility. Existing validation, missing-resource, and duplicate-review responses still apply.

## Shopping Cart (proposed)

Production Add to Cart requires an authenticated customer. Guests may browse perfumes, select variants, and adjust the displayed quantity on Product Details. A guest attempting Add to Cart is directed to Sign In with a validated same-origin return destination restricted to Product Details. After sign-in, the customer must explicitly confirm Add to Cart before any cart write. Unauthenticated cart API requests return `401 AUTH_REQUIRED`.

FastAPI authenticates every production cart endpoint and derives ownership from the current account. PostgreSQL persists the account cart. Guests cannot access account carts. Production has no guest cart, localStorage fallback, or post-login guest-cart merging. The development-only mock cart stays isolated from production. Checkout requires authentication and payment remains pay on delivery. Mock cart data must never be sent to FastAPI.

All three routes require an authenticated, active customer or administrator acting as a customer. FastAPI derives cart ownership from the authenticated identity. Requests carry no user or cart ID. Cart responses use `Cache-Control: no-store`.

PostgreSQL `BIGINT` IDs are canonical positive decimal strings in JSON and in the `variant_id` path segment. Valid IDs contain only ASCII digits, have no leading zero, and fall within `1`–`9223372036854775807`. Serialize IDs as strings on the server before JSON encoding, and keep them as strings throughout the client. The json-server IDs `golden-reverie` and `golden-reverie-50ml` belong to the temporary mock namespace and are invalid on the production cart routes.

### GET /api/cart

No request body. Returns `200 OK` with the caller's cart. An empty cart, including an account with no cart row yet, returns `{"items":[]}`. GET does not create a cart row. The array contains one line per variant, sorted by numeric variant ID ascending.

```json
{
  "items": [
    {
      "product_id": "9007199254740993",
      "variant_id": "9007199254740995",
      "quantity": 2,
      "product": {
        "slug": "golden-reverie",
        "name": "Golden Reverie",
        "brand": "AROMA",
        "concentration": "Eau de Parfum",
        "image": {"url": "/aroma/home/golden-reverie.jpg", "alt": "Golden Reverie perfume bottle"}
      },
      "volume_ml": 50,
      "unit_price": "4890.00",
      "currency": "UAH",
      "availability": {"status": "available", "available_quantity": 5}
    }
  ]
}
```

- All fields shown are required. `image` may be null if no product image exists. `unit_price` is the current nonnegative variant price in UAH as a decimal string with exactly two fractional digits. `volume_ml` and `quantity` are positive JSON integers.
- `availability.status` is `available` when an active product and variant have stock for the line quantity, `out_of_stock` when active with zero stock, `insufficient_stock` when active with some stock below the line quantity, or `inactive` when either the variant or its product is inactive. `available_quantity` is the current nonnegative stock count for active items and zero for inactive items.
- GET retains lines whose price or availability has changed. Inactive and understocked lines remain visible and removable. The schema's restrictive foreign key prevents a variant referenced by a cart line from being physically deleted, so a deleted variant does not appear as an orphan in GET.
- CartService maps each line to `{ productId: product_id, variantId: variant_id, quantity }` when hydrating CartState. Product details, prices, and availability are server snapshots for display and stay outside CartState. Adding an item does not reserve stock or lock a price. FastAPI owns current price and stock validation, discount eligibility and calculation, and transactional checkout revalidation. These routes provide no discount or checkout total.

### PUT /api/cart/items/{variant_id}

Request body is exactly `{"quantity":2}` with `Content-Type: application/json`. Quantity is an absolute value, expressed as a JSON integer from `1` to `2147483647`. Reject strings, booleans, fractional values, null, missing quantity, and extra keys. Quantity zero is invalid and removal uses DELETE.

Create the caller's cart on the first successful write, then insert or replace its line for the variant. Repeating a successful request sets the same quantity when current validation still passes. For an explicit addition to an existing account cart line, the client sends the resulting absolute quantity from CartState. Validate the current product and variant activity and confirm that stock covers the requested quantity. Successful writes are atomic and return `200 OK` with the updated cart in the GET shape. Rejected writes leave the cart unchanged.

### DELETE /api/cart/items/{variant_id}

No request body. Remove the caller's line and return `204 No Content` with an empty body. This also succeeds if the caller has no cart or the line is already absent, including for an unknown or deleted variant ID. An inactive or understocked line can always be removed. DELETE does not create a cart row.

### Cart errors

Use `{"error":{"code":"...","message":"...","details":{}}}` for all errors below. `message` is human-readable, `code` is stable, and `details` is always an object.

| HTTP | Code | Condition | Details |
| --- | --- | --- | --- |
| 401 | `AUTH_REQUIRED` | Credentials missing, expired or invalid, or account inactive | `{}` |
| 404 | `VARIANT_NOT_FOUND` | PUT for a well-formed variant ID that does not exist, including a physically deleted variant | `{ "variant_id": "<id>" }` |
| 409 | `VARIANT_INACTIVE` | PUT for an inactive variant or product | `{ "variant_id": "<id>" }` |
| 409 | `OUT_OF_STOCK` | PUT requests more than current stock, including zero available units | `{ "variant_id": "<id>", "requested_quantity": 2, "available_quantity": 1 }` |
| 422 | `VALIDATION_ERROR` | Invalid path ID, malformed PUT JSON, invalid PUT fields, or unexpected body on GET or DELETE | `{ "field": "variant_id" }`, `{ "field": "quantity" }`, or `{ "field": "body" }` for body-level failures |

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
- `401` missing/invalid auth. Review writes use `401 AUTH_REQUIRED`.
- `403` valid user lacks admin or ownership permissions. Confirmed purchase ineligibility for a review uses `403 INELIGIBLE_REVIEW`.
- `404` missing/inaccessible resource. `409 OUT_OF_STOCK`, `409 CONFLICTING_UPDATE`,
  `409 REVIEW_ALREADY_EXISTS`, and `409 ORDER_NOT_CANCELLABLE` remain applicable.
- `422` invalid data/quantity/date/rate.
- Never leak another user's order details, email/password hash or auth tokens.
- Use Pydantic response DTOs; no raw ORM objects that expose private fields.

## Tests/DTOs to define in first backend phase
- Auth and RBAC; product variants, filters; money calculations.
- Repeated order submission idempotency; insufficient stock; concurrent checkout; cancellation race.
- Discount changes don't retroactively alter history; multi-admin stale-version conflicts.
- Review with delivered purchase only; edit self; duplicate and foreign edit blocked.
