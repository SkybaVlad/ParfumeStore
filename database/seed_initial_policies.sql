-- Initial editable policies for a new database. Safe to rerun without overwriting admin edits.
BEGIN;
INSERT INTO discount (strategy, display_name, discount_percent, minimum_subtotal)
VALUES
 ('vip_customer', 'VIP discount', 10.00, NULL),
 ('large_order', 'Large-order discount', 5.00, 15000.00)
ON CONFLICT (strategy) DO NOTHING;
COMMIT;

-- VIP flag is assigned only by a trusted administrator; never insert default admin credentials.
-- For local development create a one-time bootstrap admin via secured setup procedure,
-- never by public registration and never via hard-coded password in the repository.
