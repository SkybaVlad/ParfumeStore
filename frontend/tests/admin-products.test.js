import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { fileURLToPath, URL } from "node:url";
import { createServer } from "vite";

let vite;
let ProductsService;
let inventoryPage;
let renderProduct;
let initProducts;

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL("../", import.meta.url)),
    configFile: false,
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ ProductsService } = await vite.ssrLoadModule("/src/js/services/admin/products-service.js"));
  ({ inventoryPage, renderProduct, initProducts } = await vite.ssrLoadModule("/src/js/pages/admin/products.js"));
});

after(async () => vite?.close());

const item = { id: "rose", name: "Rose", brand: "AROMA" };
const variant = {
  id: "rose-50", sku: "DEV-ROSE", volume_ml: 50, price: "100.00",
  quantity_in_stock: 0, is_active: true, version: 1,
};

test("reads only the mock collection and refuses FastAPI mode without a request", async () => {
  const routes = [];
  const client = { get: async (route) => {
    routes.push(route);
    return { data: [item] };
  } };
  assert.deepEqual(await new ProductsService(client, "mock").list(), [item]);
  await assert.rejects(new ProductsService(client, "fastapi").list(), { cause: "unsupportedMode" });
  assert.deepEqual(routes, ["/aroma_products"]);
});

test("validates collection and variants and propagates request errors", async () => {
  const list = (data) => new ProductsService({ get: async () => ({ data }) }, "mock").list();
  for (const data of [{}, [null], [{ ...item, name: "" }], [{ ...item, images: [7] }],
    [{ ...item, variants: null }], [{ ...item, variants: [{ ...variant, quantity_in_stock: -1 }] }]]) {
    await assert.rejects(list(data), { cause: "invalidResponse" });
  }
  assert.deepEqual(await list([]), []);
  assert.deepEqual(await list([{ ...item, variants: [variant] }]), [{ ...item, variants: [variant] }]);
  const error = new Error("Network Error");
  const client = { get: async () => { throw error; } };
  await assert.rejects(new ProductsService(client, "mock").list(), (caught) => caught === error);
});

class TestElement {
  children = [];
  textContent = "";
  hidden = true;
  disabled = true;
  value = "";
  dataset = {};
  listeners = new Map();
  ownerDocument = { createElement: () => new TestElement() };

  append(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(event, callback) { this.listeners.set(event, callback); }
  setAttribute(name, value) { this[name] = value; }
  set innerHTML(_value) { assert.fail("Use DOM text APIs for inventory data"); }
}

const template = {
  content: { cloneNode() {
    const fields = new Map(["name", "brand", "image", "variants", "price", "availability"]
      .map((field) => [field, new TestElement()]));
    return { fields, querySelector: (selector) => fields.get(selector.slice(14, -1)) };
  } },
};

const messages = {
  count: "{total} products", single: "1 product", available: "In stock", soldOut: "Out of stock",
  loading: "Loading", empty: "Empty", noMatches: "No matches", requestError: "Error",
  invalidResponse: "Invalid", unsupportedMode: "Unsupported", unavailable: "Unavailable",
  range: "{first}–{last} of {total}", oneResult: "Showing 1 product",
};

test("renders text literally and distinguishes missing variants from zero stock", () => {
  const name = "<img src=x onerror=alert(1)>";
  const brand = "<strong>Brand</strong>";
  const missing = renderProduct(template, { ...item, name, brand, images: ["//example.com/a.png"] }, messages, "/");
  assert.equal(missing.fields.get("name").textContent, name);
  assert.equal(missing.fields.get("brand").textContent, brand);
  assert.equal(missing.fields.get("image").hidden, true);
  assert.equal(missing.fields.get("variants").textContent, "Unavailable");

  const zero = renderProduct(template, { ...item, variants: [variant] }, messages, "/");
  assert.equal(zero.fields.get("variants").textContent, "50 ml");
  assert.equal(zero.fields.get("availability").textContent, messages.soldOut);
  assert.equal(missing.fields.get("availability").textContent, messages.unavailable);
  assert.equal(missing.fields.get("price").textContent, messages.unavailable);
  const free = renderProduct(template, { ...item, variants: [{ ...variant, price: "0.00", quantity_in_stock: 1 }] }, messages, "/");
  assert.equal(free.fields.get("price").textContent, new Intl.NumberFormat("uk-UA", {
    style: "currency", currency: "UAH", currencyDisplay: "narrowSymbol", minimumFractionDigits: 0,
  }).format(0));
  assert.equal(free.fields.get("availability").textContent, messages.available);
});

const inventory = Array.from({ length: 8 }, (_, index) => ({
  ...item, id: String(index), name: "Rose " + index,
}));

function inventoryView(media) {
  const fields = new Map(["status", "results", "rows", "cards", "search", "previous", "next",
    "count", "brand", "availability", "pagination", "pages", "toggle", "panel", "active", "apply", "clear"]
    .map((field) => [field, new TestElement()]));
  fields.set("row", template);
  fields.set("card", template);
  fields.get("panel").hidden = true;
  fields.get("toggle").focus = () => { fields.get("toggle").focused = true; };
  const root = {
    dataset: { messages: JSON.stringify(messages) },
    ownerDocument: { createElement: () => new TestElement(), defaultView: media && { matchMedia: () => media } },
    querySelector: (selector) => fields.get(selector === "#admin-products-search"
      ? "search" : selector.match(/(?:data-(?:inventory|filter)-|admin-filters__)(\w+)/)[1]),
  };
  fields.get("status").textContent = messages.loading;
  return { root, get: (field) => fields.get(field) };
}

test("compact filters apply, clear, and retain selections across the desktop breakpoint", async () => {
  const media = new TestElement();
  media.matches = true;
  const { root, get } = inventoryView(media);
  await initProducts(root, { list: async () => [
    ...inventory.slice(0, 7),
    { ...inventory[7], brand: "Other" },
  ] });
  const click = (name) => get(name).listeners.get("click")();
  click("next");
  click("toggle");
  assert.equal(get("toggle")["aria-expanded"], "true");
  get("brand").value = "Other";
  get("brand").listeners.get("change")();
  assert.equal(get("status").textContent, "7–8 of 8");
  click("apply");
  assert.equal(get("status").textContent, messages.oneResult);
  assert.equal(get("active").hidden, false);
  assert.equal(get("toggle")["aria-expanded"], "false");
  assert.equal(get("toggle").focused, true);
  media.matches = false;
  media.listeners.get("change")();
  media.matches = true;
  media.listeners.get("change")();
  assert.equal(get("brand").value, "Other");
  click("toggle");
  click("clear");
  assert.equal(get("brand").value, "");
  assert.equal(get("active").hidden, true);
  assert.equal(get("status").textContent, "1–6 of 8");
});

test("searches by name or brand and clamps pagination while preserving order", async () => {
  assert.deepEqual(inventoryPage(inventory, "  aRoMa ", -1).items, inventory.slice(0, 6));
  assert.deepEqual(inventoryPage(inventory, "rose", 9).items, inventory.slice(6));
  assert.deepEqual(inventoryPage(inventory, "  rOSE 7  ", 2).items, [inventory[7]]);
  const { root, get } = inventoryView();
  await initProducts(root, { list: async () => inventory });
  assert.equal(get("previous").disabled, true);
  assert.equal(get("count").textContent, "8 products");
  assert.equal(get("pages").children[0]["aria-current"], "page");
  assert.equal(get("status").textContent, "1–6 of 8");
  get("next").listeners.get("click")();
  assert.equal(get("status").textContent, "7–8 of 8");
  assert.equal(get("next").disabled, true);
  get("pages").children[0].listeners.get("click")();
  assert.deepEqual(get("rows").children.length, 6);
  assert.deepEqual(inventoryPage(inventory, "", 1, "Other").items, []);
  assert.deepEqual(inventoryPage(inventory, "", 1, "", "soldOut").items, []);
  get("search").value = "  aroma ";
  get("search").listeners.get("input")();
  assert.equal(get("status").textContent, "1–6 of 8");
  get("search").value = "Rose 7";
  get("search").listeners.get("input")();
  assert.equal(get("status").textContent, messages.oneResult);
  get("search").value = "unmatched";
  get("search").listeners.get("input")();
  assert.equal(get("status").textContent, messages.noMatches);
  assert.equal(get("results").hidden, true);
});

test("announces loading, empty data and API failures without exposing raw errors", async () => {
  const { root, get } = inventoryView();
  const pending = initProducts(root, { list: async () => [] });
  assert.equal(get("status").textContent, messages.loading);
  await pending;
  assert.equal(get("status").textContent, messages.empty);
  assert.equal(get("results").hidden, true);
  assert.equal(get("search").disabled, true);

  for (const cause of [undefined, "invalidResponse", "unsupportedMode"]) {
    await initProducts(root, { list: async () => { throw new Error("Private diagnostic", { cause }); } });
    assert.equal(get("status").textContent, messages[cause ?? "requestError"]);
  }
});
