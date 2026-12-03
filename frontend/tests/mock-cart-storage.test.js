import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { URL } from "node:url";
import test from "node:test";

const key = "aroma:mock:cart:v1";
const bottle = { productId: "golden-reverie", variantId: "golden-reverie-50ml", quantity: 1 };
const sample = { ...bottle, variantId: "golden-reverie-2ml", quantity: 2 };

async function adapterFor(dev, mode) {
  const env = JSON.stringify({ DEV: dev, VITE_API_MODE: mode });
  // Supply Vite's import.meta.env to the actual module under Node.
  const entry = new URL("../src/js/services/mock-cart-storage.js", import.meta.url);
  entry.search = "?" + encodeURIComponent(env);
  const hook = registerHooks({
    load(url, context, nextLoad) {
      const result = nextLoad(url, context);
      if (url !== entry.href) {
        return result;
      }
      return { ...result, source: "import.meta.env = " + env + ";\n" + result.source };
    },
  });
  try {
    const { MockCartStorage } = await import(entry.href);
    return new MockCartStorage();
  } finally {
    hook.deregister();
  }
}

function installStorage(t, getter) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, get: getter });
  t.after(() => {
    if (original) {
      Object.defineProperty(globalThis, "sessionStorage", original);
    } else {
      delete globalThis.sessionStorage;
    }
  });
}

function memoryStorage(t) {
  const storage = new Map();
  installStorage(t, () => ({
    getItem: (name) => storage.get(name) ?? null,
    setItem: (name, value) => storage.set(name, value),
  }));
  return storage;
}

test("saves and restores different variants with only the cart line fields", async (t) => {
  const storage = memoryStorage(t);
  const adapter = await adapterFor(true, "mock");
  assert.equal(adapter.save([{ ...bottle, price: "4890.00" }, sample]), true);
  assert.deepEqual([...storage], [[key, JSON.stringify([bottle, sample])]]);
  const anotherPage = await adapterFor(true, "mock");
  assert.deepEqual(anotherPage.load(), [bottle, sample]);
});

test("distinguishes an absent key from a deliberately saved empty cart", async (t) => {
  memoryStorage(t);
  const adapter = await adapterFor(true, "mock");
  assert.equal(adapter.load(), null);
  assert.equal(adapter.save([]), true);
  assert.deepEqual(adapter.load(), []);
});

test("rejects invalid JSON and malformed records", async (t) => {
  const storage = memoryStorage(t);
  const adapter = await adapterFor(true, "mock");
  for (const raw of ["{", "null", "{}", "[null]", "[[]]", "[1]", "[{}]"]) {
    storage.set(key, raw);
    assert.equal(adapter.load(), null, raw);
  }
});

test("rejects invalid IDs and quantities and preserves the previous saved cart", async (t) => {
  const storage = memoryStorage(t);
  const adapter = await adapterFor(true, "mock");
  const invalid = [
    { ...bottle, productId: "" },
    { ...bottle, variantId: "two words" },
    { ...bottle, variantId: 123 },
    ...[0, -1, 1.5, "1", true, null, 2_147_483_648].map((quantity) => ({ ...bottle, quantity })),
  ];
  assert.equal(adapter.save([bottle]), true);
  for (const line of invalid) {
    assert.equal(adapter.save([sample, line]), false);
    assert.deepEqual(adapter.load(), [bottle]);
  }
  for (const line of invalid) {
    storage.set(key, JSON.stringify([sample, line]));
    assert.equal(adapter.load(), null);
  }
});

test("merges matching duplicates and rejects conflicting associations or overflow", async (t) => {
  const storage = memoryStorage(t);
  const adapter = await adapterFor(true, "mock");
  storage.set(key, JSON.stringify([bottle, bottle]));
  assert.deepEqual(adapter.load(), [{ ...bottle, quantity: 2 }]);
  for (const line of [{ ...bottle, productId: "rose-veil" }, { ...bottle, quantity: 2_147_483_647 }]) {
    assert.equal(adapter.save([bottle, line]), false);
    storage.set(key, JSON.stringify([bottle, line]));
    assert.equal(adapter.load(), null);
  }
});

test("handles missing storage, a blocked getter, and read or write failures", async (t) => {
  const fail = () => { throw new Error("Storage denied"); };
  for (const getter of [() => undefined, fail, () => ({ getItem: fail, setItem: fail })]) {
    const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
    await t.test("returns failure values when browser storage is unavailable", async (subtest) => {
      installStorage(subtest, getter);
      const adapter = await adapterFor(true, "mock");
      assert.equal(adapter.load(), null);
      assert.equal(adapter.save([bottle]), false);
    });
    assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, "sessionStorage"), original);
  }
});

test("blocks production and FastAPI modes before touching storage", async (t) => {
  let accesses = 0;
  installStorage(t, () => { accesses += 1; });
  for (const [dev, mode] of [[false, "mock"], [true, "fastapi"], [false, "fastapi"]]) {
    const adapter = await adapterFor(dev, mode);
    assert.equal(adapter.load(), null);
    assert.equal(adapter.save([bottle]), false);
  }
  assert.equal(accesses, 0);
});

test("returns defensive snapshots across saves and loads", async (t) => {
  memoryStorage(t);
  const adapter = await adapterFor(true, "mock");
  const line = { ...bottle };
  const lines = [line];
  assert.equal(adapter.save(lines), true);
  line.quantity = 20;
  lines.push(sample);

  const snapshot = adapter.load();
  snapshot[0].quantity = 30;
  snapshot.push(sample);
  assert.deepEqual(adapter.load(), [bottle]);
});