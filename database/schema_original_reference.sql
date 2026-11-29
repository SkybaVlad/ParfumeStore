CREATE TABLE IF NOT EXISTS "user"(
  user_id SERIAL PRIMARY KEY, 
  full_name VARCHAR(50) NOT NULL, 
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  is_administrator BOOL NOT NULL DEFAULT FALSE,
  is_vip BOOL NOT NULL DEFAULT FALSE
  );

CREATE TYPE perfume_concentration AS ENUM (
    'Eau de Cologne',
    'Eau de Toilette',
    'Eau de Parfum',
    'Parfum'
);
CREATE TYPE product_sex AS ENUM ('Male', 'Female', 'All genders');

CREATE TABLE product (
    product_id SERIAL PRIMARY KEY,
    brand_name text NOT NULL,
    product_name text NOT NULL,
    product_description text,
    sex product_sex NOT NULL,
    volume smallint NOT NULL CHECK (volume > 0),
    price numeric(12, 2) NOT NULL CHECK (price >= 0),
    country_producer text,
    fragrance_family text,
    concentration perfume_concentration,
    quantity_of_goods integer NOT NULL CHECK (quantity_of_goods >= 0)
);


CREATE TABLE "order" (
    order_id SERIAL PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES "user" (user_id),
    receiver_full_name text NOT NULL,
    receiver_email text NOT NULL,
    receiver_phone_number text NOT NULL,
    receiver_delivery_to_address text NOT NULL,
    delivery_company text NOT NULL,
    order_date timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    order_status text NOT NULL DEFAULT 'processing',
    total_order_price numeric(12, 2) NOT NULL
        CHECK (total_order_price >= 0),
    discount_amount numeric(12, 2) NOT NULL DEFAULT 0
        CHECK (discount_amount >= 0)
);

CREATE TABLE order_product (
    order_id bigint NOT NULL REFERENCES "order" (order_id),
    product_id bigint NOT NULL REFERENCES product (product_id),
    count integer NOT NULL CHECK (count > 0),
    unit_price_at_purchase numeric(12, 2) NOT NULL
        CHECK (unit_price_at_purchase >= 0),
    PRIMARY KEY (order_id, product_id)
);


CREATE TABLE review (
    user_id bigint NOT NULL REFERENCES "user" (user_id),
    product_id bigint NOT NULL REFERENCES product (product_id),
    review_text text,
    rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
    PRIMARY KEY (user_id, product_id)
);


CREATE TABLE note (
    note_id SERIAL PRIMARY KEY,
    note_name varchar(50) NOT NULL,
    note_category varchar(50) NOT NULL
);


CREATE TABLE perfume_note (
    product_id bigint NOT NULL REFERENCES product (product_id),
    note_id bigint NOT NULL REFERENCES note (note_id),
    note_type text NOT NULL CHECK (note_type IN ('Top', 'Middle', 'Base')),
    PRIMARY KEY (product_id, note_id, note_type)
);


CREATE TYPE discount_strategy_type AS ENUM (
    'vip_customer',
    'large_order'
);

CREATE TABLE discount (
    discount_id SERIAL PRIMARY KEY,
    discount_strategy discount_strategy_type NOT NULL,
    subtotal_threshold NUMERIC(12, 2),
    discount_percent NUMERIC(5, 2) NOT NULL
        CHECK (discount_percent > 0 AND discount_percent <= 100),

    CONSTRAINT discount_threshold_matches_strategy CHECK (
        (discount_strategy = 'vip_customer' AND subtotal_threshold IS NULL)
        OR
        (discount_strategy = 'large_order'
            AND subtotal_threshold IS NOT NULL
            AND subtotal_threshold > 0)
    )
);
