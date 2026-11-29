import assert from "node:assert/strict";
import test from "node:test";
import { resolveApiSettings } from "../src/js/api/http.js";
import { mountStarterList } from "../src/js/components/starter-list.js";
import { ItemService } from "../src/js/services/item-service.js";

class TestElement {
  children = [];
  textContent = "";

  constructor(tag, ownerDocument) {
    this.tag = tag;
    this.ownerDocument = ownerDocument;
  }

  set innerHTML(_value) {
    assert.fail("Starter list must never assign HTML");
  }

  append(...children) {
    this.children.push(...children);
  }

  replaceChildren(...children) {
    this.children = children;
  }
}

function createRoot() {
  const document = {
    createElement: (tag) => new TestElement(tag, document),
  };
  return document.createElement("main");
}

function cards(root) {
  const [section] = root.children;
  assert.equal(section.children[0].textContent, "Starter List");
  return section.children[1].children;
}

test("loads the existing mock route and renders item fields", async () => {
  const root = createRoot();
  const service = new ItemService({
    async get(path) {
      assert.equal(path, "/test/items");
      return { data: [{ title: "Perfume", category: "Samples", price: 75 }] };
    },
  }, "mock");

  const pending = mountStarterList(root, service);
  assert.equal(root.children[0].children[1], "Loading...");
  await pending;
  assert.deepEqual(cards(root)[0].children.map((element) => element.textContent), [
    "Perfume", "Category: Samples", "Price: 75",
  ]);
});

test("renders HTML-like API fields as literal text", async () => {
  const root = createRoot();
  const title = '<img src=x onerror="window.injected=true">';
  const category = "<strong>Sample</strong>";
  const price = "</p><script>window.injected=true</script>";
  await mountStarterList(root, { listStarterItems: async () => [{ title, category, price }] });

  const fields = cards(root)[0].children;
  assert.deepEqual(fields.map((element) => element.tag), ["h3", "p", "p"]);
  assert.deepEqual(fields.map((element) => element.textContent), [
    title, `Category: ${category}`, `Price: ${price}`,
  ]);
  assert.ok(fields.every((element) => element.children.length === 0));
});

test("preserves an empty grid for an empty response", async () => {
  const root = createRoot();
  await mountStarterList(root, { listStarterItems: async () => [] });
  assert.deepEqual(cards(root), []);
});

test("displays request failure as text", async () => {
  const root = createRoot();
  const service = new ItemService({
    async get() {
      throw new Error("Network Error <strong>offline</strong>");
    },
  }, "mock");
  await mountStarterList(root, service);
  assert.equal(root.children[0].children[1], "Error: Network Error <strong>offline</strong>");
});

test("defaults to mock and supports public API overrides", async () => {
  assert.deepEqual(resolveApiSettings(), { mode: "mock", baseURL: "http://localhost:5174" });
  assert.deepEqual(resolveApiSettings({ VITE_API_BASE_URL: "http://localhost:9000" }), {
    mode: "mock", baseURL: "http://localhost:9000",
  });
  assert.deepEqual(resolveApiSettings({
    VITE_API_MODE: "fastapi", VITE_API_BASE_URL: "http://localhost:8000",
  }), { mode: "fastapi", baseURL: "http://localhost:8000" });
  assert.throws(() => resolveApiSettings({ VITE_API_MODE: "unknown" }), /VITE_API_MODE/);

  const service = new ItemService({ get: () => assert.fail("Unexpected request") }, "fastapi");
  await assert.rejects(service.listStarterItems(), /only in mock API mode/);
});
