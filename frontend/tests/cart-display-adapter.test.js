import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { URL } from "node:url";
import { CartDisplayAdapter } from "../src/js/services/cart-display-adapter.js";
import { ItemService } from "../src/js/services/item-service.js";

const fixture = JSON.parse(readFileSync(new URL("../api/db.json", import.meta.url), "utf8"));
const [golden, rose] = fixture.aroma_products;
const bottle = { productId: golden.id, variantId: golden.variants[0].id, quantity: 2 };
const sample = { ...bottle, variantId: golden.variants[1].id, quantity: 1 };

function mockAdapter(products = fixture.aroma_products, failedId) {
  const requests = [];
  const service = new ItemService({
    async get(path, { params: { id } }) {
      assert.equal(path, "/aroma_products");
      requests.push(id);
      if (id === failedId) {throw new Error("Mock API unavailable");}
      return { data: products.filter((product) => product.id === id) };
    },
  }, "mock");
  return { adapter: new CartDisplayAdapter(service), requests };
}

test("returns an empty snapshot without requesting products", async () => {
  const { adapter, requests } = mockAdapter();
  assert.deepEqual(await adapter.fromMock([]), { items: [], merchandiseSubtotal: "0.00", currency: "UAH" });
  assert.deepEqual(requests, []);
});

test("resolves display fields using ItemService and the selected mock variant", async () => {
  const { adapter } = mockAdapter();
  assert.deepEqual(await adapter.fromMock([bottle]), {
    items: [{
      ...bottle, name: golden.name, brand: golden.brand, concentration: null,
      image: { url: "/" + golden.images[0], alt: "" }, volumeMl: 50,
      unitPrice: "4890.00", currency: "UAH",
      availability: { status: "available", availableQuantity: 5 },
    }],
    merchandiseSubtotal: "9780.00",
    currency: "UAH",
  });
});

test("resolves distinct variants in input order with one request per product", async () => {
  const { adapter, requests } = mockAdapter();
  const snapshot = await adapter.fromMock([sample, bottle]);
  assert.deepEqual(requests, [golden.id]);
  assert.deepEqual(snapshot.items.map(({ variantId, volumeMl, unitPrice }) =>
    [variantId, volumeMl, unitPrice]), [[sample.variantId, 2, "290.00"], [bottle.variantId, 50, "4890.00"]]);
  assert.equal(snapshot.merchandiseSubtotal, "10070.00");
});

test("distinguishes a missing product and missing variant and leaves prices unknown", async () => {
  const { adapter } = mockAdapter();
  const missingProduct = { ...bottle, productId: "missing", variantId: "missing-50ml" };
  const missingVariant = { ...bottle, productId: rose.id, variantId: "missing-variant" };
  const snapshot = await adapter.fromMock([missingProduct, missingVariant]);
  assert.deepEqual(snapshot.items.map(({ productId, variantId, quantity }) =>
    ({ productId, variantId, quantity })), [missingProduct, missingVariant]);
  assert.deepEqual(snapshot.items.map(({ availability, unitPrice }) => [availability.status, unitPrice]),
    [["missing_product", null], ["missing_variant", null]]);
  assert.equal(snapshot.items[1].name, rose.name);
  assert.equal(snapshot.merchandiseSubtotal, null);
});

test("distinguishes inactive, out of stock, and insufficient stock", async () => {
  const [full, small] = golden.variants;
  const { adapter } = mockAdapter([{
    ...golden, variants: [{ ...full, is_active: false }, { ...small, quantity_in_stock: 0 }],
  }]);
  const snapshot = await adapter.fromMock([bottle, sample]);
  assert.deepEqual(snapshot.items.map(({ availability }) => availability), [
    { status: "inactive", availableQuantity: 0 },
    { status: "out_of_stock", availableQuantity: 0 },
  ]);
  const insufficient = await mockAdapter().adapter.fromMock([{ ...sample, quantity: 3 }]);
  assert.deepEqual(insufficient.items[0].availability, { status: "insufficient_stock", availableQuantity: 2 });
});

test("marks incomplete variant records unavailable without inventing price or stock", async () => {
  const { adapter } = mockAdapter([{ ...golden, variants: [{ id: bottle.variantId, is_active: true }] }]);
  const { items, merchandiseSubtotal } = await adapter.fromMock([bottle]);
  assert.deepEqual(items[0].availability, { status: "unavailable", availableQuantity: null });
  assert.equal(items[0].unitPrice, null);
  assert.equal(merchandiseSubtotal, null);
});

test("keeps identities and successful product lookups when one request fails", async () => {
  const { adapter, requests } = mockAdapter(fixture.aroma_products, "failed-product");
  const failed = { ...sample, productId: "failed-product", variantId: "failed-2ml" };
  const result = await adapter.fromMock([failed, bottle]);
  assert.deepEqual(requests, [failed.productId, bottle.productId]);
  const [unresolved, resolved] = result.items;
  assert.deepEqual({ productId: unresolved.productId, variantId: unresolved.variantId, quantity: unresolved.quantity }, failed);
  assert.deepEqual(unresolved.availability, { status: "lookup_failed", availableQuantity: null });
  assert.equal(unresolved.unitPrice, null);
  assert.equal(resolved.unitPrice, "4890.00");
  assert.equal(result.merchandiseSubtotal, null);
});

test("normalizes API data losslessly and computes exact cents above the safe integer range", () => {
  const line = {
    product_id: "9007199254740993", variant_id: "9007199254740995", quantity: 2_147_483_647,
    product: { slug: golden.id, name: golden.name, brand: golden.brand, concentration: "Eau de Parfum", image: null },
    volume_ml: 50, unit_price: "9999999999.99", currency: "UAH",
    availability: { status: "insufficient_stock", available_quantity: 2 },
  };
  const result = CartDisplayAdapter.fromApi({ items: [
    line, { ...line, variant_id: "9007199254740996", quantity: 3, unit_price: "0.10" },
  ] });
  assert.deepEqual(result.items[0], {
    productId: line.product_id, variantId: line.variant_id, quantity: line.quantity,
    name: golden.name, brand: golden.brand, concentration: "Eau de Parfum", image: null,
    volumeMl: 50, unitPrice: "9999999999.99", currency: "UAH",
    availability: { status: "insufficient_stock", availableQuantity: 2 },
  });
  assert.equal(result.merchandiseSubtotal, "21474836469978525163.83");
});
