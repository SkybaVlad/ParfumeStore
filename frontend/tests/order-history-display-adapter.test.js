import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { OrderHistoryDisplayAdapter } from "../src/js/services/order-history-display-adapter.js";

const contracts = readFileSync(new globalThis.URL("../../docs/API_CONTRACTS.md", import.meta.url), "utf8");
const history = contracts.split("## Authenticated Order History (DEC-18)")[1].split("## Administrator only")[0];
const [list, empty, detail] = [...history.matchAll(/\x60{3}json\s+([\s\S]+?)\x60{3}/g)].map((match) => JSON.parse(match[1]));
const { fromList, fromDetail } = OrderHistoryDisplayAdapter;
const uah = (amount) => amount + " \u20b4";

test("maps the two DEC-18 list orders and keeps pagination tokens opaque", () => {
  const next_cursor = "  token+/%=?:012  ";
  const source = { ...list, pagination: { ...list.pagination, next_cursor } };
  const result = fromList(source);
  assert.deepEqual(result.pagination, source.pagination);
  assert.deepEqual(result.orders.map(({ order_id }) => order_id), list.orders.map(({ order_id }) => order_id));
  const order = result.orders[0];
  assert(BigInt(order.order_id) > BigInt(Number.MAX_SAFE_INTEGER));
  const { display, ...item } = order.items[0];
  assert.deepEqual(item, list.orders[0].items[0]);
  assert.equal(display.line_subtotal, uah("9 000.00"));
  assert.equal(order.totals.display.total_order_price, uah("8 100.00"));
  assert.equal(order.order_status, "processing");
  assert.equal("recipient" in order, false);
  assert.equal("discounts" in order, false);
});

test("maps empty and terminal order pages", () => {
  assert.deepEqual(fromList(empty), empty);
  const terminal = { ...list, pagination: { limit: 2, next_cursor: null } };
  assert.deepEqual(fromList(terminal).pagination, terminal.pagination);
});

test("preserves saved detail fields and separates rate from monetary display", () => {
  const result = fromDetail(detail);
  assert.deepEqual(result.recipient, detail.recipient);
  assert.deepEqual(result.delivery, detail.delivery);
  assert.deepEqual(result.payment, detail.payment);
  const { display: discountDisplay, ...discount } = result.discounts[0];
  assert.deepEqual(discount, detail.discounts[0]);
  assert.deepEqual(discountDisplay, {
    percent_at_purchase: "10.00%", calculation_base: uah("9 000.00"), applied_amount: uah("900.00"),
  });
  const { display: totalsDisplay, ...totals } = result.totals;
  assert.deepEqual(totals, detail.totals);
  assert.equal(totalsDisplay.subtotal, uah("9 000.00"));
  assert.equal(totalsDisplay.discount_amount, uah("900.00"));
  assert.equal(totalsDisplay.total_order_price, uah("8 100.00"));
});

test("formats the Kyiv calendar day while preserving UTC timestamp precision and requested date", () => {
  for (const [placed_at, expected] of [
    ["2026-11-09T22:30:00.123456Z", "10 November 2026"],
    ["2026-07-09T21:30:00.987654+00:00", "10 July 2026"],
  ]) {
    const result = fromDetail({ ...detail, placed_at });
    assert.equal(result.placed_at, placed_at);
    assert.equal(result.display.placed_at, expected);
    assert.equal(result.delivery.requested_delivery_date, "2026-11-12");
  }
});

test("preserves exact cents and accepts the maximum BIGINT", () => {
  const first = globalThis.structuredClone(list.orders[0]);
  first.order_id = "9223372036854775807";
  Object.assign(first.items[0], { quantity: 3, unit_price_at_purchase: "3333333333.33", line_subtotal: "9999999999.99" });
  first.totals = { subtotal: "9999999999.99", discount_amount: "0.00", total_order_price: "9999999999.99" };
  const { orders: [result] } = fromList({ orders: [first], pagination: { limit: 1, next_cursor: null } });
  assert.equal(result.order_id, first.order_id);
  assert.equal(result.items[0].display.unit_price_at_purchase, uah("3 333 333 333.33"));
  assert.equal(result.totals.display.total_order_price, uah("9 999 999 999.99"));
});

test("rejects malformed IDs, times, statuses, items, amounts, and pagination", () => {
  for (const order_id of [0, "0", "01", "+1", "-1", "\uff11", "1\n", "9223372036854775808"]) {
    assert.throws(() => fromDetail({ ...detail, order_id }), /order_id/);
  }
  for (const placed_at of ["2026-11-09", "2026-11-09T10:30:00", "2026-11-09T10:30:00+02:00",
    "2026-02-29T10:30:00Z", "2026-04-31T10:30:00Z", "2026-11-09T24:00:00Z"]) {
    assert.throws(() => fromDetail({ ...detail, placed_at }), /placed_at/);
  }
  for (const mutate of [
    (source) => { source.orders[0].order_status = "returned"; },
    (source) => { delete source.orders[0].totals; },
    (source) => { source.orders[0].totals.subtotal = "9000.0"; },
    (source) => { source.orders[0].totals.discount_amount = 900; },
    (source) => { source.orders[0].totals.total_order_price = "8100.01"; },
    (source) => { source.orders[0].items[0].quantity = 0; },
    (source) => { source.orders[0].items[0].quantity = 1.5; },
    (source) => { source.orders[0].items[0].volume_ml_at_purchase = "50"; },
    (source) => { source.orders[0].items[0].line_subtotal = "9000.01"; },
    (source) => { delete source.orders[0].items[0].product_name_at_purchase; },
    (source) => { source.pagination.limit = 101; },
    (source) => { delete source.pagination.next_cursor; },
    (source) => { source.pagination.next_cursor = 42; },
  ]) {
    const source = globalThis.structuredClone(list);
    mutate(source);
    assert.throws(() => fromList(source), /Invalid order history/, mutate.toString());
  }
});

test("validates requested dates, purchase discounts, and pay-on-delivery state", () => {
  for (const mutate of [
    (source) => { delete source.recipient; },
    (source) => { source.delivery.requested_delivery_date = "2026-11-31"; },
    (source) => { source.delivery.requested_delivery_date = "2026-11-12T00:00:00Z"; },
    (source) => { source.payment.payment_method = "visa"; },
    (source) => { source.payment.payment_status = "paid_on_receipt"; },
    (source) => { source.discounts[0].strategy_at_purchase = "promotion"; },
    (source) => { source.discounts[0].percent_at_purchase = "101.00"; },
    (source) => { source.discounts[0].applied_amount = "900.01"; },
  ]) {
    const source = globalThis.structuredClone(detail);
    mutate(source);
    assert.throws(() => fromDetail(source), /Invalid order history/, mutate.toString());
  }

  const source = globalThis.structuredClone(detail);
  source.order_status = "delivered";
  source.payment.payment_status = "paid_on_receipt";
  source.discounts.push({
    strategy_at_purchase: "large_order", percent_at_purchase: "5.00",
    calculation_base: "8100.00", applied_amount: "405.00",
  });
  source.totals.discount_amount = "1305.00";
  source.totals.total_order_price = "7695.00";
  assert.equal(fromDetail(source).payment.payment_status, "paid_on_receipt");
  source.discounts.reverse();
  assert.throws(() => fromDetail(source), /discount/);
});

test("deeply freezes defensive copies and ignores mutable catalog and Profile data", () => {
  const source = globalThis.structuredClone(detail);
  source.profile = { full_name: "Current Customer" };
  source.items[0].product = { name: "Current Product", price: "2.00" };
  const original = globalThis.structuredClone(source);
  const result = fromDetail(source);
  assert.deepEqual(source, original);
  assert.equal("profile" in result, false);
  assert.equal("product" in result.items[0], false);
  source.recipient.receiver_full_name = "Changed";
  source.delivery.delivery_address = "Changed";
  source.items[0].product_name_at_purchase = "Changed";
  source.totals.total_order_price = "0.00";
  source.discounts[0].applied_amount = "0.00";
  assert.deepEqual(result, fromDetail(original));
  function verifyFrozen(value) {
    if (value !== null && typeof value === "object") {
      assert(Object.isFrozen(value));
      Object.values(value).forEach(verifyFrozen);
    }
  }
  verifyFrozen(result);
  verifyFrozen(fromList(list));
});
