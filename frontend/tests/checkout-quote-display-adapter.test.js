import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CheckoutQuoteDisplayAdapter } from "../src/js/services/checkout-quote-display-adapter.js";

const contracts = readFileSync(new globalThis.URL("../../docs/API_CONTRACTS.md", import.meta.url), "utf8");
function example(heading) {
  const section = contracts.split(heading)[1];
  return JSON.parse(section.split("```json")[1].split("```")[0]);
}

const ready = example("#### Ready quote example");
const empty = example("#### Empty quote example");
const { fromApi } = CheckoutQuoteDisplayAdapter;
const uah = (amount) => "\u20b4" + amount;

function blockedFixture() {
  const quote = globalThis.structuredClone(ready);
  const line = quote.items[0];
  line.availability = { status: "insufficient_stock", available_quantity: 1 };
  line.product.image = { url: "/aroma/home/golden-reverie.jpg", alt: "Golden Reverie bottle" };
  return {
    ...quote, status: "blocked", discounts: [], final_total: null,
    blockers: [{
      code: "OUT_OF_STOCK", message: "Only one bottle is available.",
      details: {
        product_id: line.product_id, variant_id: line.variant_id, requested_quantity: 2, available_quantity: 1,
      },
    }],
  };
}

test("preserves ready quote metadata, exact IDs and server amounts", () => {
  const snapshot = fromApi(ready);
  const { items, discounts, display, orderable, ...metadata } = snapshot;
  assert.equal(orderable, true);
  const { items: sourceItems, discounts: sourceDiscounts, ...sourceMetadata } = ready;
  assert.deepEqual(metadata, sourceMetadata);
  const { display: itemDisplay, ...line } = items[0];
  assert.deepEqual(line, sourceItems[0]);
  assert(BigInt(line.variant_id) > BigInt(Number.MAX_SAFE_INTEGER));
  assert.deepEqual(itemDisplay, { unit_price: uah("10,000.00"), line_subtotal: uah("20,000.00") });
  assert.deepEqual(discounts.map(({ strategy, rate, base, amount }) => ({ strategy, rate, base, amount })), sourceDiscounts);
  assert.deepEqual(discounts.map((row) => row.display), [
    { rate: "10.00%", base: uah("20,000.00"), amount: uah("2,000.00") },
    { rate: "5.00%", base: uah("18,000.00"), amount: uah("900.00") },
  ]);
  assert.deepEqual(display, { merchandise_subtotal: uah("20,000.00"), final_total: uah("17,100.00") });
});

test("formats exact cents across viewport contexts without using viewport data", () => {
  const quote = globalThis.structuredClone(ready);
  Object.assign(quote.items[0], {
    unit_price: "9999999999.99", quantity: 2_147_483_647,
    line_subtotal: "21474836469978525163.53",
  });
  quote.items[0].availability.available_quantity = quote.items[0].quantity;
  quote.merchandise_subtotal = quote.items[0].line_subtotal;
  quote.final_total = quote.merchandise_subtotal;
  quote.discounts = [];
  const expected = fromApi(quote);
  assert.equal(expected.display.final_total, uah("21,474,836,469,978,525,163.53"));
  for (const width of [360, 768, 1440]) {
    assert.deepEqual(fromApi(quote, { width }), expected);
  }
});

test("maps an empty quote without a payable total", () => {
  const snapshot = fromApi(empty);
  assert.deepEqual(snapshot.blockers, empty.blockers);
  assert.deepEqual(snapshot.items, []);
  assert.equal(snapshot.orderable, false);
  assert.equal(snapshot.final_total, null);
  assert.deepEqual(snapshot.display, { merchandise_subtotal: uah("0.00"), final_total: null });
});

test("keeps blocked lines and blockers with known or unavailable prices", () => {
  const quote = blockedFixture();
  const snapshot = fromApi(quote);
  assert.equal(snapshot.status, "blocked");
  assert.equal(snapshot.orderable, false);
  assert.equal(snapshot.final_total, null);
  assert.deepEqual(snapshot.items[0].product, quote.items[0].product);
  assert.deepEqual(snapshot.items[0].availability, quote.items[0].availability);
  assert.deepEqual(snapshot.blockers, quote.blockers);
  assert.deepEqual(snapshot.display, { merchandise_subtotal: uah("20,000.00"), final_total: null });
  quote.items[0].unit_price = null;
  quote.items[0].line_subtotal = null;
  quote.merchandise_subtotal = null;
  const unpriced = fromApi(quote);
  assert.equal(unpriced.display.merchandise_subtotal, null);
  assert.deepEqual(unpriced.items[0].display, { unit_price: null, line_subtotal: null });
});

test("rejects malformed responses and inconsistent server amounts", () => {
  for (const mutate of [
    (q) => { delete q.quote_revision; },
    (q) => { q.quoted_at = "2026-12-01T10:00:00"; },
    (q) => { q.status = "unavailable"; },
    (q) => { q.status = "empty"; },
    (q) => { q.items = []; },
    (q) => { q.items[0].variant_id = 9007199254740992; },
    (q) => { q.items[0].variant_id = "09007199254740995"; },
    (q) => { q.items[0].product_id = "9223372036854775808"; },
    (q) => { q.items[0].unit_price = "1e4"; },
    (q) => { q.items[0].unit_price = 10000; },
    (q) => { delete q.items[0].product.image; },
    (q) => { q.items[0].line_subtotal = "20000.01"; },
    (q) => { q.items[0].availability.available_quantity = 1; },
    (q) => { q.merchandise_subtotal = "20000.01"; },
    (q) => { q.final_total = "17100.0"; },
    (q) => { q.final_total = "17100.01"; },
    (q) => { q.discounts.reverse(); },
  ]) {
    const quote = globalThis.structuredClone(ready);
    mutate(quote);
    assert.throws(() => fromApi(quote), /Invalid checkout quote/, mutate.toString());
  }
  assert.throws(() => fromApi(null), TypeError);
  assert.throws(() => fromApi({ ...blockedFixture(), final_total: "0.00" }), /non-orderable state/);
});

test("returns a deeply frozen copy and leaves the source untouched", () => {
  const quote = blockedFixture();
  const original = globalThis.structuredClone(quote);
  const snapshot = fromApi(quote);
  assert.deepEqual(quote, original);
  quote.items[0].product.image.alt = "Changed";
  quote.items[0].availability.available_quantity = 0;
  quote.blockers[0].details.available_quantity = 0;
  assert.deepEqual(snapshot.items[0].product, original.items[0].product);
  assert.deepEqual(snapshot.items[0].availability, original.items[0].availability);
  assert.deepEqual(snapshot.blockers, original.blockers);
  assert.throws(() => { snapshot.items[0].product.image.alt = "Changed"; }, TypeError);
  assert.throws(() => { snapshot.blockers[0].details.available_quantity = 0; }, TypeError);
  assert.throws(() => { snapshot.items.pop(); }, TypeError);
  assert.throws(() => { fromApi(ready).discounts[0].display.amount = "0.00"; }, TypeError);
});
