import assert from "node:assert/strict";
import test from "node:test";
import { CartState } from "../src/js/core/cart-state.js";

const bottle = { productId: "golden-reverie", variantId: "golden-reverie-50ml", quantity: 2 };
const sample = { ...bottle, variantId: "golden-reverie-2ml", quantity: 1 };

test("starts empty and keeps cart instances independent", () => {
  const cart = new CartState();
  assert.deepEqual(cart.getLines(), []);
  cart.addLine(bottle);
  assert.deepEqual(new CartState().getLines(), []);
});

test("adds and merges a variant and stores only cart line fields", () => {
  const cart = new CartState();
  assert.equal(cart.addLine({ ...bottle, price: "4890.00", stock: 5, discount: 10, total: 0 }), 2);
  assert.equal(cart.addLine({ ...bottle, quantity: 3 }), 5);
  assert.deepEqual(cart.getLines(), [{ ...bottle, quantity: 5 }]);
});

test("keeps different volumes of the same perfume as separate lines", () => {
  const cart = new CartState();
  cart.addLine(bottle);
  cart.addLine(sample);
  assert.deepEqual(cart.getLines(), [bottle, sample]);
});

test("replaces quantity for an existing variant only", () => {
  const cart = new CartState();
  cart.addLine(bottle);
  cart.addLine(sample);
  assert.equal(cart.setQuantity(bottle.variantId, 4), true);
  assert.equal(cart.setQuantity("missing-variant", 4), false);
  assert.deepEqual(cart.getLines(), [{ ...bottle, quantity: 4 }, sample]);
});

test("rejects invalid quantities and quantities outside the database integer range", () => {
  const cart = new CartState();
  cart.addLine(bottle);

  for (const quantity of [0, -1, 1.5, "2", null, undefined, NaN, Infinity, 2_147_483_648]) {
    assert.throws(() => cart.addLine({ ...bottle, quantity }), RangeError);
    assert.throws(() => cart.setQuantity(bottle.variantId, quantity), RangeError);
  }

  assert.equal(cart.setQuantity(bottle.variantId, 2_147_483_647), true);
  assert.throws(() => cart.addLine(bottle), RangeError);
  assert.deepEqual(cart.getLines(), [{ ...bottle, quantity: 2_147_483_647 }]);
});

test("rejects invalid identifiers and accepts opaque strings for backend IDs", () => {
  const cart = new CartState();
  for (const id of ["", " ", " padded", "two words", 12, null, undefined]) {
    assert.throws(() => cart.addLine({ ...bottle, productId: id }), TypeError);
    assert.throws(() => cart.addLine({ ...bottle, variantId: id }), TypeError);
    assert.throws(() => cart.setQuantity(id, 1), TypeError);
    assert.throws(() => cart.removeLine(id), TypeError);
  }
  assert.deepEqual(cart.getLines(), []);

  const line = { productId: "9007199254740993", variantId: "9007199254740995", quantity: 1 };
  cart.addLine(line);
  assert.deepEqual(cart.getLines(), [line]);
});

test("rejects a conflicting product ID for an existing variant", () => {
  const cart = new CartState();
  cart.addLine(bottle);
  assert.throws(
    () => cart.addLine({ ...bottle, productId: "rose-veil" }),
    /different product/,
  );
  assert.deepEqual(cart.getLines(), [bottle]);
});

test("removes by variant and clears remaining lines", () => {
  const cart = new CartState();
  cart.addLine(bottle);
  cart.addLine(sample);
  assert.equal(cart.removeLine(bottle.variantId), true);
  assert.equal(cart.removeLine(bottle.variantId), false);
  assert.deepEqual(cart.getLines(), [sample]);
  cart.clear();
  assert.deepEqual(cart.getLines(), []);
});

test("protects internal lines from input and snapshot mutations", () => {
  const cart = new CartState();
  const input = { ...bottle };
  cart.addLine(input);
  input.quantity = 99;

  const snapshot = cart.getLines();
  snapshot[0].variantId = sample.variantId;
  snapshot.push(sample);
  assert.deepEqual(cart.getLines(), [bottle]);

  const earlierSnapshot = cart.getLines();
  cart.setQuantity(bottle.variantId, 3);
  assert.deepEqual(earlierSnapshot, [bottle]);
});
