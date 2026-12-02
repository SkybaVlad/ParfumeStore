import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, URL } from "node:url";
import ejs from "ejs";
import { initOrders, orderPage, orderStatuses } from "../src/js/pages/admin/orders.js";

const source = fileURLToPath(new URL("../src/", import.meta.url));
const dictionary = JSON.parse(readFileSync(join(source, "i18n/en.json"), "utf8"));
function markup(page) {
  const filename = join(source, "pages/admin", page + ".html");
  return ejs.render(readFileSync(filename, "utf8"), {
    t: (key, values = {}) => dictionary[key].replace(/\{(\w+)\}/g, (_, field) => values[field]),
  }, { filename, views: [join(source, "templates/partials")] });
}

const orders = Array.from({ length: 8 }, (_, i) => ({
  id: String(i + 1), reference: "#TEST-" + (i + 1),
  customer: i % 2 ? "Test group B" : "Test group A",
  placedAt: "2026-01-0" + (i + 1) + "T12:00:00Z",
  status: orderStatuses[i % orderStatuses.length],
  total: "100.00",
}));

test("sorts newest first without mutating input and returns six results per page", () => {
  const ids = (page) => page.items.map(({ id }) => id);
  assert.deepEqual(ids(orderPage(orders)), ["8", "7", "6", "5", "4", "3"]);
  assert.deepEqual(ids(orderPage(orders, { page: 99 })), ["2", "1"]);
  assert.deepEqual(ids(orderPage(orders, { page: -1 })), ["8", "7", "6", "5", "4", "3"]);
  assert.equal(orderPage(orders, { page: 2 }).first, 7);
  assert.equal(orders[0].id, "1");
});

test("combines case-insensitive reference or customer search with approved status", () => {
  assert.deepEqual(orderStatuses, ["processing", "shipped", "delivered", "cancelled"]);
  assert.deepEqual(orderPage(orders, { query: " #teST-3 ", status: "delivered" }).items, [orders[2]]);
  assert.deepEqual(orderPage(orders, { query: "GROUP a", status: "processing" }).items, [orders[4], orders[0]]);
  assert.equal(orderPage(orders, { query: "group b", status: "processing" }).total, 0);
  assert.equal(orderPage([{ ...orders[0], status: "pending" }], { status: "pending" }).total, 0);
});

test("shared markup activates the correct linked route and keeps future pages inactive", () => {
  for (const page of ["products", "orders"]) {
    const html = markup(page);
    assert.match(html, new RegExp('href="%BASE_URL%src/pages/admin/' + page + '.html" aria-current="page"'));
    assert.equal([...html.matchAll(/aria-current="page"/g)].length, 1);
    assert.match(html, /href="%BASE_URL%src\/pages\/admin\/discounts\.html">Discounts/);
    assert.match(html, /href="%BASE_URL%src\/pages\/admin\/reports\.html">Reports/);
  }
  const html = markup("orders");
  assert.match(html, /<select disabled><option>Unavailable/);
  assert.match(html, /<button[^>]*disabled[^>]*>Update Status<\/button>/);
  assert.match(html, /<form method="dialog">/);
  assert.doesNotMatch(html, />Pending<|>Free</);
});

// Lightweight DOM doubles catch accidental HTML writes and exercise the controller.
class Element {
  dataset = {};
  attributes = {};
  children = [];
  listeners = new Map();
  hidden = false;
  value = "";
  disabled = true;
  textContent = "";
  constructor(ownerDocument) { this.ownerDocument = ownerDocument; }
  addEventListener(name, handler) { this.listeners.set(name, handler); }
  fire(name) { this.listeners.get(name)?.(); }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute(name, value) { this.attributes[name] = value; }
  getClientRects() { return this.hidden ? [] : [{}]; }
  focus() { this.ownerDocument.activeElement = this; }
  showModal() { this.open = true; }
  close() { this.open = false; this.fire("close"); }
  set innerHTML(_value) { assert.fail("Order values must use safe DOM text APIs"); }
}

function view() {
  const document = { createElement: () => new Element(document) };
  const messages = Object.fromEntries(Object.entries(dictionary)
    .filter(([key]) => key.startsWith("admin.orders."))
    .map(([key, value]) => [key.slice(13), value]));
  const labels = Object.fromEntries(orderStatuses.map((key) => [key, messages[key]]));
  function scope() {
    const fields = new Map();
    const element = new Element(document);
    element.querySelector = (selector) => {
      if (!fields.has(selector)) {
        fields.set(selector, new Element(document));
      }
      return fields.get(selector);
    };
    return element;
  }
  const root = scope();
  root.dataset = { messages: JSON.stringify(messages), labels: JSON.stringify(labels) };
  root.classList = { toggle() {} };
  for (const type of ["row", "card"]) {
    root.querySelector(`[data-orders-${type}]`).content = { cloneNode: scope };
  }
  const dialog = scope();
  const query = root.querySelector;
  root.querySelector = (selector) => selector === "dialog" ? dialog : query(selector);
  return { root, dialog, get: root.querySelector, messages };
}

test("exposes unavailable, loading, empty, and request error as distinct states", async () => {
  const { root, get, messages } = view();
  const state = get("[data-orders-message]");
  await initOrders(root);
  assert.equal(state.textContent, messages.unavailable);
  assert.equal(get("#admin-orders-search").disabled, true);
  const request = initOrders(root, async () => []);
  assert.equal(state.textContent, messages.loading);
  await request;
  assert.equal(state.textContent, messages.empty);
  for (const read of [async () => null, async () => { throw new Error("Private details"); }]) {
    await initOrders(root, read);
    assert.equal(state.textContent, messages.error);
  }
});

test("filter changes reset pagination and announce no matches", async () => {
  const { root, get, messages } = view();
  await initOrders(root, async () => orders);
  const state = get("[data-orders-message]");
  get(".admin-orders__next").fire("click");
  assert.equal(state.textContent, "Showing 7–8 of 8 orders");
  const filter = get("[data-orders-filter]");
  filter.value = "delivered";
  filter.fire("change");
  assert.equal(state.textContent, "Showing 1–2 of 2 orders");
  const search = get("#admin-orders-search");
  search.value = "absent";
  search.fire("input");
  assert.equal(state.textContent, messages.noMatches);
  assert.equal(get("[data-orders-pagination]").hidden, true);
});

test("renders literal details and restores focus after closing", async () => {
  const { root, dialog, get, messages } = view();
  const customer = "<img src=x onerror=alert(1)>";
  await initOrders(root, async () => [{ ...orders[0], status: "pending", customer, total: undefined, discount: "0.00",
    items: [{ productNameAtPurchase: "<b>Snapshot</b>", volumeMlAtPurchase: 50, quantity: 2, unitPriceAtPurchase: "0.00" }] }]);
  const row = get("[data-orders-rows]").children[0];
  assert.equal(row.querySelector("[data-order-customer]").textContent, customer);
  assert.equal(row.querySelector("[data-order-status]").textContent, messages.missing);
  const button = row.querySelector("button");
  assert.equal(button.attributes["aria-label"], "View order #TEST-1");
  button.fire("click");
  const title = dialog.querySelector("#order-details-title");
  assert.equal(dialog.open, true);
  assert.equal(title.textContent, "Order #TEST-1");
  assert.equal(dialog.ownerDocument.activeElement, title);
  assert.equal(dialog.querySelector('[data-details-field="customer"]').textContent, customer);
  assert.equal(dialog.querySelector('[data-details-field="phone"]').textContent, messages.missing);
  assert.equal(dialog.querySelector('[data-details-field="total"]').textContent, messages.missing);
  assert.match(dialog.querySelector('[data-details-field="discount"]').textContent, /^0\s*₴$/);
  const [label, amount] = dialog.querySelector("[data-details-items]").children[0].children;
  assert.match(label.textContent, /<b>Snapshot<\/b> · 50 ml/);
  assert.match(amount.textContent, /^0\s*₴ \/ item$/);
  dialog.close();
  assert.equal(dialog.open, false);
  assert.equal(dialog.ownerDocument.activeElement, button);
});
