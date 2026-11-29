-- AROMA Store | PostgreSQL 15+ | FINAL OWNER-ALIGNED PROPOSAL | 2026-11-25
-- For a NEW EMPTY database only. DO NOT execute on an existing/live database.
-- Backend: FastAPI. Pay on delivery only. No delivery-charge calculation.
-- Inventory, eligibility, auth, state transitions and money math enforced in FastAPI transactions.
BEGIN;

CREATE TABLE app_user (
  user_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL CHECK (length(btrim(full_name)) > 0),
  email VARCHAR(254) NOT NULL CHECK (length(btrim(email)) > 3),
  password_hash TEXT NOT NULL CHECK (length(password_hash) > 0),
  phone VARCHAR(32),
  role VARCHAR(16) NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer', 'administrator')),
  is_vip BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_user_email_casefold ON app_user (lower(btrim(email)));
CREATE INDEX ix_user_role ON app_user (role);

CREATE TABLE brand (
  brand_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  brand_name VARCHAR(160) NOT NULL UNIQUE CHECK (length(btrim(brand_name)) > 0)
);

CREATE TABLE product (
  product_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  brand_id BIGINT NOT NULL REFERENCES brand(brand_id) ON DELETE RESTRICT,
  product_name VARCHAR(200) NOT NULL CHECK (length(btrim(product_name)) > 0),
  slug VARCHAR(240) NOT NULL UNIQUE,
  product_description TEXT,
  sex VARCHAR(16) NOT NULL CHECK (sex IN ('Male','Female','All genders')),
  concentration VARCHAR(32) NOT NULL
    CHECK (concentration IN ('Eau de Cologne','Eau de Toilette','Eau de Parfum','Parfum')),
  country_producer VARCHAR(120),
  fragrance_family VARCHAR(120),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (brand_id, product_name, concentration)
);
CREATE INDEX ix_product_active_brand ON product(is_active, brand_id);
CREATE INDEX ix_product_name ON product(product_name);

CREATE TABLE product_variant (
  variant_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES product(product_id) ON DELETE RESTRICT,
  volume_ml SMALLINT NOT NULL CHECK (volume_ml > 0),
  sku VARCHAR(80) NOT NULL UNIQUE,
  price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  quantity_in_stock INTEGER NOT NULL DEFAULT 0 CHECK (quantity_in_stock >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  UNIQUE(product_id, volume_ml)
);
CREATE INDEX ix_variant_product ON product_variant(product_id);

CREATE TABLE product_image (
  image_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES product(product_id) ON DELETE CASCADE,
  image_path TEXT NOT NULL CHECK (length(btrim(image_path)) > 0),
  alt_text TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE UNIQUE INDEX uq_product_primary_image ON product_image(product_id) WHERE is_primary;
CREATE INDEX ix_product_image_order ON product_image(product_id, sort_order);

CREATE TABLE fragrance_note (
  note_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  note_name VARCHAR(100) NOT NULL UNIQUE,
  note_category VARCHAR(100)
);

CREATE TABLE product_fragrance_note (
  product_id BIGINT NOT NULL REFERENCES product(product_id) ON DELETE CASCADE,
  note_id BIGINT NOT NULL REFERENCES fragrance_note(note_id) ON DELETE RESTRICT,
  note_type VARCHAR(8) NOT NULL CHECK (note_type IN ('Top','Middle','Base')),
  PRIMARY KEY(product_id, note_id, note_type)
);
CREATE INDEX ix_note_product ON product_fragrance_note(note_id, note_type);

CREATE TABLE cart (
  cart_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES app_user(user_id) ON DELETE CASCADE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE cart_item (
  cart_id BIGINT NOT NULL REFERENCES cart(cart_id) ON DELETE CASCADE,
  variant_id BIGINT NOT NULL REFERENCES product_variant(variant_id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY(cart_id, variant_id)
);

-- ONLY TWO discount policies: database-configurable, never hardcode policy values.
-- A business transaction must read eligible policies and snapshot their rates.
CREATE TABLE discount (
  discount_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  strategy VARCHAR(24) NOT NULL UNIQUE
    CHECK (strategy IN ('vip_customer','large_order')),
  display_name VARCHAR(120) NOT NULL,
  discount_percent NUMERIC(5,2) NOT NULL
    CHECK (discount_percent > 0 AND discount_percent <= 100),
  minimum_subtotal NUMERIC(12,2),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_discount_threshold_type CHECK (
    (strategy = 'vip_customer' AND minimum_subtotal IS NULL)
    OR (strategy = 'large_order' AND minimum_subtotal IS NOT NULL AND minimum_subtotal > 0)
  )
);

-- Checkout does NOT collect or process payment. Payment due on receipt.
-- Carrier/method/date are informational; delivery rates are out of project scope.
CREATE TABLE customer_order (
  order_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES app_user(user_id) ON DELETE RESTRICT,
  client_request_id UUID,
  receiver_full_name VARCHAR(120) NOT NULL CHECK (length(btrim(receiver_full_name)) > 0),
  receiver_email VARCHAR(254) NOT NULL,
  receiver_phone_number VARCHAR(32) NOT NULL,
  delivery_address TEXT NOT NULL CHECK(length(btrim(delivery_address)) > 0),
  delivery_company VARCHAR(120) NOT NULL,
  delivery_method VARCHAR(40) NOT NULL,
  requested_delivery_date DATE NOT NULL,
  placed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  order_status VARCHAR(20) NOT NULL DEFAULT 'processing'
    CHECK (order_status IN ('processing','shipped','delivered','cancelled')),
  payment_method VARCHAR(24) NOT NULL DEFAULT 'pay_on_delivery'
    CHECK (payment_method = 'pay_on_delivery'),
  payment_status VARCHAR(24) NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid','paid_on_receipt')),
  subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_order_price NUMERIC(12,2) NOT NULL CHECK (total_order_price >= 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  CONSTRAINT ck_total_without_delivery_fee
    CHECK (total_order_price = subtotal - discount_amount AND discount_amount <= subtotal),
  CONSTRAINT ck_paid_on_delivered
    CHECK (payment_status <> 'paid_on_receipt' OR order_status = 'delivered'),
  UNIQUE (user_id, client_request_id)
);
CREATE INDEX ix_orders_user_placed ON customer_order(user_id, placed_at DESC);
CREATE INDEX ix_orders_status_date ON customer_order(order_status, placed_at DESC);

CREATE TABLE order_item (
  order_item_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES customer_order(order_id) ON DELETE CASCADE,
  variant_id BIGINT NOT NULL REFERENCES product_variant(variant_id) ON DELETE RESTRICT,
  brand_name_at_purchase VARCHAR(160) NOT NULL,
  product_name_at_purchase VARCHAR(200) NOT NULL,
  volume_ml_at_purchase SMALLINT NOT NULL CHECK (volume_ml_at_purchase > 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_at_purchase NUMERIC(12,2) NOT NULL CHECK (unit_price_at_purchase >= 0),
  UNIQUE (order_id, variant_id)
);
CREATE INDEX ix_order_items_variant ON order_item(variant_id);

-- Snapshot both discounts separately. Rates can change later without rewriting order history.
CREATE TABLE order_discount (
  order_id BIGINT NOT NULL REFERENCES customer_order(order_id) ON DELETE CASCADE,
  discount_id BIGINT NOT NULL REFERENCES discount(discount_id) ON DELETE RESTRICT,
  strategy_at_purchase VARCHAR(24) NOT NULL
    CHECK(strategy_at_purchase IN ('vip_customer','large_order')),
  percent_at_purchase NUMERIC(5,2) NOT NULL CHECK (percent_at_purchase > 0 AND percent_at_purchase <= 100),
  calculation_base NUMERIC(12,2) NOT NULL CHECK (calculation_base >= 0),
  applied_amount NUMERIC(12,2) NOT NULL CHECK (applied_amount >= 0),
  PRIMARY KEY(order_id, discount_id),
  UNIQUE(order_id, strategy_at_purchase)
);

-- FastAPI must check a DELIVERED prior order for product before insert.
-- An authenticated purchaser may edit their own review.
CREATE TABLE review (
  review_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES app_user(user_id) ON DELETE RESTRICT,
  product_id BIGINT NOT NULL REFERENCES product(product_id) ON DELETE RESTRICT,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_title VARCHAR(160),
  review_text TEXT,
  display_name VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);
CREATE INDEX ix_review_product_created ON review(product_id, created_at DESC);

CREATE TABLE order_status_history (
  history_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES customer_order(order_id) ON DELETE CASCADE,
  changed_by BIGINT REFERENCES app_user(user_id) ON DELETE SET NULL,
  previous_status VARCHAR(20)
    CHECK (previous_status IS NULL OR previous_status IN ('processing','shipped','delivered','cancelled')),
  new_status VARCHAR(20) NOT NULL
    CHECK (new_status IN ('processing','shipped','delivered','cancelled')),
  reason TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_order_history ON order_status_history(order_id, changed_at DESC);

CREATE TABLE admin_audit_log (
  audit_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id BIGINT REFERENCES app_user(user_id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id BIGINT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_admin_audit_created ON admin_audit_log(created_at DESC);

COMMIT;

-- Required FastAPI implementation rules (not enforceable by basic CHECK constraints):
-- Authenticate user identity and role; do not accept user_id from client.
-- Review: verify delivered order_items of requested product owned by reviewer.
-- Checkout: lock product_variant rows in deterministic ID order, reject insufficient units,
--           snapshot prices, compute discounts server-side, decrement stock, commit atomically.
-- Sequential discounts: VIP first, large-order second, eligibility on original subtotal;
-- Decimal ROUND_HALF_UP at each step.
-- Cancel: lock order; only processing -> cancelled and restore stock exactly once.
-- Admin update: use expected_version conditional UPDATE, bump version, audit; stale -> 409.
-- Price snapshot and discount snapshot never change when current catalogue/policy changes.
-- A review's ownership/eligibility and all order state transitions must be checked in FastAPI.
