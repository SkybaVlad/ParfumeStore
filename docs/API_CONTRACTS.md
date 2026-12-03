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
- `GET /api/checkout/quote` -> read-only quote for the authenticated account cart (DEC-17).
- `POST /api/orders` -> reviewed `quote_revision`, delivery name/email/phone/address/company/method/date, and optional `client_request_id`. See Checkout and order placement below.
- `GET /api/orders`, `GET /api/orders/{id}` -> owner-scoped historical reads (DEC-18). See Authenticated Order History below.
- `POST /api/orders/{id}/cancel` (owner+processing only).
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

## Checkout and order placement (DEC-17, proposed)

### GET /api/checkout/quote

No request body. FastAPI derives cart ownership from the authenticated active customer or administrator acting as a customer. Missing, expired, or invalid credentials and inactive accounts return `401 AUTH_REQUIRED` in the standard error envelope. Quote responses use `Cache-Control: no-store`. This read does not create a cart or order, reserve stock, or guarantee future prices.

| Field | Contract |
| --- | --- |
| `quoted_at` | ISO 8601 timestamp with timezone for the server snapshot. |
| `quote_revision` | Opaque string identifying the reviewed snapshot. The client stores and submits it unchanged. |
| `status` | `ready` for a nonempty quotable cart, `empty` for a cart with no lines, or `blocked` for a cart with blocking issues. All three return HTTP 200. |
| `currency`, `payment_method` | `UAH` and `pay_on_delivery`. |
| `items` | One line per account cart variant. Reuse the `GET /api/cart` line shape, including `product_id`, `variant_id`, product name and display metadata, nullable `product.image` with `url` and `alt` when present, `volume_ml`, `quantity`, current `unit_price`, line `currency`, and `availability` with `status` and `available_quantity`. Add `line_subtotal` for the requested quantity at the current unit price. |
| `merchandise_subtotal` | Sum of line subtotals before discounts when all line prices are known. Use `"0.00"` for an empty cart and `null` if a blocked cart cannot be fully priced. |
| `discounts` | Applied deductions in calculation order. Each entry has `strategy` (`vip_customer` or `large_order`), `rate` as a percentage, `base`, and `amount`. Empty and blocked quotes use an empty array. |
| `final_total` | Merchandise subtotal less deductions for a ready quote. `null` for empty or blocked quotes, which cannot be submitted for placement. |
| `blockers` | Empty for a ready quote. Otherwise, structured entries with `code`, human-readable `message`, and `details`. Use `EMPTY_CART` for an empty cart, `VARIANT_INACTIVE` for an inactive variant or product, and `OUT_OF_STOCK` for zero or insufficient stock. Variant details identify `product_id`, `variant_id`, `requested_quantity`, and `available_quantity`. |

IDs in lines and blockers follow the existing canonical PostgreSQL `BIGINT` decimal-string contract, including its positive range and prohibition on leading zeros. Use exactly two fractional digits in monetary strings and percent rates. Quantities and volumes remain JSON integers. For blocked quotes keep all cart lines visible, including inactive and understocked lines. Keep any known price and line subtotal and use `null` for an unavailable amount, never a fabricated zero. Reuse the Cart availability states `available`, `inactive`, `out_of_stock`, and `insufficient_stock`.

For a ready quote, each line subtotal equals unit price times requested quantity. Apply the current configured policies using the original merchandise subtotal to check large-order eligibility. The initial rates and threshold are 10% VIP and 5% large order at 15,000 UAH. Apply VIP first, then apply the large-order rate to the VIP-reduced subtotal, rounding each deduction to cents with Decimal `ROUND_HALF_UP`. The resulting final total reconciles with the merchandise subtotal and deductions. Delivery fees are outside the approved pricing scope. Desktop and mobile render the same server-provided amounts and discount breakdown. The static Figma example provides visual reference data only.

#### Ready quote example

```json
{
  "quoted_at": "2026-12-01T10:00:00Z",
  "quote_revision": "qr_7vA",
  "status": "ready",
  "currency": "UAH",
  "payment_method": "pay_on_delivery",
  "items": [
    {
      "product_id": "9007199254740993",
      "variant_id": "9007199254740995",
      "product": {
        "slug": "golden-reverie",
        "name": "Golden Reverie",
        "brand": "AROMA",
        "concentration": "Eau de Parfum",
        "image": null
      },
      "volume_ml": 50,
      "quantity": 2,
      "unit_price": "10000.00",
      "line_subtotal": "20000.00",
      "currency": "UAH",
      "availability": {"status": "available", "available_quantity": 5}
    }
  ],
  "merchandise_subtotal": "20000.00",
  "discounts": [
    {"strategy": "vip_customer", "rate": "10.00", "base": "20000.00", "amount": "2000.00"},
    {"strategy": "large_order", "rate": "5.00", "base": "18000.00", "amount": "900.00"}
  ],
  "final_total": "17100.00",
  "blockers": []
}
```

#### Empty quote example (HTTP 200)

```json
{
  "quoted_at": "2026-12-01T10:00:00Z",
  "quote_revision": "qr_9cE",
  "status": "empty",
  "currency": "UAH",
  "payment_method": "pay_on_delivery",
  "items": [],
  "merchandise_subtotal": "0.00",
  "discounts": [],
  "final_total": null,
  "blockers": [{"code": "EMPTY_CART", "message": "Your cart is empty.", "details": {}}]
}
```

### POST /api/orders

The authenticated customer submits the `quote_revision` they explicitly reviewed along with the existing delivery fields. The optional UUID `client_request_id` retains account-scoped idempotency. Replaying a successfully committed submission with the same request ID must not create a second order or deduct stock again. The server derives account ownership and amounts. The request accepts no account IDs, client prices, discounts, totals, payment card data, or delivery fees.

In one order creation transaction, lock inventory in deterministic variant-ID order and revalidate current cart quantities, availability, prices, delivery inputs, and applicable discounts. A successful response contains the authoritative order summary, `processing` status, and `pay_on_delivery`. Persist item and discount snapshots and decrement stock atomically.

| HTTP | Code | Condition and details |
| --- | --- | --- |
| 401 | `AUTH_REQUIRED` | The authenticated account is absent, invalid, expired, or inactive. Details are `{}`. |
| 409 | `OUT_OF_STOCK` | Locked stock cannot satisfy the requested quantity. Return a user-friendly message and details containing `variant_id`, `requested_quantity`, and `available_quantity`. Reject the order atomically. |
| 409 | `QUOTE_CHANGED` | Authoritative payable amounts differ from the reviewed revision. Include the full current quote in `error.details.quote`. Create no order, decrement no inventory, and commit no successful submission record for this attempt. |

After `QUOTE_CHANGED`, display the refreshed quote and changed amounts. A separate explicit customer confirmation is required before retrying with the refreshed revision. An empty or blocked refreshed quote prevents retry until the cart can produce a ready quote.

**Implementation proposal, pending approval.** Use an account-bound opaque revision that lets the server verify the reviewed cart lines and displayed payable amounts, without requiring new storage or a fixed expiry in this contract. Compare those amounts against the transactionally revalidated state. On an already committed idempotent replay, return the existing order before checking quote freshness. For a new attempt with both insufficient stock and changed amounts, prefer `OUT_OF_STOCK` because stock blocks placement. Revision generation, invalid revision handling, and precedence for simultaneous failures require approval before implementation.

#### Changed quote example (HTTP 409)

The unit price in the ready quote above increases from 10,000.00 UAH to 11,000.00 UAH before order placement.

```json
{
  "error": {
    "code": "QUOTE_CHANGED",
    "message": "Your order amounts changed. Review the updated quote before placing your order.",
    "details": {
      "quote": {
        "quoted_at": "2026-12-01T10:02:00Z",
        "quote_revision": "qr_2pK",
        "status": "ready",
        "currency": "UAH",
        "payment_method": "pay_on_delivery",
        "items": [
          {
            "product_id": "9007199254740993",
            "variant_id": "9007199254740995",
            "product": {
              "slug": "golden-reverie",
              "name": "Golden Reverie",
              "brand": "AROMA",
              "concentration": "Eau de Parfum",
              "image": null
            },
            "volume_ml": 50,
            "quantity": 2,
            "unit_price": "11000.00",
            "line_subtotal": "22000.00",
            "currency": "UAH",
            "availability": {"status": "available", "available_quantity": 5}
          }
        ],
        "merchandise_subtotal": "22000.00",
        "discounts": [
          {"strategy": "vip_customer", "rate": "10.00", "base": "22000.00", "amount": "2200.00"},
          {"strategy": "large_order", "rate": "5.00", "base": "19800.00", "amount": "990.00"}
        ],
        "final_total": "18810.00",
        "blockers": []
      }
    }
  }
}
```

## Authenticated Order History (DEC-18)

These contracts define the two previously listed read routes. FastAPI authenticates the caller before validating inputs or looking up an order. Both reads derive ownership from the authenticated account, accept no account identifier, and scope lookups to `customer_order.user_id`. The detail lookup matches both `user_id` and `order_id`. Administrative access to other accounts' orders uses the existing admin routes.

### GET /api/orders

- Optional `limit` is a positive integer from 1 through 100. It defaults to 20. Out-of-range or malformed values are rejected.
- Optional `cursor` continues from a previous page. Tokens are opaque to the frontend and bound to the authenticated account. The client passes the token back unchanged.
- Sort by `placed_at DESC, order_id DESC`. Continue strictly after the last returned pair in that ordering. Cursor handling preserves the precision of the stored timestamp and the full order ID.
- Return `200 OK` with `orders` and `pagination`. The latter contains the effective integer `limit` and a nullable `next_cursor`. Return `null` when no further page exists. Cards can be rendered from these rows without a detail request per order.

#### Shared order fields

| Field | Source and representation |
| --- | --- |
| `order_id` | `customer_order.order_id`, a canonical positive PostgreSQL `BIGINT` decimal string. Use it as the production customer-visible order reference without a prefix. |
| `placed_at` | `customer_order.placed_at`, serialized as an ISO 8601 UTC timestamp. The storefront displays the order date in `Europe/Kyiv`. |
| `order_status` | `customer_order.order_status`: `processing`, `shipped`, `delivered`, or `cancelled`. |
| `currency` | Fixed `UAH`. |
| `items` | Saved `order_item` rows. Each contains `product_name_at_purchase`, `volume_ml_at_purchase`, `quantity`, `unit_price_at_purchase`, and server-derived `line_subtotal`. Volume in ml and quantity are JSON integers. |
| `totals` | Saved `customer_order.subtotal`, `discount_amount`, and `total_order_price` with the same field names. `total_order_price` is the authoritative final total. |

Serialize PostgreSQL `BIGINT` identifiers as strings before JSON encoding and keep them as strings throughout frontend use. Serialize all monetary values as strings with exactly two fractional digits. Compute the pre-discount `line_subtotal` from saved quantity times saved unit price using exact Decimal arithmetic. Return persisted order totals directly. Catalog prices, current discount settings, mutable customer data, and later Profile edits do not change historical order data. Order reads add no delivery fees or discount policies.

#### List example (HTTP 200, `?limit=2`)

```json
{
  "orders": [
    {
      "order_id": "9007199254741094",
      "placed_at": "2026-11-09T10:30:00Z",
      "order_status": "processing",
      "currency": "UAH",
      "items": [
        {
          "product_name_at_purchase": "Golden Reverie",
          "volume_ml_at_purchase": 50,
          "quantity": 2,
          "unit_price_at_purchase": "4500.00",
          "line_subtotal": "9000.00"
        }
      ],
      "totals": {
        "subtotal": "9000.00",
        "discount_amount": "900.00",
        "total_order_price": "8100.00"
      }
    },
    {
      "order_id": "9007199254741093",
      "placed_at": "2026-11-09T10:30:00Z",
      "order_status": "shipped",
      "currency": "UAH",
      "items": [
        {
          "product_name_at_purchase": "Santal Dusk",
          "volume_ml_at_purchase": 50,
          "quantity": 1,
          "unit_price_at_purchase": "5000.00",
          "line_subtotal": "5000.00"
        }
      ],
      "totals": {
        "subtotal": "5000.00",
        "discount_amount": "0.00",
        "total_order_price": "5000.00"
      }
    }
  ],
  "pagination": {
    "limit": 2,
    "next_cursor": "opaque-example-token"
  }
}
```

#### Empty order history (HTTP 200)

```json
{
  "orders": [],
  "pagination": {
    "limit": 20,
    "next_cursor": null
  }
}
```

### GET /api/orders/{id}

Return `200 OK` with the same order object as the list entry plus the fields below. Use saved values associated with that order.

| Field | Source and representation |
| --- | --- |
| `recipient.receiver_full_name` | `customer_order.receiver_full_name`. |
| `delivery.delivery_address`, `delivery_company`, `delivery_method`, `requested_delivery_date` | Corresponding `customer_order` columns. The address is saved text. The requested date is ISO 8601 date-only (`YYYY-MM-DD`) and describes the customer's requested date. |
| `payment.payment_method`, `payment_status` | Corresponding `customer_order` columns. Method is `pay_on_delivery`. Status is `unpaid` or `paid_on_receipt`. The latter is permitted only for a delivered order. |
| `discounts` | Saved `order_discount` rows in application order: `vip_customer` first, then `large_order`, when present. Return `[]` if no discount was applied. Each entry preserves `strategy_at_purchase`, `percent_at_purchase`, `calculation_base`, and `applied_amount`. `percent_at_purchase` is a percentage string with two fractional digits, while `calculation_base` and `applied_amount` are UAH money strings. |

The detail response omits estimated arrival, a separate postcode field, card details, tracking, and preparation notes. The production storefront opens this response inline in the selected card. The static development fixture keeps its separate reference content.

#### Detail example (HTTP 200)

```json
{
  "order_id": "9007199254741094",
  "placed_at": "2026-11-09T10:30:00Z",
  "order_status": "processing",
  "currency": "UAH",
  "items": [
    {
      "product_name_at_purchase": "Golden Reverie",
      "volume_ml_at_purchase": 50,
      "quantity": 2,
      "unit_price_at_purchase": "4500.00",
      "line_subtotal": "9000.00"
    }
  ],
  "totals": {
    "subtotal": "9000.00",
    "discount_amount": "900.00",
    "total_order_price": "8100.00"
  },
  "recipient": {
    "receiver_full_name": "Sample Customer"
  },
  "delivery": {
    "delivery_address": "18 Example Street, Apt 12, Kyiv, 01001, Ukraine",
    "delivery_company": "Example Carrier",
    "delivery_method": "Standard delivery",
    "requested_delivery_date": "2026-11-12"
  },
  "payment": {
    "payment_method": "pay_on_delivery",
    "payment_status": "unpaid"
  },
  "discounts": [
    {
      "strategy_at_purchase": "vip_customer",
      "percent_at_purchase": "10.00",
      "calculation_base": "9000.00",
      "applied_amount": "900.00"
    }
  ]
}
```

### Order read errors

Use the existing JSON error envelope. Authenticate before reporting validation failures or order existence.

| HTTP | Code | Condition and details |
| --- | --- | --- |
| 401 | `AUTH_REQUIRED` | Missing, expired, or invalid credentials, or an inactive account. Details are `{}`. |
| 404 | `ORDER_NOT_FOUND` | Unknown order or order owned by another account. Return the same message and empty details for both. |
| 422 | `VALIDATION_ERROR` | Malformed detail ID, invalid list limit, or unusable cursor, including a cursor belonging to another account. Details identify `{"field":"id"}`, `{"field":"limit"}`, or `{"field":"cursor"}`, respectively. Treat all unusable cursors alike. |

A detail path ID must contain only ASCII decimal digits, have no leading zero, and be in `1` through `9223372036854775807`. Reject signs, zero, non-ASCII digits, and out-of-range values.

#### Order not found (HTTP 404)

```json
{
  "error": {
    "code": "ORDER_NOT_FOUND",
    "message": "Order not found.",
    "details": {}
  }
}
```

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
- `404` missing/inaccessible resource. `409 OUT_OF_STOCK`, `409 QUOTE_CHANGED`, `409 CONFLICTING_UPDATE`,
  `409 REVIEW_ALREADY_EXISTS`, and `409 ORDER_NOT_CANCELLABLE` remain applicable.
- `422` invalid data/quantity/date/rate.
- Never leak another user's order details, email/password hash or auth tokens.
- Use Pydantic response DTOs; no raw ORM objects that expose private fields.

## Tests/DTOs to define in first backend phase
- Auth and RBAC; product variants, filters; money calculations.
- Repeated order submission idempotency; insufficient stock; concurrent checkout; cancellation race.
- Discount changes don't retroactively alter history; multi-admin stale-version conflicts.
- Review with delivered purchase only; edit self; duplicate and foreign edit blocked.
