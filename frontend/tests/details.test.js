import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { after, before } from "node:test";
import { fileURLToPath, URL } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const entry = "/src/js/pages/details.js";
const fixture = JSON.parse(readFileSync(new URL("../api/db.json", import.meta.url), "utf8"))
  .aroma_products.find((product) => product.id === "golden-reverie");

let vite;
let api;

before(async () => {
  vite = await createServer({
    root, configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ api } = await vite.ssrLoadModule("/src/js/api/http.js"));
});

after(async () => {
  await vite?.close();
});

class TestElement {
  children = [];
  textContent = "";
  attributes = new Map();
  listeners = new Map();
  classList = new Set();
  disabled = false;
  hidden = false;

  set innerHTML(_value) {
    assert.fail("Details must render API fields as text");
  }

  append(...children) {
    for (const child of children) {
      child.parentElement = this;
    }
    this.children.push(...children);
  }

  replaceChildren(...children) {
    this.children = [];
    this.append(...children);
  }

  setAttribute(key, value) {
    this.attributes.set(key, value);
  }

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  dispatch(type, event) {
    this.listeners.get(type)?.(event);
  }

  focus() {
    globalThis.document.activeElement = this;
  }
}

const flush = () => new Promise((resolve) => globalThis.setImmediate(resolve));

async function openDetails(t, search, respond, failedPaths = []) {
  const requests = [];
  const nodes = new Map(Object.entries({
    "[data-details-status]": { textContent: "Loading perfume details?" },
    "[data-details-content]": { hidden: true },
    "[data-details-variants]": { disabled: true, hidden: true },
    "[data-details-variant-price] .price > span": { textContent: "Price unavailable" },
    "#variant-availability": { textContent: "Variant data unavailable." },
    "[data-quantity-minus]": { disabled: true },
    "[data-quantity-plus]": { disabled: true },
    "[data-quantity-value]": { textContent: "1" },
    ".details-page__cart": { disabled: true },
    "[data-details-cart-status]": {},
    "[data-main-image]": { textContent: "Image unavailable" },
    "[data-gallery-thumbnails]": { hidden: true },
  }).map(([selector, properties]) => [selector, Object.assign(new TestElement(), properties)]));
  for (const selector of [
    "#perfume-name", "[data-details-breadcrumb]", "[data-details-brand]", "[data-details-description]",
    '[data-details-note="top"]', '[data-details-note="heart"]', '[data-details-note="base"]',
  ]) {
    nodes.set(selector, new TestElement());
  }
  const node = (selector) => {
    assert(nodes.has(selector), selector);
    return nodes.get(selector);
  };
  const choices = new TestElement();
  node("[data-details-variants]").querySelector = (selector) => {
    assert.equal(selector, ".details-page__choices");
    return choices;
  };
  const document = {
    querySelector: node,
    querySelectorAll(selector) {
      assert.equal(selector, "[data-preview-perfume]");
      return [];
    },
    getElementById: (id) => node("#" + id),
    createElement: () => new TestElement(),
  };
  class TestImage extends TestElement {
    async decode() {
      if (failedPaths.includes(this.src)) {
        throw new Error("Image could not decode");
      }
    }

    cloneNode() {
      return Object.assign(new TestElement(), { src: this.src });
    }
  }
  const globals = { document, window: { location: { search } }, Image: TestImage };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (previous) {
        Object.defineProperty(globalThis, key, previous);
      } else {
        delete globalThis[key];
      }
    });
  }
  t.mock.method(api, "get", async (path, options) => {
    requests.push([path, options.params.id]);
    return { data: await respond() };
  });

  const module = await vite.moduleGraph.getModuleByUrl(entry, true);
  if (module) {
    vite.moduleGraph.invalidateModule(module);
  }
  await vite.ssrLoadModule(entry);
  await flush();
  return {
    node, requests, document,
    quantity: () => node("[data-quantity-value]").textContent,
    selectSample: () => choices.children[1].children[0].dispatch("change"),
    buttons: () => node("[data-gallery-thumbnails]").children.map((item) => item.children[0]),
  };
}

const detailsQuery = "?id=golden-reverie";
const statusOf = (page) => page.node("[data-details-status]").textContent;
const contentOf = (page) => page.node("[data-details-content]");
const priceOf = (page) => page.node("[data-details-variant-price] .price > span").textContent;
const availabilityOf = (page) => page.node("#variant-availability").textContent;
const mainImage = (page) => page.node("[data-main-image]").children[0];

test("loads the URL product ID through ItemService and displays loading until resolved", async (t) => {
  let resolve;
  const pending = new Promise((complete) => { resolve = complete; });
  const page = await openDetails(t, detailsQuery, () => pending);
  assert.deepEqual(page.requests, [["/aroma_products", "golden-reverie"]]);
  assert.match(statusOf(page), /Loading perfume/);
  assert.equal(contentOf(page).hidden, true);
  resolve([{ id: "another-product" }, fixture]);
  await flush();
  assert.equal(page.node("#perfume-name").textContent, fixture.name);
  assert.equal(contentOf(page).hidden, false);
});

for (const [label, query, message] of [
  ["missing", "", /No perfume selected/],
  ["invalid", "?id=bad%2Fid", /Perfume not found/],
]) {
  test(label + " product ID keeps Details hidden without fetching", async (t) => {
    const page = await openDetails(t, query, () => assert.fail("Unexpected API request"));
    assert.match(statusOf(page), message);
    assert.equal(contentOf(page).hidden, true);
    assert.deepEqual(page.requests, []);
  });
}

for (const [label, response] of [
  ["unknown", [{ id: "some-other-product" }]],
  ["empty", []],
]) {
  test(label + " API result displays the not-found state", async (t) => {
    const page = await openDetails(t, "?id=unknown-product", () => response);
    assert.deepEqual(page.requests, [["/aroma_products", "unknown-product"]]);
    assert.match(statusOf(page), /Perfume not found/);
    assert.equal(contentOf(page).hidden, true);
  });
}

test("reports API failure without exposing the underlying error", async (t) => {
  const page = await openDetails(t, detailsQuery, () => { throw new Error("Internal API error"); });
  assert.match(statusOf(page), /^Could not load perfume details/);
  assert.equal(contentOf(page).hidden, true);
});

test("selecting a variant updates its API price and availability", async (t) => {
  const page = await openDetails(t, detailsQuery, () => [fixture]);
  assert.equal(page.node("[data-details-variants]").disabled, false);
  assert.equal(priceOf(page), "\u20b44,890.00");
  assert.match(availabilityOf(page), /^50 ml .* In stock \(5\)$/);
  page.selectSample();
  assert.equal(priceOf(page), "\u20b4290.00");
  assert.match(availabilityOf(page), /^2 ml sample .* In stock \(2\)$/);
  assert.equal(page.requests.length, 1);
});

test("quantity stays within stock limits and resets on variant change", async (t) => {
  const page = await openDetails(t, detailsQuery, () => [fixture]);
  const plus = page.node("[data-quantity-plus]");
  const minus = page.node("[data-quantity-minus]");
  assert.equal(page.quantity(), "1");
  assert.equal(minus.disabled, true);
  for (let count = 2; count <= 6; count += 1) {
    plus.dispatch("click");
    assert.equal(page.quantity(), String(Math.min(count, 5)));
  }
  assert.equal(plus.disabled, true);
  page.selectSample();
  assert.equal(page.quantity(), "1");
  assert.equal(minus.disabled, true);
  plus.dispatch("click");
  plus.dispatch("click");
  assert.equal(page.quantity(), "2");
  assert.equal(plus.disabled, true);
  minus.dispatch("click");
  minus.dispatch("click");
  assert.equal(page.quantity(), "1");
  assert.equal(minus.disabled, true);
  assert.equal(page.requests.length, 1);
});

test("a zero-stock variant disables quantity", async (t) => {
  const product = globalThis.structuredClone(fixture);
  product.variants[1].quantity_in_stock = 0;
  const page = await openDetails(t, detailsQuery, () => [product]);
  page.selectSample();
  assert.match(availabilityOf(page), /Out of stock$/);
  assert.equal(page.node("[data-quantity-minus]").disabled, true);
  assert.equal(page.node("[data-quantity-plus]").disabled, true);
});

test("missing variants leave the product browsable with unavailable pricing", async (t) => {
  const product = { ...fixture };
  delete product.variants;
  const page = await openDetails(t, detailsQuery, () => [product]);
  assert.equal(contentOf(page).hidden, false);
  assert.equal(page.node("[data-details-variants]").hidden, true);
  assert.equal(page.node("[data-quantity-minus]").disabled, true);
  assert.equal(page.node("[data-quantity-plus]").disabled, true);
  assert.equal(priceOf(page), "Price unavailable");
});

test("gallery click and arrow navigation update the active image and its alt text", async (t) => {
  const images = [...fixture.images, "aroma/home/hero.jpg"];
  const page = await openDetails(t, detailsQuery, () => [{ ...fixture, images }]);
  const [first, second] = page.buttons();
  const active = () => page.buttons().map((button) => button.attributes.get("aria-pressed"));
  assert.deepEqual(active(), ["true", "false"]);
  assert.equal(mainImage(page).alt, "Golden Reverie perfume bottle");
  second.dispatch("click");
  assert.deepEqual(active(), ["false", "true"]);
  assert.equal(mainImage(page).src, "/" + images[1]);
  assert.equal(mainImage(page).alt, "Golden Reverie perfume photo 2");
  let prevented = false;
  second.dispatch("keydown", { key: "ArrowLeft", preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(active(), ["true", "false"]);
  assert.equal(page.document.activeElement, first);
});

test("gallery omits failed images and keeps the fallback when none can load", async (t) => {
  const images = [...fixture.images, "https://example.invalid/bottle.jpg"];
  const page = await openDetails(t, detailsQuery, () => [{ ...fixture, images }], ["/" + images[0]]);
  assert.equal(page.buttons().length, 0);
  assert.equal(page.node("[data-gallery-thumbnails]").hidden, true);
  assert.equal(mainImage(page), undefined);
  assert.equal(page.node("[data-main-image]").textContent, "Image unavailable");
});

test("HTML-like API copy stays literal in product text and notes", async (t) => {
  const product = {
    ...fixture, name: "<b>Golden Reverie</b>", brand: "<i>AROMA</i>",
    description: "<p>Perfume description</p>", notes: { top: "<em>Citrus</em>" },
  };
  const page = await openDetails(t, detailsQuery, () => [product]);
  for (const [selector, value] of [
    ["#perfume-name", product.name], ["[data-details-breadcrumb]", product.name],
    ["[data-details-brand]", product.brand], ["[data-details-description]", product.description],
    ['[data-details-note="top"]', product.notes.top],
  ]) {
    assert.equal(page.node(selector).textContent, value);
    assert.deepEqual(page.node(selector).children, []);
  }
});

