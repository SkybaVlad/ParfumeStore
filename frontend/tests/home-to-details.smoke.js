import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { env } from "node:process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";
import jsonServer from "json-server";
import catalogMiddleware from "../api/catalog.cjs";
import { build, createServer, preview } from "vite";
import config, { readProfileOrderDetail } from "../vite.config.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));

async function until(check, description) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const result = await check();
    if (result) {
      return result;
    }
    await delay(100);
  }
  assert.fail("Timed out waiting for " + description);
}

async function browserSession(t, temp) {
  assert.equal(typeof globalThis.WebSocket, "function", "Browser smoke test requires Node.js 22+");
  const executable = env.AROMA_BROWSER_PATH ?? [
    join(env.ProgramFiles ?? "C:/Program Files", "Google/Chrome/Application/chrome.exe"),
    join(env["ProgramFiles(x86)"] ?? "C:/Program Files (x86)", "Microsoft/Edge/Application/msedge.exe"),
    "/usr/bin/google-chrome", "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find(existsSync);
  assert(executable, "Browser setup: set AROMA_BROWSER_PATH to a Chrome, Chromium, or Edge executable");
  const profile = join(temp, "chrome");
  const child = spawn(executable, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=0",
    "--user-data-dir=" + profile, "about:blank",
  ], { stdio: "ignore", windowsHide: true });
  let launchError;
  child.on("error", (error) => { launchError = error; });
  t.after(() => child.kill());

  const portFile = join(profile, "DevToolsActivePort");
  const port = await until(() => {
    assert.ifError(launchError);
    assert.equal(child.exitCode, null, "Browser setup: Chromium exited before opening DevTools");
    try {
      return readFileSync(portFile, "utf8").split("\n")[0].trim();
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "EBUSY") {
        return false;
      }
      throw error;
    }
  }, "Chromium DevTools startup (check browser access if running in a sandbox)");
  const targets = await (await globalThis.fetch("http://127.0.0.1:" + port + "/json/list")).json();
  const target = targets.find((candidate) => candidate.type === "page");
  const socket = new globalThis.WebSocket(target.webSocketDebuggerUrl);
  t.after(() => socket.close());
  await once(socket, "open");

  let lastId = 0;
  const pending = new Map();
  const events = [];
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) {
        reject(new Error(message.error.message));
      } else {
        resolve(message.result);
      }
    } else {
      events.push(message);
    }
  });

  function send(method, params = {}) {
    const id = ++lastId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(expression, ...args) {
    const response = await send("Runtime.evaluate", {
      expression: "(" + expression.toString() + ")(..." + JSON.stringify(args) + ")",
      returnByValue: true,
      awaitPromise: true,
    });
    assert(!response.exceptionDetails, response.exceptionDetails?.exception?.description);
    return response.result.value;
  }

  async function click(selector) {
    const point = await evaluate((selector) => {
      const element = globalThis.document.querySelector(selector);
      element.scrollIntoView({ block: "center" });
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    }, selector);
    for (const type of ["mousePressed", "mouseReleased"]) {
      await send("Input.dispatchMouseEvent", { ...point, type, button: "left", clickCount: 1 });
    }
  }

  for (const domain of ["Page", "Runtime", "Log", "Network"]) {
    await send(domain + ".enable");
  }
  return { send, evaluate, click, events };
}

function verifyBrowserEvents(events, apiOrigin) {
  const productUrl = apiOrigin + "/aroma_products?id=golden-reverie";
  const requests = events.filter(({ method, params }) =>
    method === "Network.requestWillBeSent" && params.request.url === productUrl);
  assert(requests.length > 0, "Golden Reverie must be fetched from json-server");
  const ids = new Set(requests.map(({ params }) => params.requestId));
  assert(!events.some(({ method, params }) =>
    method === "Network.loadingFailed" && ids.has(params.requestId)), "Product request failed");

  const responses = events.filter(({ method, params }) =>
    method === "Network.responseReceived" && ids.has(params.requestId));
  assert(responses.length > 0, "Product request must receive an HTTP response");
  assert(responses.every(({ params }) => params.response.status === 200));

  const errors = events.filter(({ method, params }) =>
    method === "Runtime.exceptionThrown" ||
    (method === "Runtime.consoleAPICalled" && params.type === "error") ||
    (method === "Log.entryAdded" && params.entry.level === "error"));
  assert.deepEqual(errors, []);
}

function verifyNoCartApiRequests(events) {
  const cartRequests = events.filter(({ method, params }) =>
    method === "Network.requestWillBeSent" && /\/api\/cart(?:\/|$)/.test(new URL(params.request.url).pathname));
  assert.deepEqual(cartRequests.map(({ params }) => ({
    method: params.request.method, url: params.request.url,
  })), [], "Mock cart flows must never call FastAPI cart endpoints");
}

async function verifyIsolatedCartMode({ send, evaluate, events }, origin, production) {
  events.length = 0;
  // Seed the mock key, then observe access from app scripts starting at document creation.
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => {
      const key = "aroma:mock:cart:v1";
      sessionStorage.setItem(key, JSON.stringify([
        { productId: "golden-reverie", variantId: "golden-reverie-50ml", quantity: 1 },
      ]));
      globalThis.VITE_API_MODE = "mock";
      globalThis.__mockCartStorageAccesses = 0;
      const storage = sessionStorage;
      for (const method of ["getItem", "setItem", "removeItem"]) {
        const original = Storage.prototype[method];
        Storage.prototype[method] = function (name, ...args) {
          if (this === storage && name === key) {
            globalThis.__mockCartStorageAccesses += 1;
          }
          return original.call(this, name, ...args);
        };
      }
    })()`,
  });
  const open = async (path, ready) => {
    const url = new URL(path, origin).href;
    assert.equal((await send("Page.navigate", { url })).errorText, undefined);
    await until(() => evaluate((url) => globalThis.location.href === url &&
      globalThis.document.readyState === "complete", url), "isolated page " + path);
    if (ready) {
      await until(() => evaluate(ready), "isolated page product lookup");
    }
    return url;
  };

  try {
    const details = await open("src/pages/details.html?id=golden-reverie&VITE_API_MODE=mock&mode=mock&DEV=true",
      () => {
        const status = globalThis.document.querySelector("[data-details-status]").textContent;
        return status === "Golden Reverie loaded." || status.startsWith("Could not load perfume details.");
      });
    if (production) {
      assert.equal((await productState(evaluate)).variant, "golden-reverie-50ml");
    }
    const clicked = await evaluate(() => {
      const button = globalThis.document.querySelector(".details-page__cart");
      button.click();
      return button.disabled;
    });
    assert.equal(clicked, true, "Add to Cart must stay disabled");
    assert.deepEqual(await evaluate(() => {
      const doc = globalThis.document;
      const button = doc.querySelector(".details-page__review-action");
      button.click();
      return {
        reviewDisabled: button.disabled,
        openDialog: Boolean(doc.querySelector(".review-overlay[open]")),
        noticeVisible: doc.querySelector("#review-preview-notice")?.checkVisibility() ?? false,
      };
    }), { reviewDisabled: true, openDialog: false, noticeVisible: false });
    assert(!events.some(({ method, params }) => method === "Network.requestWillBeSent" &&
      new URL(params.request.url).pathname.endsWith("/review-rating-preview.js")));
    assert.equal(await evaluate(() => globalThis.location.href), details);
    assert.equal(await evaluate(() => globalThis.__mockCartStorageAccesses), 0);

    await open("src/pages/cart.html?VITE_API_MODE=mock&mode=mock&DEV=true#development-cart-preview");
    assert.deepEqual(await evaluate(() => {
      const doc = globalThis.document;
      const preview = doc.querySelector("[data-cart-preview]");
      return {
        previewVisible: Boolean(preview && !preview.hidden),
        previewOpen: Boolean(preview?.open),
        renderedLines: doc.querySelectorAll(".cart-item").length,
        emptyTitle: doc.querySelector("#cart-empty-title").textContent,
        storageAccesses: globalThis.__mockCartStorageAccesses,
      };
    }), {
      previewVisible: false, previewOpen: false, renderedLines: 0,
      emptyTitle: "Your cart is empty", storageAccesses: 0,
    });
    verifyNoCartApiRequests(events);
  } finally {
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }
}

async function productState(evaluate) {
  return evaluate(() => {
    const document = globalThis.document;
    const text = (selector) => document.querySelector(selector).textContent.trim();
    return {
      variant: document.querySelector("[name=perfume-variant]:checked").value,
      price: text("[data-details-variant-price] .price"),
      availability: text("#variant-availability"),
      quantity: text("[data-quantity-value]"),
      cartDisabled: document.querySelector(".details-page__cart").disabled,
    };
  });
}

async function verifyViewport(evaluate, width) {
  const dimensions = await evaluate(() => {
    const element = globalThis.document.documentElement;
    return [globalThis.innerWidth, element.scrollWidth - element.clientWidth];
  });
  assert.deepEqual(dimensions, [width, 0], "Viewport width and horizontal overflow");
}

async function verifyCartPreview({ send, evaluate, click }, cartUrl, width) {
  const key = "aroma:mock:cart:v1";
  const fixture = [
    ["golden-reverie", "golden-reverie-50ml", "1"],
    ["golden-reverie", "golden-reverie-2ml", "2"],
    ["rose-veil", "rose-veil-50ml", "1"],
  ];
  const openPreview = async (method, params) => {
    const previous = await evaluate(() => globalThis.performance.timeOrigin);
    const result = await send(method, params);
    assert.equal(result.errorText, undefined);
    await until(() => evaluate((url, previous) => globalThis.location.href === url &&
      globalThis.performance.timeOrigin !== previous &&
      globalThis.document.querySelector("[data-cart-preview]")?.hidden === false, cartUrl, previous),
    "the Cart preview after navigation");
    await click("[data-cart-preview] summary");
    await until(() => evaluate(() => {
      const status = globalThis.document.querySelector("[data-cart-status]").textContent;
      return status === "Preview items loaded." || status === "The preview cart is empty.";
    }), "the rendered Cart preview");
  };
  const rows = () => evaluate(() => Array.from(globalThis.document.querySelectorAll(".cart-item"), (row) => [
    row.dataset.productId, row.dataset.variantId, row.querySelector("[data-cart-quantity]").textContent,
  ]));
  const saved = () => evaluate((key) => globalThis.sessionStorage.getItem(key), key);

  await evaluate((key) => globalThis.sessionStorage.removeItem(key), key);
  await openPreview("Page.navigate", { url: cartUrl });
  assert.deepEqual(await rows(), fixture);
  assert.equal(await saved(), null);
  assert.equal(await evaluate(() => globalThis.document.querySelector(".cart-page__checkout").disabled), true);
  assert.equal(await evaluate(() => globalThis.document.querySelector(
    '[data-variant-id="golden-reverie-2ml"] [data-cart-action="increase"]').disabled), true);
  await verifyViewport(evaluate, width);

  const bottle = '[data-variant-id="golden-reverie-50ml"]';
  await click(bottle + ' [data-cart-action="increase"]');
  await until(async () => (await rows())[0]?.[2] === "2", "updated bottle quantity");
  await click('[data-variant-id="golden-reverie-2ml"] [data-cart-action="remove"]');
  await until(async () => (await rows()).length === 2, "removed sample");
  await openPreview("Page.reload", {});
  assert.deepEqual(await rows(), [[...fixture[0].slice(0, 2), "2"], fixture[2]]);

  await click(bottle + ' [data-cart-action="decrease"]');
  await until(async () => (await rows())[0]?.[2] === "1", "decreased bottle quantity");
  await openPreview("Page.reload", {});
  assert.deepEqual(await rows(), [fixture[0], fixture[2]]);

  for (const [, variant] of [fixture[0], fixture[2]]) {
    const count = (await rows()).length;
    await click('[data-variant-id="' + variant + '"] [data-cart-action="remove"]');
    await until(async () => (await rows()).length === count - 1, "removed preview line");
  }
  assert.equal(await saved(), "[]");
  await openPreview("Page.reload", {});
  assert.deepEqual(await rows(), []);
  assert.equal(await evaluate(() => globalThis.document.querySelector("[data-cart-layout]").hidden), true);

  await evaluate((key) => globalThis.sessionStorage.setItem(key, "{"), key);
  await openPreview("Page.reload", {});
  assert.deepEqual(await rows(), fixture);
  assert.equal(await saved(), "{");
}

async function verifyMockHandoff({ send, evaluate, click }, detailsUrl, width, setStockResponse) {
  const key = "aroma:mock:cart:v1";
  const addButton = ".details-page__cart";
  const cartUrl = new URL("cart.html#development-cart-preview", detailsUrl).href;
  const bottle = { productId: "golden-reverie", variantId: "golden-reverie-50ml", quantity: 1 };
  const sample = { ...bottle, variantId: "golden-reverie-2ml", quantity: 2 };
  const saved = () => evaluate((key) => JSON.parse(globalThis.sessionStorage.getItem(key)), key);
  const openDetails = async () => {
    const navigation = await send("Page.navigate", { url: detailsUrl });
    assert.equal(navigation.errorText, undefined);
    await until(() => evaluate((url) => globalThis.location.href === url &&
      globalThis.document.querySelector(".details-page__cart")?.disabled === false, detailsUrl), "Details ready to add");
  };
  const add = async (expected) => {
    await click(addButton);
    await until(() => evaluate((url) => globalThis.location.href === url &&
      globalThis.document.querySelector("[data-cart-status]")?.textContent === "Preview items loaded.", cartUrl),
    "the saved cart open after adding");
    assert.deepEqual(await saved(), expected);
    assert.deepEqual(await evaluate(() => Array.from(globalThis.document.querySelectorAll(".cart-item"), (row) => ({
      productId: row.dataset.productId,
      variantId: row.dataset.variantId,
      quantity: Number(row.querySelector("[data-cart-quantity]").textContent),
    }))), expected);
    assert.equal(await evaluate(() => globalThis.document.querySelector(".cart-page__checkout").disabled), true);
    await verifyViewport(evaluate, width);
  };
  const expectError = async (message, expected) => {
    await click(addButton);
    await until(() => evaluate((message) => globalThis.document.querySelector(
      '[data-details-cart-status][role="status"]').textContent.includes(message), message), message);
    assert.equal(await evaluate(() => globalThis.location.href), detailsUrl);
    assert.deepEqual(await saved(), expected);
    assert.doesNotMatch(await evaluate(() => globalThis.document.querySelector("[data-details-cart-status]").textContent), /success|item added|saved to/i);
  };

  await evaluate((key) => globalThis.sessionStorage.removeItem(key), key);
  await openDetails();
  await add([bottle]);
  await openDetails();
  await add([{ ...bottle, quantity: 2 }]);
  await openDetails();
  await click('[name=perfume-variant][value="golden-reverie-2ml"]');
  await click("[data-quantity-plus]");
  const expected = [{ ...bottle, quantity: 2 }, sample];
  await add(expected);

  await openDetails();
  await click('[name=perfume-variant][value="golden-reverie-2ml"]');
  await expectError("Only 2 in stock", expected);
  assert.equal((await productState(evaluate)).variant, sample.variantId);
  assert.equal((await productState(evaluate)).quantity, "1");

  setStockResponse("missing");
  await expectError("This size is no longer available", expected);
  setStockResponse("failed");
  await expectError("Could not check current mock stock", expected);
  setStockResponse(null);

  await click('[name=perfume-variant][value="golden-reverie-50ml"]');
  await evaluate(() => {
    globalThis.Storage.prototype.setItem = () => { throw new Error("Storage blocked"); };
  });
  await expectError("Could not save the mock cart", expected);
  await evaluate(() => {
    globalThis.Storage.prototype.getItem = () => { throw new Error("Storage blocked"); };
  });
  await click(addButton);
  await until(() => evaluate(() => globalThis.document.querySelector("[data-details-cart-status]")
    .textContent.includes("Could not read the mock cart")), "blocked storage read announcement");
  assert.equal(await evaluate(() => globalThis.location.href), detailsUrl);
}

async function verifyReviewValidation({ send, evaluate, click }, url, width, {
  opener = ".component-preview__open-review",
  subtitle = "Golden Reverie · Eau de parfum",
} = {}) {
  const resize = (width) => send("Emulation.setDeviceMetricsOverride", {
    width, height: width === 360 ? 440 : 900, deviceScaleFactor: 1, mobile: false,
  });
  await resize(width);
  assert.equal((await send("Page.navigate", { url })).errorText, undefined);
  await until(() => evaluate((url) => globalThis.location.href === url &&
    globalThis.document.readyState === "complete", url), "the review preview");
  const ids = ["review-display-name", "review-title", "review-body"];
  const messages = ["Select a rating.", "Enter your display name.", "Enter a review title.", "Write your review."];
  const validate = ".review-overlay__validate";
  const cancel = ".review-overlay__cancel";
  const press = async (key, code, windowsVirtualKeyCode) => {
    for (const type of ["keyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode });
    }
  };
  const selectText = (id) => evaluate((id) => {
    const control = globalThis.document.getElementById(id);
    control.focus();
    control.select();
  }, id);
  const enter = async (id, text) => {
    await selectText(id);
    await send("Input.insertText", { text });
  };
  const state = () => evaluate((ids) => {
    const doc = globalThis.document;
    const panel = doc.querySelector('[aria-labelledby="write-review-heading"]');
    const radios = [...panel.querySelectorAll('input[type="radio"]')];
    const fields = ids.map((id) => doc.getElementById(id));
    const button = panel.querySelector(".review-overlay__validate");
    const bounds = button.getBoundingClientRect();
    return {
      open: panel.open,
      modal: panel.matches(":modal"),
      confirmationVisible: doc.querySelector(".review-overlay--submitted").checkVisibility(),
      focusInside: panel.contains(doc.activeElement),
      hint: doc.getElementById("review-rating-hint").textContent,
      values: fields.map((field) => field.value),
      checked: radios.filter((radio) => radio.checked).map((radio) => Number(radio.value)),
      errors: [...panel.querySelectorAll(".review-overlay__error:not([hidden])")].map((error) => error.textContent),
      invalid: [...radios, ...fields].map((control) => control.getAttribute("aria-invalid")),
      descriptions: [...radios, ...fields].map((control) => control.getAttribute("aria-describedby")),
      focus: doc.activeElement.id || doc.activeElement.value || doc.activeElement.textContent.trim(),
      width: panel.offsetWidth,
      overflow: panel.scrollWidth > panel.clientWidth,
      actionScrolledIntoView: panel.scrollTop > 0 && bounds.top >= panel.getBoundingClientRect().top &&
        bounds.bottom <= panel.getBoundingClientRect().bottom && bounds.bottom <= globalThis.innerHeight,
    };
  }, ids);

  const assertFresh = (current) => {
    assert.deepEqual(current.values, ["", "", ""]);
    assert.deepEqual(current.checked, []);
    assert.deepEqual(current.errors, []);
    assert.equal(current.hint, "Select a rating");
    assert(current.invalid.every((value) => value === null));
    assert.deepEqual(current.descriptions, [...Array(7).fill(null), "review-body-hint"]);
  };
  await until(() => evaluate((selector) => globalThis.document.querySelector(selector)?.disabled === false, opener),
    "the review preview trigger to be enabled");
  assert.equal((await state()).open, false);
  await click(opener);
  assert((await state()).modal);
  assert.deepEqual(await evaluate(() => {
    const doc = globalThis.document;
    const notice = doc.querySelector("#review-preview-notice");
    return {
      subtitle: doc.querySelector(".review-overlay__subtitle").textContent.trim(),
      noticeVisible: notice.checkVisibility(),
      noticeOutsideDialog: !notice.closest("dialog"),
    };
  }), { subtitle, noticeVisible: true, noticeOutsideDialog: true });
  assertFresh(await state());
  await evaluate((selector) => globalThis.document.querySelector(selector).focus(), validate);
  await press(" ", "Space", 32);
  let current = await state();
  assert.deepEqual(current.errors, messages);
  assert(current.modal && !current.confirmationVisible);
  assert.equal(current.focus, "1");
  assert(current.invalid.every((value) => value === "true"));
  assert.deepEqual(current.descriptions, [
    ...Array(5).fill("review-rating-error"),
    "review-display-name-error", "review-title-error", "review-body-hint review-body-error",
  ]);

  await press(" ", "Space", 32);
  await press("ArrowRight", "ArrowRight", 39);
  assert.deepEqual((await state()).checked, [2]);
  for (const id of ids) {
    await enter(id, "   ");
  }
  await click(validate);
  current = await state();
  assert.deepEqual(current.values, ["   ", "   ", "   "]);
  assert.deepEqual(current.errors, messages.slice(1));
  assert(current.modal && !current.confirmationVisible);
  assert.equal(current.focus, ids[0]);

  const valid = ["  Mira  ", "A lasting scent", "Warm <b>amber</b> notes."];
  await enter(ids[0], valid[0]);
  await enter(ids[1], valid[1]);
  assert.deepEqual((await state()).errors, [messages[3]]);
  await click(validate);
  assert.equal((await state()).focus, ids[2]);
  await enter(ids[2], valid[2]);
  await press("Tab", "Tab", 9);
  assert.equal((await state()).focus, "Cancel");
  await press("Tab", "Tab", 9);
  current = await state();
  assert.equal(current.focus, "Submit review");
  if (width === 360) {
    assert(current.actionScrolledIntoView, "Tab should scroll the mobile action into view");
  }
  for (const nextWidth of [width === 360 ? 1440 : 360, width]) {
    await resize(nextWidth);
    current = await state();
    assert.equal(current.width, nextWidth === 360 ? 328 : 640);
    assert.equal(current.overflow, false);
    assert.deepEqual(current.values, valid);
    assert.deepEqual(current.checked, [2]);
    assert.deepEqual(current.errors, []);
    assert(current.invalid.every((value) => value === null));
    assert.deepEqual(current.descriptions, [...Array(7).fill(null), "review-body-hint"]);
  }
  await selectText(ids[1]);
  await press("Backspace", "Backspace", 8);
  current = await state();
  assert.deepEqual(current.values, [valid[0], "", valid[2]]);
  assert.deepEqual(current.errors, [messages[2]]);

  const assertClosed = async () => {
    current = await state();
    assert.equal(current.open, false);
    assert.equal(current.confirmationVisible, false);
    assert.equal(await evaluate((selector) => globalThis.document.activeElement.matches(selector), opener), true);
    assertFresh(current);
  };

  await click(cancel);
  await assertClosed();
  await press("Tab", "Tab", 9);
  assert.equal((await state()).focusInside, false);
  assert.equal((await state()).confirmationVisible, false);

  await evaluate((selector) => globalThis.document.querySelector(selector).focus(), opener);
  await press(" ", "Space", 32);
  current = await state();
  assert(current.modal && current.focusInside);
  assertFresh(current);

  await click('input[name="review-rating"][value="5"]');
  for (const [index, id] of ids.entries()) {
    await enter(id, valid[index]);
  }
  assert.deepEqual((await state()).values, valid);
  assert.deepEqual((await state()).checked, [5]);
  await press("Tab", "Tab", 9);
  assert.equal((await state()).focus, "Cancel");
  await press(" ", "Space", 32);
  await assertClosed();
  assert.equal(await evaluate(() => globalThis.location.href), url);

  await press(" ", "Space", 32);
  assert((await state()).modal);
  assertFresh(await state());
  await enter(ids[0], "Discard with Escape");
  await press("Escape", "Escape", 27);
  await assertClosed();

  const reduce = width === 768;
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" }],
  });
  await send("Animation.setPlaybackRate", { playbackRate: 0.25 });
  await press(" ", "Space", 32);
  assert.equal((await state()).focus, "1");
  await press(" ", "Space", 32);
  await press("ArrowRight", "ArrowRight", 39);
  assert.deepEqual((await state()).checked, [2]);
  for (const [index, id] of ids.entries()) {
    await press("Tab", "Tab", 9);
    assert.equal((await state()).focus, id);
    await send("Input.insertText", { text: valid[index] });
  }
  await press("Tab", "Tab", 9);
  await press("Tab", "Tab", 9);
  assert.equal((await state()).focus, "Submit review");
  await press(" ", "Space", 32);

  const confirmation = await evaluate(() => {
    const doc = globalThis.document;
    const form = doc.querySelector('[aria-labelledby="write-review-heading"]');
    const panel = doc.querySelector(".review-overlay--submitted");
    form.querySelector("input").focus();
    const notice = doc.getElementById(panel.getAttribute("aria-describedby"));
    const animations = [form, panel].map((dialog) => dialog.getAnimations().map(({ effect }) => {
      const { duration, easing } = effect.getTiming();
      return { duration, easing, opacity: effect.getKeyframes().map((frame) => Number(frame.opacity)) };
    }));
    return {
      modal: panel.matches(":modal"),
      formUnavailable: !form.open || form.inert,
      focus: doc.activeElement.textContent.trim(),
      notice: notice && !panel.contains(notice) ? notice.textContent : null,
      copy: [...panel.firstElementChild.children].map((element) => element.textContent.trim()),
      width: panel.offsetWidth,
      height: panel.offsetHeight,
      overflow: panel.scrollWidth > panel.clientWidth,
      animations,
    };
  });
  assert(confirmation.modal && confirmation.formUnavailable);
  assert.equal(confirmation.focus, "Back to perfume");
  assert.match(confirmation.notice, /Development simulation only/);
  assert.deepEqual(confirmation.copy, [
    "Thank you for your review",
    "Your fragrance experience helps others discover their next signature scent.",
    "Back to perfume",
  ]);
  assert.equal(confirmation.width, width === 360 ? 328 : 560);
  assert.equal(confirmation.height, width === 360 ? 278 : 260);
  assert.equal(confirmation.overflow, false);
  assert.deepEqual(confirmation.animations, reduce ? [[], []] : [
    [{ duration: 200, easing: "ease-out", opacity: [1, 0] }],
    [{ duration: 200, easing: "ease-out", opacity: [0, 1] }],
  ]);

  await send("Animation.setPlaybackRate", { playbackRate: 1 });
  await until(async () => !(await state()).open, "the outgoing review dialog to close");
  assert.equal((await state()).focus, "Back to perfume");
  await press(" ", "Space", 32);
  await assertClosed();
  assert.equal(await evaluate(() => globalThis.location.href), url);
  await press(" ", "Space", 32);
  assert((await state()).modal);
  assertFresh(await state());
  await press("Escape", "Escape", 27);
  await assertClosed();
  await send("Emulation.setEmulatedMedia", { features: [] });
}

async function verifyReviewSignInReturn({ send, evaluate, events }, home, candidate, expectedPath, productName) {
  events.length = 0;
  const signIn = new URL("src/pages/signin.html", home);
  signIn.searchParams.set("reviewReturn", candidate);
  assert.equal((await send("Page.navigate", { url: signIn.href })).errorText, undefined);
  await until(() => evaluate((url) => globalThis.location.href === url &&
    globalThis.document.readyState === "complete", signIn.href), "the Sign In page");

  // Sign In is still a shell. Run the real validator in the browser and let the test drive the return.
  const validatedPath = await evaluate(async () => {
    const { resolveReviewReturnDestination } = await import("/src/js/core/review-return-destination.js");
    const candidate = new URL(globalThis.location.href).searchParams.get("reviewReturn");
    return resolveReviewReturnDestination(candidate);
  });
  assert.equal(validatedPath, expectedPath);

  const destination = new URL(validatedPath, home);
  assert.equal(destination.origin, signIn.origin);
  assert.equal((await send("Page.navigate", { url: destination.href })).errorText, undefined);
  await until(() => evaluate((url, productName) => {
    const doc = globalThis.document;
    const current = new URL(globalThis.location.href);
    // Catalog initializes the Lab 4 list hash on load.
    if (!productName && current.hash === "#/list") {
      current.hash = "";
    }
    return current.href === url && doc.readyState === "complete" &&
      (!productName || (doc.querySelector("#perfume-name")?.textContent === productName &&
        doc.querySelector("[data-details-content]")?.hidden === false));
  }, destination.href, productName), "the validated review return destination");
  assert.equal(await evaluate(() => Boolean(globalThis.document.querySelector(".review-overlay[open]"))), false);
  assert.deepEqual(events.filter(({ method, params }) =>
    method === "Network.requestWillBeSent" && params.request.method === "POST"), [],
  "A review return must not send a POST request");
}

async function verifyCheckoutPreview({ send, evaluate, events }, url, width, blockImages = false) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
  events.length = 0;
  assert.equal((await send("Page.navigate", { url })).errorText, undefined);
  await until(() => evaluate((url) => globalThis.location.href === url &&
    globalThis.document.readyState === "complete", url), "the Checkout preview");

  const state = await evaluate(() => {
    const doc = globalThis.document;
    const get = (selector) => doc.querySelector(selector);
    const bounds = (selector) => {
      const { x, y, bottom, width } = get(selector).getBoundingClientRect();
      return { x, y, bottom, width };
    };
    const panel = (id) => "section[aria-labelledby=checkout-" + id + "]";
    const summary = get(".checkout-page__summary");
    const postcode = get("#checkout-postcode");
    const sharedField = get("#checkout-city").cloneNode();
    sharedField.removeAttribute("id");
    sharedField.value = "";
    sharedField.placeholder = "City";
    get("#checkout-city").after(sharedField);
    const sharedPlaceholderColor = globalThis.getComputedStyle(sharedField, "::placeholder").color;
    sharedField.remove();
    const visibleText = (element) => element.innerText.replace(/\s+/g, " ").trim();
    return {
      page: bounds(".checkout-page"),
      contact: bounds(panel("contact")),
      payment: bounds(panel("payment")),
      summary: bounds(".checkout-page__summary"),
      headings: [...doc.querySelectorAll(".checkout-page h2")].filter((heading) => heading.checkVisibility()).map((heading) => heading.textContent),
      fields: [...doc.querySelectorAll(".checkout-page .field__input")].map((input) => [input.id, input.value]),
      nameRow: [bounds("#checkout-first-name"), bounds("#checkout-last-name")],
      postcode: [
        postcode.getAttribute("aria-invalid"),
        postcode.placeholder,
        globalThis.getComputedStyle(postcode, "::placeholder").color,
        globalThis.getComputedStyle(postcode).borderTopColor,
        sharedPlaceholderColor,
        doc.getElementById(postcode.getAttribute("aria-describedby")).textContent.trim(),
      ],
      totals: [...summary.querySelectorAll("dl > div")].filter((row) => row.checkVisibility()).map(visibleText),
      delivery: visibleText(get(".checkout-page__selected")),
      paymentText: visibleText(get(panel("payment") + " .checkout-page__selected")),
      buttonDisabled: summary.querySelector("button").disabled,
      hint: get(".checkout-page__hint").textContent,
      images: [...summary.querySelectorAll("img")].map((image) =>
        [image.alt, image.complete && image.naturalWidth > 0, image.offsetWidth, image.offsetHeight]),
      overflow: doc.documentElement.scrollWidth > globalThis.innerWidth,
      sharedShell: Boolean(get(".site-header") && get(".site-footer")),
      previewNotice: get(".checkout-page__heading").innerText.includes("Development preview only"),
      forms: doc.querySelectorAll(".checkout-page form").length,
    };
  });

  assert.equal(state.page.width, width === 1440 ? 1200 : width - 32);
  assert.equal(state.page.x, width === 1440 ? 120 : 16);
  assert.deepEqual(state.headings, [
    "1. Contact information", "2. Delivery address", "3. Delivery method", "4. Payment method", "Your Order",
  ]);
  assert.deepEqual(state.fields, [
    ["checkout-email", "emily.carter@email.com"], ["checkout-phone", "+380 67 123 45 67"],
    ["checkout-first-name", "Emily"], ["checkout-last-name", "Carter"], ["checkout-street", "18 Khreshchatyk Street"],
    ["checkout-apartment", "Apartment 12"], ["checkout-city", "Kyiv"], ["checkout-postcode", ""], ["checkout-country", "Ukraine"],
  ]);
  assert.deepEqual(state.postcode, [
    "true", "Enter postcode", "rgb(119, 115, 110)", "rgb(200, 50, 23)", "rgb(170, 165, 157)", "Required",
  ]);
  assert.equal(state.buttonDisabled, true);
  assert.equal(state.hint, "Enter your postcode to place your order.");
  assert.equal(state.paymentText, "\u25cf Pay on delivery");
  assert.equal(state.overflow, false);
  assert(state.sharedShell && state.previewNotice);
  assert.equal(state.forms, 0);
  assert.deepEqual(state.images, [
    ["Golden Reverie bottle", !blockImages, 72, 80],
    ["Rose Veil bottle", !blockImages, 72, 80],
  ]);

  if (width === 1440) {
    assert.equal(state.contact.width, 720);
    assert.equal(state.summary.width, 432);
    assert.equal(state.summary.x - state.contact.x - state.contact.width, 48);
    assert.equal(state.summary.y, state.contact.y);
    assert.equal(state.nameRow[0].y, state.nameRow[1].y);
    assert.equal(state.delivery, "\u25cf Simple delivery \u00b7 Complimentary");
    assert.deepEqual(state.totals, ["Subtotal 9 780 \u20b4", "Discount 238 \u20b4", "Total 9 780 \u20b4"]);
  } else {
    assert.equal(state.contact.width, width - 32);
    assert.equal(state.summary.width, width - 32);
    assert(state.summary.y >= state.payment.bottom + 24);
    assert(state.nameRow[0].y < state.nameRow[1].y);
    assert.equal(state.delivery, "\u25cf Simple delivery \u00b7 Free");
    assert.deepEqual(state.totals, ["Subtotal 9 780 \u20b4", "Delivery Free", "Total 9 780 \u20b4"]);
  }

  assert.deepEqual(events.filter(({ method, params }) => method === "Network.requestWillBeSent" &&
    (new URL(params.request.url).pathname.startsWith("/api/") || params.request.method === "POST")), []);
}

async function verifyCheckoutMethodAccessibility({ send, evaluate }, width) {
  const { nodes } = await send("Accessibility.getFullAXTree");
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const descendants = (node) => [node, ...(node.childIds ?? []).flatMap((id) => descendants(byId.get(id)))];

  for (const [sectionName, groupName, method, qualifier] of [
    ["3. Delivery method", "Selected delivery method", "Simple delivery", width === 1440 ? "Complimentary" : "Free"],
    ["4. Payment method", "Selected payment method", "Pay on delivery", null],
  ]) {
    const region = nodes.find(({ role, name }) => role?.value === "region" && name?.value === sectionName);
    assert(region, sectionName);
    const group = descendants(region).find(({ role, name }) => role?.value === "group" && name?.value === groupName);
    assert(group, groupName);
    const children = descendants(group).filter((node) => !node.ignored);
    const text = children.filter(({ role }) => role?.value === "StaticText").map(({ name }) => name.value).join(" ");
    assert(text.includes(method), text);
    if (qualifier) {
      assert(text.includes(qualifier), text);
      assert(!text.includes(width === 1440 ? "Free" : "Complimentary"), text);
    }
    assert(!text.includes("?"), text);
    assert(children.every(({ properties }) =>
      !properties?.some(({ name, value }) => name === "focusable" && value.value)));
  }

  if (width === 360) {
    await send("Emulation.setFocusEmulationEnabled", { enabled: true });
    try {
      await evaluate(() => globalThis.document.getElementById("checkout-country").focus());
      for (const type of ["keyDown", "keyUp"]) {
        await send("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      }
      assert(await evaluate(() => {
        const doc = globalThis.document;
        const active = doc.activeElement;
        return active.id !== "checkout-country" && active.closest(".checkout-page__panels") === null;
      }), "Tab must leave the field panels after Country");
    } finally {
      await send("Emulation.setFocusEmulationEnabled", { enabled: false });
    }
  }
}

async function verifyCheckoutEditing({ send, evaluate, events }, url) {
  const resize = (width) => send("Emulation.setDeviceMetricsOverride", {
    width, height: 900, deviceScaleFactor: 1, mobile: false,
  });
  await resize(360);
  events.length = 0;
  assert.equal((await send("Page.navigate", { url })).errorText, undefined);
  await until(() => evaluate((url) => globalThis.location.href === url &&
    globalThis.document.readyState === "complete", url), "the editable Checkout preview");

  const fields = [
    ["email", "email", "email", "dev@example.test"],
    ["phone", "tel", "tel", "+380 50 555 01 23"],
    ["first-name", "text", "given-name", "Anna"],
    ["last-name", "text", "family-name", "Marchenko"],
    ["street", "text", "shipping address-line1", "21 Test Street"],
    ["apartment", "text", "shipping address-line2", "Apartment 7"],
    ["city", "text", "shipping address-level2", "Lviv"],
    ["postcode", "text", "shipping postal-code", "79000"],
    ["country", "text", "shipping country-name", "Poland"],
  ];
  const state = () => evaluate(() => {
    const doc = globalThis.document;
    return {
      values: [...doc.querySelectorAll(".checkout-page__panels input")].map((input) => input.value),
      disabled: doc.querySelector(".checkout-page__summary button").disabled,
      overflow: doc.documentElement.scrollWidth > globalThis.innerWidth,
    };
  });
  const press = async (key, code, windowsVirtualKeyCode, text) => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode, text });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode });
  };

  assert.deepEqual(await evaluate(() => {
    const doc = globalThis.document;
    const postcode = doc.getElementById("checkout-postcode");
    const apartment = doc.getElementById("checkout-apartment");
    return [postcode.value, postcode.validity.valueMissing, postcode.getAttribute("aria-invalid"), apartment.required];
  }), ["", true, "true", false]);

  await send("Browser.grantPermissions", {
    origin: new URL(url).origin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
  });

  const edited = [];
  for (const [index, [id, type, autocomplete, value]] of fields.entries()) {
    const select = () => evaluate((id) => {
      const input = globalThis.document.getElementById("checkout-" + id);
      input.focus();
      input.select();
      return [input.type, input.autocomplete, input.readOnly, input.disabled];
    }, id);
    assert.deepEqual(await select(), [type, autocomplete, false, false]);
    await press("x", "KeyX", 88, "x");
    assert.equal((await state()).values[index], "x");
    await press("Backspace", "Backspace", 8);
    assert.equal((await state()).values[index], "");

    await evaluate((value) => globalThis.navigator.clipboard.writeText(value), value);
    await send("Input.dispatchKeyEvent", {
      type: "rawKeyDown", key: "v", code: "KeyV", windowsVirtualKeyCode: 86, commands: ["Paste"],
    });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "v", code: "KeyV", windowsVirtualKeyCode: 86 });
    await until(async () => (await state()).values[index] === value, "clipboard paste into " + id);
    const current = await state();
    assert.equal(current.values[index], value);
    assert.equal(current.disabled, true);
    if (id === "apartment") {
      await select();
      await press("Backspace", "Backspace", 8);
      assert.equal((await state()).values[index], "");
    }
    edited.push(id === "apartment" ? "" : value);
  }
  await press("Tab", "Tab", 9);
  for (const width of [360, 768, 1440]) {
    await resize(width);
    assert.deepEqual(await state(), { values: edited, disabled: true, overflow: false });
  }
  assert.deepEqual(events.filter(({ method, params }) => method === "Network.requestWillBeSent" &&
    (new URL(params.request.url).pathname.startsWith("/api/") || params.request.method === "POST")), []);
}

async function verifyCheckoutValidation({ send, evaluate, events }, url) {
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 900, deviceScaleFactor: 1, mobile: false });
  events.length = 0;
  assert.equal((await send("Page.navigate", { url })).errorText, undefined);
  await until(() => evaluate((url) => globalThis.location.href === url &&
    globalThis.document.readyState === "complete", url), "the Checkout validation preview");

  const edit = (name, value) => evaluate((name, value) => {
    const input = globalThis.document.getElementById("checkout-" + name);
    input.focus();
    input.value = value;
    input.dispatchEvent(new globalThis.Event("input", { bubbles: true }));
  }, name, value);
  const blur = () => evaluate(() => globalThis.document.querySelector(".checkout-page__caption a").focus());
  const error = (name) => evaluate((name) => {
    const doc = globalThis.document;
    const input = doc.getElementById("checkout-" + name);
    const id = input.getAttribute("aria-describedby");
    const message = doc.getElementById(input.id + "-error");
    return [input.getAttribute("aria-invalid"), id, message?.textContent.trim() ?? null];
  }, name);
  const noError = [null, null, null];
  const requiredError = (name) => ["true", "checkout-" + name + "-error", "Required"];

  assert.deepEqual(await error("postcode"), requiredError("postcode"));
  await edit("postcode", " 79000 ");
  assert.deepEqual(await error("postcode"), noError);
  await edit("postcode", "");
  assert.deepEqual(await error("postcode"), requiredError("postcode"));
  await edit("postcode", "79000");
  await edit("postcode", "   ");
  assert.deepEqual(await error("postcode"), requiredError("postcode"));

  const required = ["email", "phone", "first-name", "last-name", "street", "city", "country"];
  for (const name of required) {
    assert.deepEqual(await error(name), noError);
    await edit(name, "   ");
    assert.deepEqual(await error(name), noError);
    await blur();
    assert.deepEqual(await error(name), requiredError(name));
  }
  assert.equal(await evaluate(() => globalThis.document.querySelector('[role="status"]').textContent), "Country: Required");
  await edit("apartment", "");
  await blur();
  assert.deepEqual(await error("apartment"), noError);

  await edit("email", "example");
  assert.deepEqual(await error("email"), noError);
  assert.equal(await evaluate(() => globalThis.document.activeElement.validity.typeMismatch), true);
  await edit("email", "dev@example.test");
  for (const width of [360, 768, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    const layout = await evaluate(() => {
      const doc = globalThis.document;
      const get = (selector) => doc.querySelector(selector);
      const bounds = (element) => element.getBoundingClientRect();
      const controls = [...doc.querySelectorAll("[data-checkout-preview] label, [data-checkout-preview] input")];
      const errors = [...doc.querySelectorAll("[data-checkout-preview] .field-message--error")];
      const overlaps = errors.some((message) => {
        const a = bounds(message);
        return [...controls, ...errors.filter((other) => other !== message)].some((element) => {
          const b = bounds(element);
          return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        });
      });
      return {
        errors: errors.length,
        overlaps,
        overflow: doc.documentElement.scrollWidth > globalThis.innerWidth,
        emailFocused: doc.activeElement === get("#checkout-email"),
        email: get("#checkout-email").value,
        postcode: get("#checkout-postcode").value,
        disabled: get(".checkout-page__summary button").disabled,
      };
    });
    assert.deepEqual(layout, {
      errors: 7, overlaps: false, overflow: false, emailFocused: true,
      email: "dev@example.test", postcode: "   ", disabled: true,
    });
    assert.deepEqual(await error("postcode"), requiredError("postcode"));
    assert.deepEqual(await error("country"), requiredError("country"));
  }

  for (const name of required.filter((name) => name !== "email")) {
    await edit(name, "Example");
    assert.deepEqual(await error(name), noError);
  }
  await edit("postcode", "79000");
  await blur();
  assert.deepEqual(await evaluate(() => {
    const doc = globalThis.document;
    return [
      doc.querySelectorAll("[data-checkout-preview] [aria-invalid]").length,
      [...doc.querySelectorAll("[data-checkout-preview] input")].every((input) => input.validity.valid),
      doc.querySelector(".checkout-page__summary button").disabled,
    ];
  }), [0, true, true]);
  assert.deepEqual(events.filter(({ method, params }) => method === "Network.requestWillBeSent" &&
    (new URL(params.request.url).pathname.startsWith("/api/") || params.request.method === "POST")), []);
}

async function verifyMockCheckoutSummary({ send, evaluate, events }, url, setStockResponse) {
  const key = "aroma:mock:cart:v1";
  const lines = [
    { productId: "golden-reverie", variantId: "golden-reverie-50ml", quantity: 2 },
    { productId: "golden-reverie", variantId: "golden-reverie-2ml", quantity: 1 },
  ];
  const raw = JSON.stringify(lines);
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 900, deviceScaleFactor: 1, mobile: false });
  assert.equal((await send("Page.navigate", { url })).errorText, undefined);
  await until(() => evaluate((url) => globalThis.location.href === url &&
    globalThis.document.querySelector("[data-checkout-summary-switch]")?.checkVisibility(), url), "the mock summary switch");

  await evaluate((key, raw) => globalThis.sessionStorage.setItem(key, raw), key, raw);
  const tick = () => evaluate(() => globalThis.document.querySelector("[data-checkout-summary-switch]").click());
  const state = () => evaluate(() => {
    const doc = globalThis.document;
    const summary = doc.getElementById("checkout-mock-summary");
    const reference = doc.querySelector("[data-checkout-reference-summary]");
    const visible = (element) => element.checkVisibility();
    return {
      active: visible(summary),
      reference: visible(reference),
      rows: [...summary.querySelectorAll("[data-variant-id]")].map((row) => [
        row.dataset.variantId, ...[...row.querySelectorAll("[data-name], [data-variant], [data-unit-price], [data-availability]")]
          .map((field) => field.textContent), visible(row.querySelector("[data-image-placeholder]")),
      ]),
      totals: [...summary.querySelectorAll("dt")].filter(visible).map((label) => label.textContent),
      subtotal: summary.querySelector("[data-checkout-mock-subtotal]").textContent,
      status: summary.querySelector("[data-checkout-mock-status]").textContent,
      buttonDisabled: summary.querySelector("button").disabled,
      form: [doc.getElementById("checkout-email").value, doc.getElementById("checkout-postcode").getAttribute("aria-invalid")],
      back: summary.querySelector("a").hash,
      referenceDelivery: visible(doc.querySelector("[data-checkout-reference-delivery]")),
      overflows: doc.documentElement.scrollWidth > globalThis.innerWidth,
    };
  });
  const waitFor = (predicate, label) => until(async () => predicate(await state()), label);
  assert.equal((await state()).reference, true);
  await evaluate(() => {
    globalThis.document.getElementById("checkout-email").value = "mock-summary@example.test";
  });

  events.length = 0;
  await tick();
  await waitFor((value) => value.rows.length === 2, "both mock cart variants");
  await until(() => evaluate(() => [...globalThis.document.querySelectorAll("#checkout-mock-summary img")]
    .every((image) => image.naturalWidth > 0)), "mock cart images");
  const expected = {
    active: true, reference: false, rows: [
      [lines[0].variantId, "Golden Reverie", "50 ml \u00b7 Qty 2", "\u20b44,890.00 each", "In stock", false],
      [lines[1].variantId, "Golden Reverie", "2 ml \u00b7 Qty 1", "\u20b4290.00 each", "In stock", false],
    ],
    totals: ["Estimated merchandise subtotal"], subtotal: "\u20b410,070.00", status: "",
    buttonDisabled: true, form: ["mock-summary@example.test", "true"],
    back: "#development-cart-preview", referenceDelivery: false, overflows: false,
  };
  for (const width of [360, 768, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.deepEqual(await state(), expected, width + "px");
  }
  assert.equal(await evaluate((key) => globalThis.sessionStorage.getItem(key), key), raw);

  await tick();
  assert.equal((await state()).reference, true);
  setStockResponse("summary-edge-cases");
  try {
    await tick();
    await waitFor((value) => value.status === "Subtotal unavailable", "unknown price");
    const edge = await state();
    assert.deepEqual(edge.rows, [
      [lines[0].variantId, "<b>Golden Reverie</b>", "50 ml \u00b7 Qty 2", "\u20b44,890.00 each", "This size is no longer available.", true],
      [lines[1].variantId, "<b>Golden Reverie</b>", "2 ml \u00b7 Qty 1", "Unit price unavailable", "Availability could not be confirmed.", true],
    ]);
    assert.deepEqual(edge.totals, []);
    assert.equal(await evaluate(() => globalThis.document.querySelector("#checkout-mock-summary [data-name] b")), null);
  } finally {
    await tick();
    setStockResponse("failed");
  }
  try {
    await tick();
    await waitFor((value) => value.status === "Subtotal unavailable", "failed product lookup");
    assert((await state()).rows.every((row) => row[4] === "Could not load item details." && row[5]));
  } finally {
    await tick();
    setStockResponse(null);
  }

  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await send("Network.setBlockedURLs", { urls: ["*/aroma/home/golden-reverie*.jpg"] });
  try {
    await tick();
    await waitFor((value) => value.rows.length === 2 && value.rows.every((row) => row[5]), "image request fallback");
  } finally {
    await tick();
    await send("Network.setBlockedURLs", { urls: [] });
    await send("Network.setCacheDisabled", { cacheDisabled: false });
  }

  for (const [value, message] of [
    ["[]", "The saved mock cart is empty."],
    [null, "No saved mock cart was found."],
    ["{", "The saved mock cart is invalid."],
    ["[{}]", "The saved mock cart is invalid."],
  ]) {
    await evaluate((key, value) => {
      const storage = globalThis.sessionStorage;
      if (value === null) {
        storage.removeItem(key);
      } else {
        storage.setItem(key, value);
      }
    }, key, value);
    const requests = events.length;
    await tick();
    const result = await state();
    assert.equal(result.status, message);
    assert.deepEqual(result.rows, []);
    assert.deepEqual(result.totals, []);
    assert.equal(await evaluate((key) => globalThis.sessionStorage.getItem(key), key), value);
    assert(!events.slice(requests).some(({ method, params }) => method === "Network.requestWillBeSent" &&
      new URL(params.request.url).pathname === "/aroma_products"));
    await tick();
  }
  await evaluate(() => {
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true, get: () => { throw new globalThis.DOMException("Blocked", "SecurityError"); },
    });
  });
  try {
    await tick();
    assert.equal((await state()).status, "Mock cart storage is inaccessible.");
    assert.deepEqual((await state()).rows, []);
  } finally {
    await evaluate(() => { delete globalThis.sessionStorage; });
  }
  const requests = events.filter(({ method }) => method === "Network.requestWillBeSent").map(({ params }) => params.request);
  assert(requests.some(({ url }) => new URL(url).pathname === "/aroma_products"));
  assert(requests.every(({ method, url }) => method === "GET" && !new URL(url).pathname.startsWith("/api/")));
}

async function verifyExampleCheckoutQuote({ send, evaluate, events }, url) {
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 900, deviceScaleFactor: 1, mobile: false });
  assert.equal((await send("Page.navigate", { url })).errorText, undefined);
  await until(() => evaluate((url) => globalThis.location.href === url &&
    globalThis.document.readyState === "complete", url), "the example checkout quote preview");

  const state = () => evaluate(() => {
    const doc = globalThis.document;
    const get = (selector) => doc.querySelector(selector);
    const summary = get("#checkout-quote-summary");
    return {
      visible: [get("[data-checkout-reference-summary]"), get("#checkout-mock-summary"), summary]
        .map((element) => element.checkVisibility()),
      toggles: ["[data-checkout-summary-switch]", "[data-checkout-quote-switch]"]
        .map((selector) => get(selector).getAttribute("aria-pressed")),
      disabled: [...doc.querySelectorAll(".checkout-page__summary button")].every((button) => button.disabled),
      rows: [...summary.querySelectorAll("[data-variant-id]")].map((row) => [
        row.dataset.variantId, ...[...row.querySelectorAll("[data-name], [data-variant], [data-unit-price], [data-line-subtotal], [data-availability]")]
          .map((element) => element.textContent),
      ]),
      amounts: [...summary.querySelectorAll("dt, dd")].map((element) => element.textContent),
      status: get("[data-checkout-quote-status]").textContent,
      fixtureNotice: summary.innerText.includes("Development fixture only."),
      exposesRevision: summary.innerText.includes("qr_7vA"),
      postcode: [get("#checkout-postcode").value, get("#checkout-postcode").getAttribute("aria-invalid")],
      email: get("#checkout-email").value,
      payment: get('[aria-labelledby="checkout-payment"] .checkout-page__selected').innerText.trim(),
      delivery: get('[aria-labelledby="checkout-delivery"] .checkout-page__selected').innerText.trim(),
      overflow: doc.documentElement.scrollWidth > globalThis.innerWidth,
    };
  });
  const toggle = (selector) => evaluate((selector) => globalThis.document.querySelector(selector).click(), selector);
  const quoteToggle = "[data-checkout-quote-switch]";
  const mockToggle = "[data-checkout-summary-switch]";
  assert.deepEqual((await state()).visible, [true, false, false]);
  await evaluate(() => { globalThis.document.getElementById("checkout-email").value = "quote-test@example.test"; });
  events.length = 0;
  await toggle(quoteToggle);

  const expected = {
    visible: [false, false, true], toggles: ["false", "true"], disabled: true,
    rows: [["9007199254740995", "Golden Reverie", "50 ml \u00b7 Qty 2", "\u20b410,000.00 each",
      "Line subtotal: \u20b420,000.00", "In stock"]],
    amounts: ["Merchandise subtotal", "\u20b420,000.00", "VIP discount (10.00%)", "\u20b42,000.00",
      "Large-order discount (5.00%)", "\u20b4900.00", "Final total", "\u20b417,100.00"],
    status: "", fixtureNotice: true, exposesRevision: false, postcode: ["", "true"],
    email: "quote-test@example.test", payment: "\u25cf Pay on delivery", delivery: "\u25cf Simple delivery", overflow: false,
  };
  for (const width of [360, 768, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.deepEqual(await state(), expected, width + "px");
  }
  await until(() => evaluate(() => {
    const image = globalThis.document.querySelector("#checkout-quote-summary img");
    return image.naturalWidth > 0 && image.alt === "Golden Reverie bottle";
  }), "the example quote image");
  assert(!events.some(({ method, params }) => method === "Network.requestWillBeSent" &&
    new URL(params.request.url).pathname === "/aroma_products"));

  await toggle(mockToggle);
  assert.deepEqual((await state()).visible, [false, true, false]);
  await toggle(quoteToggle);
  assert.deepEqual((await state()).visible, [false, false, true]);
  const render = (...args) => evaluate(async (args) => {
    const { renderCheckoutQuote } = await import("/src/js/pages/checkout-quote-preview.js");
    const summary = globalThis.document.getElementById("checkout-quote-summary");
    return renderCheckoutQuote(summary, ...args);
  }, args);

  const ready = await render();
  assert.equal(ready.quoted_at, "2026-12-01T10:00:00Z");
  assert.equal(ready.quote_revision, "qr_7vA");
  const empty = {
    ...ready, status: "empty", items: [], merchandise_subtotal: "0.00", discounts: [], final_total: null,
    blockers: [{ code: "EMPTY_CART", message: "Your cart is empty.", details: {} }],
  };
  assert.equal((await render(empty)).orderable, false);
  let result = await state();
  assert.equal(result.status, "Your cart is empty.");
  assert.deepEqual(result.rows, []);
  assert.deepEqual(result.amounts, ["Merchandise subtotal", "\u20b40.00"]);
  assert.equal(result.disabled, true);

  const line = ready.items[0];
  const blocked = {
    ...ready, status: "blocked",
    items: [{ ...line, product: { ...line.product, image: null }, unit_price: null, line_subtotal: null,
      availability: { status: "out_of_stock", available_quantity: 0 } }],
    merchandise_subtotal: null, discounts: [], final_total: null,
    blockers: [{ code: "OUT_OF_STOCK", message: "Golden Reverie is out of stock.", details: {
      product_id: line.product_id, variant_id: line.variant_id, requested_quantity: line.quantity, available_quantity: 0,
    } }],
  };
  assert.equal((await render(blocked)).orderable, false);
  result = await state();
  assert.equal(result.status, "Golden Reverie is out of stock.");
  assert.deepEqual(result.rows[0].slice(-3), ["Unit price unavailable", "Line subtotal unavailable", "Out of stock"]);
  assert.deepEqual(result.amounts, ["Merchandise subtotal", "Unavailable"]);
  assert.equal(result.disabled, true);
  assert(await evaluate(() => globalThis.document.querySelector("#checkout-quote-summary .checkout-page__image-placeholder").checkVisibility()));

  for (const invalid of [null, { ...ready, status: "unknown" }, { ...ready, final_total: "0.00" }]) {
    assert.equal(await render(invalid), null);
    result = await state();
    assert.equal(result.status, "Example quote unavailable.");
    assert.deepEqual(result.rows, []);
    assert.deepEqual(result.amounts, []);
    assert.equal(result.disabled, true);
  }
  await toggle(quoteToggle);
  result = await state();
  assert.deepEqual(result.visible, [true, false, false]);
  assert.equal(result.email, "quote-test@example.test");
  assert.deepEqual(result.postcode, ["", "true"]);
  assert.deepEqual(events.filter(({ method, params }) => method === "Network.requestWillBeSent" &&
    (new URL(params.request.url).pathname.startsWith("/api/") || params.request.method !== "GET")), []);
}

async function verifyChangedCheckoutQuote({ send, evaluate, click, events }, url) {
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 900, deviceScaleFactor: 1, mobile: false });
  assert.equal((await send("Page.navigate", { url })).errorText, undefined);
  await until(() => evaluate((url) => globalThis.location.href === url &&
    globalThis.document.readyState === "complete", url), "the changed checkout quote preview");

  const toggle = "[data-checkout-change-switch]";
  const acknowledgement = "[data-checkout-quote-ack]";
  const state = () => evaluate(() => {
    const doc = globalThis.document;
    const get = (selector) => doc.querySelector(selector);
    const panel = get("#checkout-changed-quote");
    const checkbox = get("[data-checkout-quote-ack]");
    return {
      shown: panel.checkVisibility(),
      pressed: get("[data-checkout-change-switch]").getAttribute("aria-pressed"),
      checked: checkbox.checked,
      disabled: checkbox.disabled,
      labelled: checkbox.labels[0].textContent.trim(),
      status: get("[data-checkout-ack-status]").textContent,
      live: get("[data-checkout-ack-status]").getAttribute("role"),
      quoteStatus: panel.querySelector("[data-checkout-quote-status]").textContent,
      comparison: [...panel.querySelectorAll("[data-checkout-change-amounts] dd")].map((item) => item.textContent),
      totals: [...panel.querySelectorAll("[data-checkout-quote-totals] dt, [data-checkout-quote-totals] dd")]
        .map((item) => item.textContent),
      placeOrderDisabled: [...doc.querySelectorAll(".checkout-page__summary button")].every((button) => button.disabled),
      email: get("#checkout-email").value,
      postcode: [get("#checkout-postcode").value, get("#checkout-postcode").getAttribute("aria-invalid")],
      overflow: doc.documentElement.scrollWidth > globalThis.innerWidth,
      revisionVisible: panel.innerText.includes("qr_2pK"),
    };
  });

  assert.equal((await state()).shown, false);
  await evaluate(() => { globalThis.document.getElementById("checkout-email").value = "changed-quote@example.test"; });
  events.length = 0;
  await click(toggle);
  const opened = await state();
  assert.deepEqual(opened, {
    shown: true, pressed: "true", checked: false, disabled: false, labelled: "I understand the updated total",
    status: "Review the updated total and acknowledge it to complete this example.", live: "status", quoteStatus: "",
    comparison: ["\u20b417,100.00", "\u20b418,810.00"],
    totals: ["Merchandise subtotal", "\u20b422,000.00", "VIP discount (10.00%)", "\u20b42,200.00",
      "Large-order discount (5.00%)", "\u20b4990.00", "Final total", "\u20b418,810.00"],
    placeOrderDisabled: true, email: "changed-quote@example.test", postcode: ["", "true"], overflow: false,
    revisionVisible: false,
  });
  assert(await evaluate(() => globalThis.document.activeElement.id === "checkout-changed-quote-title"));
  for (const width of [360, 768, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.deepEqual(await state(), opened, width + "px");
  }
  await click(acknowledgement);
  let result = await state();
  assert.equal(result.checked, true);
  assert.equal(result.placeOrderDisabled, true);
  assert.match(result.status, /acknowledged in this fixture.*No order was placed.*no stock was reserved/);

  await click(toggle);
  assert.equal((await state()).shown, false);
  await click(toggle);
  assert.deepEqual(await state(), opened);
  const press = async (key, code, windowsVirtualKeyCode) => {
    for (const type of ["keyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode });
    }
  };
  await press("Tab", "Tab", 9);
  assert.deepEqual(await evaluate(() => {
    const input = globalThis.document.querySelector("[data-checkout-quote-ack]");
    return [globalThis.document.activeElement === input, input.matches(":focus-visible"),
      globalThis.getComputedStyle(input).outlineStyle];
  }), [true, true, "solid"]);
  await press(" ", "Space", 32);
  result = await state();
  assert.equal(result.checked, true);
  assert.equal(result.placeOrderDisabled, true);
  assert.match(result.status, /acknowledged in this fixture/);

  const render = (...args) => evaluate(async (args) => {
    const { renderChangedCheckoutQuote } = await import("/src/js/pages/checkout-quote-changed-preview.js");
    return renderChangedCheckoutQuote(globalThis.document.getElementById("checkout-changed-quote"), ...args);
  }, args);
  const ready = await render();
  assert.equal(ready.quote_revision, "qr_2pK");
  const envelope = (quote) => ({ error: {
    code: "QUOTE_CHANGED", message: "Review your updated quote.", details: { quote },
  } });
  const line = ready.items[0];
  const empty = { ...ready, status: "empty", items: [], merchandise_subtotal: "0.00", final_total: null, discounts: [],
    blockers: [{ code: "EMPTY_CART", message: "Your cart is empty.", details: {} }] };
  const blocked = { ...ready, status: "blocked", final_total: null, discounts: [],
    items: [{ ...line, availability: { status: "out_of_stock", available_quantity: 0 } }],
    blockers: [{ code: "OUT_OF_STOCK", message: "Golden Reverie is out of stock.", details: {
      product_id: line.product_id, variant_id: line.variant_id, requested_quantity: line.quantity, available_quantity: 0,
    } }],
  };
  for (const [response, quoteStatus, totalRows] of [
    [null, "Example quote unavailable.", []],
    [{ error: { code: "QUOTE_CHANGED", details: { quote: ready } } }, "Example quote unavailable.", []],
    [{ error: { code: "OUT_OF_STOCK", message: "Out of stock.", details: { quote: ready } } }, "Example quote unavailable.", []],
    [envelope(undefined), "Example quote unavailable.", []],
    [envelope({ ...ready, final_total: "0.00" }), "Example quote unavailable.", []],
    [envelope(empty), "Your cart is empty.", ["Merchandise subtotal", "\u20b40.00"]],
    [envelope(blocked), "Golden Reverie is out of stock.", ["Merchandise subtotal", "\u20b422,000.00"]],
  ]) {
    const refreshed = await render(response);
    assert(!refreshed?.orderable);
    result = await state();
    assert.deepEqual(result.comparison, ["\u20b417,100.00", "Unavailable"]);
    assert.deepEqual(result.totals, totalRows);
    assert.equal(result.quoteStatus, quoteStatus);
    assert.equal(result.disabled, true);
    assert.equal(result.checked, false);
    assert.equal(result.placeOrderDisabled, true);
    assert.equal(result.email, opened.email);
    assert.deepEqual(result.postcode, opened.postcode);
  }
  assert.deepEqual(events.filter(({ method, params }) => method === "Network.requestWillBeSent" &&
    (new URL(params.request.url).pathname.startsWith("/api/") || params.request.method !== "GET")), []);
}

async function verifyProfileFormState({ send, evaluate, click, events }, url, width) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  await until(() => evaluate(() => globalThis.document.querySelector("[data-profile-preview-form]")?.dataset.profileDirty === "false"),
    "Profile form state initialized");

  const initial = ["Emily", "Carter", "emily.carter@email.com", "+380 67 123 45 67"];
  const edited = ["Emma", "Smith", "emma@example.com", "+380 50 111 22 33"];
  async function checkState(values) {
    const actual = await evaluate(() => {
      const form = globalThis.document.querySelector("[data-profile-preview-form]");
      return {
        fields: [...form.querySelectorAll("input")].map((field) => [field.defaultValue, field.value, field.dataset.profileDirty]),
        dirty: form.dataset.profileDirty,
      };
    });
    assert.deepEqual(actual, {
      fields: values.map((value, index) => [initial[index], value, String(value !== initial[index])]),
      dirty: String(values.some((value, index) => value !== initial[index])),
    });
  }

  async function edit(index, value) {
    await evaluate((index) => {
      const field = globalThis.document.querySelectorAll("[data-profile-preview-form] input")[index];
      field.focus();
      field.select();
    }, index);
    await send("Input.insertText", { text: value });
  }

  const layout = await evaluate(async () => {
    const doc = globalThis.document;
    await doc.fonts.ready;
    const fields = [...doc.querySelectorAll("[data-profile-preview-form] input")];
    const footer = doc.querySelector("footer");
    footer.scrollIntoView({ block: "end" });
    const footerRect = footer.getBoundingClientRect();
    const heading = doc.getElementById("order-history");
    const firstCard = doc.querySelector(".profile__history .profile-order");
    const rect = (element) => element.getBoundingClientRect();
    const rowGap = (before, after) => rect(after).top - rect(before).bottom;
    const columnGap = (before, after) => rect(after).left - rect(before).right;
    const controls = [...doc.querySelectorAll(".profile__account .button")].filter((button) => button.checkVisibility());
    const sidebarGaps = controls.slice(1).map((button, index) => rowGap(controls[index], button));
    const rowSpacing = [".profile-order__header", ".profile-order__summary"].map((selector) => {
      const row = firstCard.querySelector(selector);
      const [first, second] = row.children;
      return globalThis.innerWidth >= 768
        ? [globalThis.getComputedStyle(row).columnGap, columnGap(first, second)]
        : [rowGap(first, second), rect(second).left - rect(first).left];
    });
    const toggle = doc.querySelector("[data-profile-order-example-toggle]");
    return {
      historyGap: rowGap(heading, firstCard),
      sidebarGaps,
      rowSpacing,
      devControls: toggle.closest('[role="group"]')?.getAttribute("aria-label"),
      toggleInHistory: doc.querySelector(".profile__history").contains(toggle),
      columns: new Set(fields.map((field) => field.getBoundingClientRect().left)).size,
      labels: fields.map((field) => [field.labels[0].textContent, field.type, field.autocomplete, field.readOnly]),
      cards: doc.querySelectorAll(".profile-order").length,
      detailsVisible: doc.querySelector(".profile-order__details-title").getBoundingClientRect().height > 0,
      footerVisible: footerRect.top >= 0 && footerRect.bottom <= globalThis.innerHeight + 1,
      overflow: doc.documentElement.scrollWidth > doc.documentElement.clientWidth,
    };
  });
  const { historyGap, sidebarGaps, rowSpacing, devControls, toggleInHistory, ...coreLayout } = layout;
  assert.equal(historyGap, 20);
  assert.deepEqual(sidebarGaps, width === 1440 ? [12, 12, 12] : []);
  if (width === 360) {
    assert.deepEqual(rowSpacing, [[12, 0], [8, 0]]);
  } else {
    for (const [cssGap, measuredGap] of rowSpacing) {
      assert.equal(cssGap, "24px");
      assert(measuredGap >= 24);
    }
  }
  assert.equal(devControls, "Development preview controls");
  assert.equal(toggleInHistory, false);
  assert.deepEqual(coreLayout, {
    columns: width === 360 ? 1 : 2,
    labels: [
      ["First name", "text", "given-name", false],
      ["Last name", "text", "family-name", false],
      ["Email address", "email", "email", false],
      ["Phone number", "tel", "tel", false],
    ],
    cards: 4, detailsVisible: true, footerVisible: true, overflow: false,
  });

  assert.deepEqual(await evaluate(() => {
    const doc = globalThis.document;
    return ["Sign Out", "Addresses"].map((label) => {
      const button = [...doc.querySelectorAll(".profile__account button")].find((item) => item.textContent === label);
      const note = doc.getElementById(button.getAttribute("aria-describedby"));
      return [button.disabled, button.checkVisibility(), note?.checkVisibility()];
    });
  }), [[true, true, true], [true, width === 1440, width === 1440]]);

  if (width === 1440) {
    assert.equal(await evaluate(() => globalThis.document.querySelector('a[href="#personal-information"]').getAttribute("aria-current")), "location");
    for (const target of ["order-history", "personal-information"]) {
      await click('a[href="#' + target + '"]');
      assert.deepEqual(await evaluate(() => [
        globalThis.location.hash,
        ...["personal-information", "order-history"].map((id) => globalThis.document.getElementById(id).checkVisibility()),
      ]), ["#" + target, true, true]);
    }
  }

  const history = () => evaluate(() => [...globalThis.document.querySelectorAll(".profile__history .profile-order")]
    .map((card) => card.outerHTML));
  const originalHistory = await history();
  assert.deepEqual(await evaluate(() => {
    const doc = globalThis.document;
    return [...doc.querySelectorAll(".profile-order")].map((card) => {
      const title = card.querySelector(".profile-order__title");
      const badge = card.querySelector(".profile-order__status");
      const action = card.querySelector(".profile-order__action");
      return [
        title.textContent,
        title.querySelector("time").dateTime,
        badge.textContent,
        badge.classList.contains("profile-order__status--" + badge.textContent.toLowerCase()),
        [...card.querySelector(".profile-order__summary").children].map((line) => line.textContent),
        card.querySelector(".profile-order__details-title")?.checkVisibility() ?? false,
        action ? [action.textContent, action.disabled, action.type] : null,
      ];
    });
  }), [
    ["#AR1048 \u00b7 9 November 2026", "2026-11-09", "Processing", true,
      ["Golden Reverie \u00b7 Rose Veil", "9 780 \u20b4"], true, null],
    ["#AR1034 \u00b7 6 November 2026", "2026-11-06", "Shipped", true,
      ["Santal Dusk \u00b7 50 ml", "5 790 \u20b4"], false, ["Track Order", true, "button"]],
    ["#AR1021 \u00b7 12 October 2026", "2026-10-12", "Delivered", true,
      ["Golden Reverie \u00b7 50 ml", "4 890 \u20b4"], false, ["View Order", true, "button"]],
    ["#AR1006 \u00b7 28 September 2026", "2026-09-28", "Cancelled", true,
      ["Citrus Muse \u00b7 50 ml", "3 950 \u20b4"], false, ["View Details", true, "button"]],
  ]);
  assert.deepEqual(await evaluate(() => {
    const card = globalThis.document.querySelector(".profile-order");
    return {
      items: [...card.querySelectorAll(".profile-order__items li")].map((item) => item.textContent),
      delivery: [...card.querySelectorAll(".profile-order__delivery p")].map((block) =>
        [...block.childNodes].filter((node) => node.nodeType === 3).map((line) => line.textContent)),
      note: card.lastElementChild.textContent,
    };
  }), {
    items: [
      "Golden Reverie \u00b7 50 ml \u00b7 Qty 1 \u2014 4 890 \u20b4",
      "Rose Veil \u00b7 50 ml \u00b7 Qty 1 \u2014 4 890 \u20b4",
    ],
    delivery: [
      ["Deliver to", "Emily Carter", "18 Khreshchatyk Street, Apt 12", "Kyiv, 01001, Ukraine"],
      ["Standard delivery \u00b7 Free", "Estimated arrival: 12\u201313 November", "Visa ending 4242 \u00b7 Paid", "Total: 9 780 \u20b4"],
    ],
    note: "Your order is being carefully prepared.",
  });
  events.length = 0;
  await checkState(initial);
  for (const [index, value] of edited.entries()) {
    await edit(index, value);
    await checkState(initial.map((original, field) => field === index ? value : original));
    await edit(index, initial[index]);
    await checkState(initial);
  }
  for (const [index, value] of edited.entries()) {
    await edit(index, value);
  }
  await checkState(edited);
  assert.deepEqual(await history(), originalHistory);

  for (const [index, value] of initial.entries()) {
    await edit(index, value);
  }

  const blur = () => evaluate(() => globalThis.document.activeElement.blur());
  const expectError = async (index, message = null) => {
    assert.deepEqual(await evaluate((index) => {
      const doc = globalThis.document;
      const field = doc.querySelectorAll("[data-profile-preview-form] input")[index];
      const id = field.getAttribute("aria-describedby");
      return [field.getAttribute("aria-invalid"), doc.getElementById(id)?.textContent ?? null];
    }, index), [message ? "true" : null, message]);
  };
  for (const [index, message] of [
    [0, "Enter your first name."],
    [1, "Enter your last name."],
    [2, "Enter your email address."],
  ]) {
    await edit(index, "   ");
    await expectError(index);
    await blur();
    await expectError(index, message);
    await edit(index, initial[index]);
    await expectError(index);
  }

  const unicodeName = "\u{10400}".repeat(113);
  await edit(0, "  " + unicodeName + "  ");
  await blur();
  await expectError(0);
  await checkState(["  " + unicodeName + "  ", ...initial.slice(1)]);
  await edit(0, unicodeName + "x");
  await blur();
  const groupError = "First and last name together must be 120 characters or fewer.";
  await expectError(0, groupError);
  await expectError(1, groupError);
  assert.equal(await evaluate(() =>
    globalThis.document.querySelector("[data-profile-validation-status]").textContent), groupError);
  await verifyViewport(evaluate, width);
  await edit(1, "Smith");
  await expectError(0);
  await expectError(1);
  await edit(0, "  Anne-Marie O\u2019Neil  ");
  await blur();
  await expectError(0);
  await edit(0, initial[0]);
  await edit(1, initial[1]);

  const email = [63, 63, 63, 61].map((length) => "a".repeat(length)).join(".");
  await edit(2, "name@");
  await blur();
  await expectError(2, "Enter a valid email address.");
  await edit(2, "a@" + email);
  await expectError(2, "Email address must be 254 characters or fewer.");
  await edit(2, "a@" + email.slice(0, -1));
  await expectError(2);
  await edit(2, initial[2]);

  await edit(3, "1".repeat(33));
  await blur();
  await expectError(3, "Phone number must be 32 characters or fewer.");
  await edit(3, "1".repeat(32));
  await expectError(3);
  await edit(3, " ");
  await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Backspace", windowsVirtualKeyCode: 8 });
  await blur();
  await expectError(3);
  assert.equal(await evaluate(() => globalThis.document.getElementById("profile-phone").value), "");
  await edit(3, initial[3]);
  await checkState(initial);

  await evaluate(() => {
    const form = globalThis.document.querySelector("[data-profile-preview-form]");
    form.querySelector("input").focus();
    form.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        form.dataset.enterPrevented = String(event.defaultPrevented);
      }
    });
  });
  await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  assert.equal(await evaluate(() =>
    globalThis.document.querySelector("[data-profile-preview-form]").dataset.enterPrevented), "true");

  const saveResult = await evaluate(() => {
    const form = globalThis.document.querySelector("[data-profile-preview-form]");
    const save = form.querySelector(".profile__save");
    const submissions = [];
    form.addEventListener("submit", (event) => submissions.push(event.defaultPrevented));
    const content = form.textContent;
    save.click();
    const clickSubmitted = submissions.length > 0;
    form.requestSubmit();
    return [save.type, save.disabled, clickSubmitted, submissions, form.textContent === content];
  });
  assert.deepEqual(saveResult, ["button", true, false, [true], true]);
  for (const [index, value] of initial.entries()) {
    await edit(index, value);
  }
  await checkState(initial);
  assert.deepEqual(await history(), originalHistory);
  const toggleState = () => evaluate(() =>
    globalThis.document.querySelector("[data-profile-order-example-toggle]").getAttribute("aria-pressed"));
  const toggleExample = async () => {
    await evaluate(() => globalThis.document.querySelector("[data-profile-order-example-toggle]").focus());
    await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  };
  const tab = async (modifiers = 0) => {
    for (const type of ["keyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, modifiers });
    }
  };
  await evaluate(() => globalThis.document.querySelector("[data-profile-order-example-toggle]").focus());
  await tab();
  assert.equal(await evaluate(() => globalThis.document.activeElement.matches("[data-profile-order-example-toggle]")), false);
  await tab(8);
  assert.equal(await evaluate(() => globalThis.document.activeElement.matches("[data-profile-order-example-toggle]")), true);
  assert.equal(await toggleState(), "false");
  await edit(0, "Emma");
  await edit(2, "name@");
  await blur();
  const editedForm = ["Emma", initial[1], "name@", initial[3]];
  await expectError(2, "Enter a valid email address.");
  await toggleExample();
  assert.equal(await toggleState(), "true");

  const example = await evaluate(async () => {
    const doc = globalThis.document;
    await doc.fonts.ready;
    const cards = doc.querySelectorAll(".profile__history .profile-order");
    const card = cards[0];
    const title = card.querySelector(".profile-order__title");
    const badge = card.querySelector(".profile-order__status");
    const footer = doc.querySelector("footer");
    footer.scrollIntoView({ block: "end" });
    const footerRect = footer.getBoundingClientRect();
    return {
      cards: cards.length,
      title: title.textContent,
      dateTime: title.querySelector("time").dateTime,
      label: card.getAttribute("aria-labelledby") === title.id,
      badge: badge.textContent,
      processingStyle: badge.classList.contains("profile-order__status--processing"),
      summary: [...card.querySelector(".profile-order__summary").children].map((line) => line.textContent),
      action: card.querySelector("[data-profile-order-disclosure]").textContent,
      overflow: doc.documentElement.scrollWidth > doc.documentElement.clientWidth,
      footerVisible: footerRect.top >= 0 && footerRect.bottom <= globalThis.innerHeight + 1,
    };
  });
  assert.deepEqual(example, {
    cards: 2,
    title: "#9007199254741094 \u00b7 10 November 2026",
    dateTime: "2026-11-09T22:30:00Z",
    label: true,
    badge: "Processing",
    processingStyle: true,
    summary: ["Golden Reverie \u00b7 50 ml", "8 100.00 \u20b4"],
    action: "View Order",
    overflow: false,
    footerVisible: true,
  });
  const firstId = "9007199254741094";
  const secondId = "9007199254741093";
  const selectorFor = (id) => '[data-profile-order-disclosure="' + id + '"]';
  const disclosureSelector = selectorFor(firstId);
  const disclosureState = () => evaluate(() => {
    const doc = globalThis.document;
    return [...doc.querySelectorAll("[data-profile-order-disclosure]")].map((button) => {
      const id = button.dataset.profileOrderDisclosure;
      const panel = doc.getElementById(button.getAttribute("aria-controls"));
      return [id, button.getAttribute("aria-expanded"), panel.hidden, panel.checkVisibility(),
        doc.activeElement === button, panel.id === "order-" + id + "-details",
        button.closest(".profile-order").contains(panel),
        panel.getAttribute("aria-labelledby") === panel.querySelector("h4").id];
    });
  });
  const expectOpen = async (expandedId, focusedId) => {
    assert.deepEqual(await disclosureState(), [firstId, secondId].map((id) => [
      id, String(id === expandedId), id !== expandedId, id === expandedId, id === focusedId, true, true, true,
    ]));
  };
  const focusDisclosure = (id) => evaluate((selector) => globalThis.document.querySelector(selector).focus(), selectorFor(id));
  const pressDisclosure = async (key, code, windowsVirtualKeyCode, inputText) => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode, text: inputText });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode });
  };
  await expectOpen(null, null);
  await click(disclosureSelector);
  await expectOpen(firstId, firstId);
  await focusDisclosure(secondId);
  await pressDisclosure("Enter", "Enter", 13, "\r");
  await expectOpen(secondId, secondId);
  await pressDisclosure(" ", "Space", 32, " ");
  await expectOpen(null, secondId);
  await click(selectorFor(secondId));
  await expectOpen(secondId, secondId);
  const secondDetails = await evaluate((selector) => {
    const doc = globalThis.document;
    const button = doc.querySelector(selector);
    const panel = doc.getElementById(button.getAttribute("aria-controls"));
    const card = button.closest(".profile-order");
    return { title: card.querySelector(".profile-order__title").textContent,
      status: card.querySelector(".profile-order__status").textContent,
      lines: panel.innerText.split("\n").map((line) => line.trim()).filter(Boolean) };
  }, selectorFor(secondId));
  assert.deepEqual(secondDetails, {
    title: "#9007199254741093 \u00b7 8 November 2026",
    status: "Delivered",
    lines: [
      "Order Details", "Santal Dusk \u00b7 50 ml \u00b7 Qty 1",
      "Unit price: 5 790.00 \u20b4 \u00b7 Line subtotal: 5 790.00 \u20b4",
      "Deliver to", "Second Example Recipient", "24 Example Avenue, Kyiv, 01002, Ukraine",
      "Delivery company: Example Carrier", "Delivery method: Standard delivery",
      "Requested delivery date: 2026-11-09", "Payment method: Pay on delivery", "Payment status: Paid on receipt",
      "Subtotal", "5 790.00 \u20b4", "Discount amount", "0.00 \u20b4", "Total", "5 790.00 \u20b4",
    ],
  });
  await focusDisclosure(firstId);
  await pressDisclosure(" ", "Space", 32, " ");
  await expectOpen(firstId, firstId);
  await pressDisclosure("Enter", "Enter", 13, "\r");
  await expectOpen(null, firstId);
  await click(disclosureSelector);
  await expectOpen(firstId, firstId);

  const expanded = await evaluate((selector) => {
    const doc = globalThis.document;
    const button = doc.querySelector(selector);
    const panel = doc.getElementById(button.getAttribute("aria-controls"));
    const footer = doc.querySelector("footer");
    footer.scrollIntoView({ block: "end" });
    const rect = footer.getBoundingClientRect();
    return {
      id: panel.id,
      lines: panel.innerText.split("\n").map((line) => line.trim()).filter(Boolean),
      overflow: doc.documentElement.scrollWidth > doc.documentElement.clientWidth,
      footerVisible: rect.top >= 0 && rect.bottom <= globalThis.innerHeight + 1,
    };
  }, disclosureSelector);
  assert.deepEqual(expanded, {
    id: "order-9007199254741094-details",
    lines: [
      "Order Details",
      "Golden Reverie \u00b7 50 ml \u00b7 Qty 2",
      "Unit price: 4 500.00 \u20b4 \u00b7 Line subtotal: 9 000.00 \u20b4",
      "Deliver to", "Sample Order Recipient", "18 Example Street, Apt 12, Kyiv, 01001, Ukraine",
      "Delivery company: Example Carrier", "Delivery method: Standard delivery",
      "Requested delivery date: 2026-11-12", "Payment method: Pay on delivery", "Payment status: Unpaid",
      "Applied discounts", "VIP customer \u00b7 10.00%",
      "Calculation base: 9 000.00 \u20b4 \u00b7 Applied amount: 900.00 \u20b4",
      "Subtotal", "9 000.00 \u20b4", "Discount amount", "900.00 \u20b4", "Total", "8 100.00 \u20b4",
    ],
    overflow: false,
    footerVisible: true,
  });
  await checkState(editedForm);
  await expectError(2, "Enter a valid email address.");
  await toggleExample();
  assert.equal(await toggleState(), "false");
  assert.deepEqual(await history(), originalHistory);
  await checkState(editedForm);
  await expectError(2, "Enter a valid email address.");

  await toggleExample();
  await expectOpen(firstId, null);
  await focusDisclosure(secondId);
  await pressDisclosure("Enter", "Enter", 13, "\r");
  await expectOpen(secondId, secondId);
  await checkState(editedForm);
  await expectError(2, "Enter a valid email address.");
  await toggleExample();
  assert.deepEqual(await history(), originalHistory);

  assert.deepEqual(events.filter(({ method, params }) => method === "Network.requestWillBeSent" &&
    (["Document", "XHR", "Fetch"].includes(params.type) || params.request.method !== "GET")), []);
}

async function verifyRouteMatrix({ send, evaluate, events }, origin) {
  const routes = new Map([
    [".", "[data-featured-grid] .product-card"],
    ["src/pages/catalog.html", "[data-catalog-grid] .product-card"],
    ["src/pages/details.html?id=golden-reverie", "[data-details-content]:not([hidden])"],
    ["src/pages/cart.html", "#cart-title"],
    ["src/pages/compare.html", "[data-compare-count]"],
    ["src/pages/checkout.html", "#checkout-title"],
    ["src/pages/profile.html", ".profile h1"],
    ["src/pages/register.html", "#register-status"],
    ["src/pages/signin.html", "#signin-status"],
    ["src/pages/components.html", "main"],
  ]);
  for (const width of [360, 768, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const [path, ready] of routes) {
      events.length = 0;
      const url = new URL(path, origin);
      assert.equal((await send("Page.navigate", { url: url.href })).errorText, undefined);
      const pagePath = url.pathname + url.search;
      const label = width + "px " + pagePath;
      await until(() => evaluate((path, ready) => {
        const doc = globalThis.document;
        return globalThis.location.pathname + globalThis.location.search === path &&
          doc.readyState === "complete" && Boolean(doc.querySelector(ready));
      }, pagePath, ready), label);
      if (width === 360 && (path === "." || path === "src/pages/catalog.html")) {
        const product = await until(async () => {
          const state = await evaluate(() => {
            const card = globalThis.document.querySelector(
            '.product-card[data-product-id="golden-reverie"][itemscope][itemtype="https://schema.org/Product"]',
          );
            const offer = card?.querySelector('[itemprop="offers"][itemscope][itemtype="https://schema.org/Offer"]');
            return {
              name: card?.querySelector('[itemprop="name"]')?.textContent,
              brand: card?.querySelector('[itemprop="brand"]')?.textContent,
              image: card?.querySelector('img[itemprop="image"]')?.getAttribute("src"),
              price: offer?.querySelector('meta[itemprop="price"]')?.content,
              currency: offer?.querySelector('meta[itemprop="priceCurrency"]')?.content,
            };
          });
          return state.name && state.brand && state.image && state.price && state.currency ? state : false;
        }, "loaded Schema.org Product and Offer");
        const expected = readJson("api/db.json").aroma_products.find(({ id }) => id === "golden-reverie");
        assert.equal(product.name, expected.name, label);
        assert.equal(product.brand, expected.brand, label);
        assert.ok(product.image?.endsWith(expected.images[0]), label);
        assert.match(product.price, /^\d+\.\d{2}$/, label);
        assert.equal(product.price, expected.variants.find(({ volume_ml }) => volume_ml === 50).price, label);
        assert.equal(product.currency, "UAH", label);
      }
      const page = await evaluate(async () => {
        const doc = globalThis.document;
        await doc.fonts.ready;
        const ids = [...doc.querySelectorAll("[id]")].map(({ id }) => id);
        return {
          duplicateIds: ids.filter((id, index) => ids.indexOf(id) !== index),
          overflow: doc.documentElement.scrollWidth > doc.documentElement.clientWidth,
          shell: Boolean(doc.querySelector("header a")),
          font: [...doc.fonts].some(({ status }) => status === "loaded"),
          footer: Boolean(doc.querySelector("footer")),
        };
      });
      assert.deepEqual(page, {
        duplicateIds: [], overflow: false, shell: true, font: true,
        footer: !/\/(signin|register)\.html$/.test(pagePath),
      }, label);
      const errors = events.filter(({ method, params }) =>
        method === "Runtime.exceptionThrown" ||
        (method === "Runtime.consoleAPICalled" && params.type === "error") ||
        (method === "Log.entryAdded" && params.entry.level === "error") ||
        (method === "Network.responseReceived" && params.response.status >= 400) ||
        (method === "Network.loadingFailed" && !params.canceled));
      assert.deepEqual(errors.map(({ method, params }) =>
        params.response?.url ?? params.entry?.text ?? params.errorText ?? method), [], label);
    }
  }
}

async function verifyComponentLinks({ send, evaluate, click }, origin) {
  for (const position of [1, 2]) {
    const url = new URL("src/pages/components.html", origin);
    url.searchParams.set("example", position);
    await send("Page.navigate", { url: url.href });
    await until(() => evaluate((href) => globalThis.location.href === href &&
      globalThis.document.readyState === "complete" &&
      globalThis.document.querySelectorAll(".component-preview__cards .product-card__action").length === 2,
    url.href), "both Components product examples");
    await click(".component-preview__cards .product-card:nth-child(" + position + ") .product-card__action");
    await until(() => evaluate(() => globalThis.location.search === "?id=golden-reverie" &&
      globalThis.document.querySelector("#perfume-name")?.textContent === "Golden Reverie"),
    "Golden Reverie from Components");
  }
}

async function verifyLab4Navigation({ send, evaluate, click }, home, apiOrigin) {
  const countCards = (count) => globalThis.document.querySelectorAll("[data-catalog-grid] .product-card").length === count;
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: home });
  await until(() => evaluate(() => globalThis.document.readyState === "complete" &&
    Boolean(globalThis.document.querySelector(".home-page__cta"))), "Home Shop Now");
  await click(".home-page__cta");
  await until(() => evaluate(countCards, 12), "the first Catalog page");
  await click(".catalog-page__pagination li:last-child button");
  await until(() => evaluate(() => new URL(globalThis.location.href).searchParams.get("page") === "2" &&
    globalThis.document.querySelectorAll("[data-catalog-grid] .product-card").length === 12), "Catalog pagination");
  await click(".catalog-page__pagination li:first-child button");
  await until(() => evaluate(countCards, 12), "the restored Catalog page");
  for (const id of ["golden-reverie", "rose-veil"]) {
    await click('[data-catalog-grid] [data-product-id="' + id + '"] .product-card__compare');
  }
  await click('header a[href$="/compare.html"]');
  await until(() => evaluate(() => globalThis.document.querySelector("[data-compare-table]")?.checkVisibility()),
    "two selected products in Compare");
  assert.deepEqual(await evaluate(() => [...globalThis.document.querySelectorAll(".compare-page__table thead th")]
    .slice(1).map(({ textContent }) => textContent)), ["Golden Reverie", "Rose Veil"]);
  await click('header a[href$="/catalog.html"]');
  await until(() => evaluate(countCards, 12), "Catalog from Compare");
  await click('header a[href$="/compare.html"]');
  await until(() => evaluate(() => globalThis.document.querySelector("[data-compare-table]")?.checkVisibility()),
    "comparison preserved across navigation");
  await click(".compare-page__details");
  await until(() => evaluate(() => globalThis.location.search === "?id=golden-reverie" &&
    globalThis.document.querySelector("#perfume-name")?.textContent === "Golden Reverie"), "Details from Compare");
  await click('header a[href$="/catalog.html"]');
  await until(() => evaluate(countCards, 12), "Catalog from Details");
  await evaluate(() => {
    const search = globalThis.document.getElementById("catalog-search");
    search.value = "Golden Reverie";
    search.dispatchEvent(new globalThis.Event("input", { bubbles: true }));
  });
  await until(() => evaluate(countCards, 1), "the filtered Catalog result");
  await evaluate(() => {
    const doc = globalThis.document;
    for (const [id, value] of [["catalog-volume", "2"], ["catalog-price", "0-1000"]]) {
      const select = doc.getElementById(id);
      select.value = value;
      select.dispatchEvent(new globalThis.Event("change", { bubbles: true }));
    }
  });
  await until(() => evaluate(() => globalThis.document.querySelector("[data-catalog-grid] .price")?.textContent.includes("290")),
    "Catalog displays the variant matching both volume and price");
  await click('[data-catalog-grid] [data-product-id="golden-reverie"] .product-card__action');
  await until(() => evaluate(() => globalThis.location.search === "?id=golden-reverie" &&
    globalThis.document.querySelector("#perfume-name")?.textContent === "Golden Reverie"),
  "Details from Catalog");

  await send("Page.navigate", { url: new URL("src/pages/signin.html", home).href });
  await until(() => evaluate(() => {
    const doc = globalThis.document;
    return doc.readyState === "complete" && Boolean(doc.querySelector("#signin-status")?.closest("form").noValidate);
  }), "Sign In");
  await evaluate(() => {
    const doc = globalThis.document;
    const form = doc.querySelector("form");
    form.elements.email.value = "browser-audit@example.test";
    form.elements.password.value = "fixture-password";
    form.requestSubmit();
  });
  assert.match(await evaluate(() => globalThis.document.getElementById("signin-status").textContent), /unavailable/i);
  await evaluate(() => globalThis.document.querySelector('a[href$="/register.html"]').click());
  await until(() => evaluate(() => {
    const status = globalThis.document.querySelector("#register-status");
    return Boolean(status?.closest("form").noValidate);
  }), "Registration from Sign In");
  await evaluate(() => globalThis.document.querySelector("form").requestSubmit());
  assert.equal(await evaluate(() => globalThis.document.activeElement.getAttribute("aria-invalid")), "true");
  await evaluate(() => {
    const form = globalThis.document.querySelector("form");
    form.elements.name.value = "Browser Audit";
    form.elements.email.value = "browser-audit@example.test";
    form.querySelectorAll('input[type="password"]').forEach((input) => { input.value = "fixture-password"; });
    form.requestSubmit();
  });
  await until(async () => {
    const response = await globalThis.fetch(apiOrigin + "/registration_requests");
    const [record] = await response.json();
    return record;
  }, "Registration request recorded by json-server");
  const [record] = await (await globalThis.fetch(apiOrigin + "/registration_requests")).json();
  assert.deepEqual(Object.keys(record).sort(), ["email", "full_name", "id"]);
  assert.equal(record.email, "browser-audit@example.test");
}

test("Store previews work across mobile and desktop widths", { timeout: 120000 }, async (t) => {
  const temp = mkdtempSync(join(tmpdir(), "aroma-smoke-"));
  const mock = jsonServer.create();
  mock.use(jsonServer.defaults({ logger: false }));
  mock.use(jsonServer.rewriter(readJson("api/routes.json")));
  const database = readJson("api/db.json");
  const golden = database.aroma_products.find((product) => product.id === "golden-reverie");
  const initialVariants = globalThis.structuredClone(golden.variants);
  let stockResponse = null;
  let previewConcentration;
  const methods = [];
  mock.use((request, response, next) => {
    methods.push(request.method);
    if (request.path === "/aroma_products" && request.query.id === golden.id) {
      if (stockResponse === "missing") {
        response.json([{ ...golden, variants: golden.variants.filter((variant) => variant.volume_ml !== 2) }]);
        return;
      }
      if (stockResponse === "summary-edge-cases") {
        response.json([{
          ...golden, name: "<b>Golden Reverie</b>", images: [],
          variants: golden.variants.map((variant) => variant.volume_ml === 50
            ? { ...variant, is_active: false } : { ...variant, price: null }),
        }]);
        return;
      }
      if (stockResponse === "failed") {
        response.status(503).json({ error: "Stock lookup unavailable" });
        return;
      }
    }
    if (request.path === "/aroma_products" && request.query.id === "rose-veil" && previewConcentration) {
      const product = database.aroma_products.find(({ id }) => id === "rose-veil");
      response.json([{ ...product, concentration: previewConcentration }]);
      return;
    }
    next();
  });
  const mockRouter = jsonServer.router(database);
  mock.db = mockRouter.db;
  mock.use(catalogMiddleware);
  mock.use(mockRouter);
  const mockServer = mock.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => mockServer.close(resolve)));
  await once(mockServer, "listening");
  const apiOrigin = "http://127.0.0.1:" + mockServer.address().port;

  env.VITE_API_MODE = "mock";
  env.VITE_API_BASE_URL = apiOrigin;
  const vite = await createServer({
    ...config, root, configFile: false, cacheDir: join(temp, "vite"),
    server: { host: "127.0.0.1", port: 0, open: false, hmr: false },
  });
  t.after(() => vite.close());
  await vite.listen();
  const home = "http://127.0.0.1:" + vite.httpServer.address().port + "/";

  await t.test("Profile order detail fixture fails closed for invalid or mismatched data", () => {
    const { orders: [order, second] } = readJson("src/templates/fixtures/profile-order-list-example.json");
    const detail = readProfileOrderDetail(order.order_id);
    const secondDetail = readProfileOrderDetail(second.order_id);
    assert.equal(detail.order_id, order.order_id);
    assert.equal(secondDetail.order_id, second.order_id);
    assert.equal(readProfileOrderDetail(order.order_id, () => JSON.stringify(secondDetail)), null);
    assert.equal(readProfileOrderDetail(second.order_id, () => JSON.stringify(detail)), null);
    assert.equal(readProfileOrderDetail(second.order_id, () => JSON.stringify({ ...secondDetail, recipient: null })), null);
    assert.equal(readProfileOrderDetail("9007199254741095"), null);
    assert.equal(readProfileOrderDetail(order.order_id, () => "{"), null);
    assert.equal(readProfileOrderDetail(order.order_id, () => JSON.stringify(order)), null);
    assert.equal(readProfileOrderDetail(order.order_id, () => {
      throw new Error("Fixture missing");
    }), null);
  });

  const { send, evaluate, click, events } = await browserSession(t, temp);
  const productLink = '.home-page__grid a[href$="?id=golden-reverie"]';

  for (const width of [360, 1440]) {
    events.length = 0;
    await send("Emulation.setDeviceMetricsOverride", {
      width, height: 900, deviceScaleFactor: 1, mobile: false,
    });
    const navigation = await send("Page.navigate", { url: home });
    assert.equal(navigation.errorText, undefined);
    await until(() => evaluate((selector, url) => globalThis.location.href === url &&
      globalThis.document.readyState === "complete" && Boolean(globalThis.document.querySelector(selector)), productLink, home),
    "the featured Golden Reverie link");
    await verifyViewport(evaluate, width);

    await click(productLink);
    await until(() => evaluate(() =>
      globalThis.document.querySelector("#perfume-name")?.textContent === "Golden Reverie" &&
      globalThis.document.querySelector("[data-details-content]").hidden === false), "Golden Reverie from the mock API");
    const location = new URL(await evaluate(() => globalThis.location.href));
    assert.equal(location.pathname, "/src/pages/details.html");
    assert.equal(location.searchParams.get("id"), "golden-reverie");

    assert.deepEqual(await productState(evaluate), {
      variant: "golden-reverie-50ml", price: "\u20b44,890.00",
      availability: "50 ml \u00b7 In stock (5)", quantity: "1", cartDisabled: false,
    });
    await click('[name=perfume-variant][value="golden-reverie-2ml"]');
    assert.deepEqual(await productState(evaluate), {
      variant: "golden-reverie-2ml", price: "\u20b4290.00",
      availability: "2 ml sample \u00b7 In stock (2)", quantity: "1", cartDisabled: false,
    });
    await click("[data-quantity-plus]");
    assert.equal((await productState(evaluate)).quantity, "2");
    await click('[name=perfume-variant][value="golden-reverie-50ml"]');
    const reset = await productState(evaluate);
    assert.equal(reset.variant, "golden-reverie-50ml");
    assert.equal(reset.quantity, "1");
    assert.equal(reset.cartDisabled, false);
    await verifyViewport(evaluate, width);
    verifyBrowserEvents(events, apiOrigin);
    await t.test(width + "px Cart preview persists edits and empty carts", async () => {
      await verifyCartPreview({ send, evaluate, click }, new URL("src/pages/cart.html", home).href, width);
    });
    await t.test(width + "px Details adds mock variants to Cart and handles errors", async () => {
      await verifyMockHandoff({ send, evaluate, click }, location.href, width, (response) => {
        stockResponse = response;
      });
    });
    verifyNoCartApiRequests(events);
    t.diagnostic(width + "px journey passed");
  }
  for (const width of [360, 768, 1440]) {
    await t.test(width + "px review preview validates, cancels, and simulates confirmation", async () => {
      await verifyReviewValidation({ send, evaluate, click }, new URL("src/pages/components.html", home).href, width);
    });
  }
  for (const width of [360, 768, 1440]) {
    await t.test(width + "px Profile preview validates edits locally and preserves history", async () => {
      await verifyProfileFormState({ send, evaluate, click, events }, new URL("src/pages/profile.html", home).href, width);
    });
  }
  for (const [width, slug, subtitle, concentration] of [
    [360, "golden-reverie", "Golden Reverie"],
    [768, "rose-veil", "Rose Veil"],
    [1440, "rose-veil", "Rose Veil · Eau de toilette", "Eau de toilette"],
  ]) {
    await t.test(width + "px Details review preview uses the loaded product and original trigger", async () => {
      const details = new URL("src/pages/details.html", home);
      details.searchParams.set("id", slug);
      // Exercise the concentration branch with an ephemeral mock response.
      previewConcentration = concentration;
      events.length = 0;
      try {
        await verifyReviewValidation({ send, evaluate, click }, details.href, width, {
          opener: ".details-page__review-action",
          subtitle,
        });
        assert.deepEqual(events.filter(({ method, params }) =>
          method === "Network.requestWillBeSent" && params.request.method === "POST"), []);
      } finally {
        previewConcentration = undefined;
      }
    });
  }

  await t.test("review Sign In returns to the same product without opening or submitting a review", async () => {
    for (const [slug, name] of [["golden-reverie", "Golden Reverie"], ["rose-veil", "Rose Veil"]]) {
      const destination = "/src/pages/details.html?id=" + slug;
      await verifyReviewSignInReturn({ send, evaluate, events }, home, destination, destination, name);
    }
  });

  await t.test("invalid and external review Sign In returns use the local Catalog fallback", async () => {
    for (const destination of ["/src/pages/details.html?id=rose--veil", "https://elsewhere.example/src/pages/details.html?id=rose-veil"]) {
      await verifyReviewSignInReturn({ send, evaluate, events }, home, destination, "/src/pages/catalog.html", null);
    }
  });

  const checkoutUrl = new URL("src/pages/checkout.html", home).href;
  // Match the Figma content viewport without Chromium's Windows scrollbar gutter.
  await send("Emulation.setScrollbarsHidden", { hidden: true });
  try {
    for (const width of [360, 768, 1440]) {
      await t.test(width + "px Checkout preview shows the reference layout without submitting", async () => {
        await verifyCheckoutPreview({ send, evaluate, events }, checkoutUrl, width);
        await verifyCheckoutMethodAccessibility({ send, evaluate }, width);
      });
    }
    await t.test("Checkout preview edits all fields and retains values across focus and viewport changes", async () => {
      await verifyCheckoutEditing({ send, evaluate, events }, checkoutUrl);
    });
    await t.test("Checkout validates required fields without enabling Place Order", async (subtest) => {
      await send("Emulation.setFocusEmulationEnabled", { enabled: true });
      subtest.after(() => send("Emulation.setFocusEmulationEnabled", { enabled: false }));
      await verifyCheckoutValidation({ send, evaluate, events }, checkoutUrl);
    });
    await t.test("development mock Checkout reads and displays the saved cart without mutations", async () => {
      await verifyMockCheckoutSummary({ send, evaluate, events }, checkoutUrl, (value) => { stockResponse = value; });
    });
    await t.test("example checkout quote renders ready, empty, blocked and invalid states without submitting", async () => {
      await verifyExampleCheckoutQuote({ send, evaluate, events }, checkoutUrl);
    });
    await t.test("changed quote requires explicit fixture acknowledgement and rejects unpayable quotes", async (subtest) => {
      await send("Emulation.setFocusEmulationEnabled", { enabled: true });
      subtest.after(() => send("Emulation.setFocusEmulationEnabled", { enabled: false }));
      await verifyChangedCheckoutQuote({ send, evaluate, click, events }, checkoutUrl);
    });
    await t.test("Checkout image fallbacks retain size and descriptive text", async () => {
      await send("Network.setCacheDisabled", { cacheDisabled: true });
      await send("Network.setBlockedURLs", { urls: ["*/aroma/home/golden-reverie.jpg", "*/aroma/home/rose-veil.jpg"] });
      try {
        await verifyCheckoutPreview({ send, evaluate, events }, checkoutUrl, 360, true);
      } finally {
        await send("Network.setBlockedURLs", { urls: [] });
        await send("Network.setCacheDisabled", { cacheDisabled: false });
      }
    });
  } finally {
    await send("Emulation.setScrollbarsHidden", { hidden: false });
  }

  await t.test("every development route loads at all three viewport widths", () => verifyRouteMatrix({ send, evaluate, events }, home));

  assert(methods.length > 0);
  assert(methods.every((method) => method === "GET"), "Mock inventory requests must be read-only");
  const response = await globalThis.fetch(apiOrigin + "/aroma_products?id=golden-reverie");
  const [current] = await response.json();
  assert.deepEqual(current.variants, initialVariants);

  await t.test("Components example links open the matching perfume", () => verifyComponentLinks({ send, evaluate, click }, home));

  if (env.AROMA_AUDIT_DEV_ORIGIN) {
    await t.test("documented development startup serves all registered routes", () =>
      verifyRouteMatrix({ send, evaluate, events }, env.AROMA_AUDIT_DEV_ORIGIN));
  }

  await t.test("Lab 4 navigation and Registration use json-server", () => verifyLab4Navigation({ send, evaluate, click }, home, apiOrigin));

  await t.test("FastAPI development mode isolates mock cart storage and requests", async (subtest) => {
    env.VITE_API_MODE = "fastapi";
    const server = await createServer({
      ...config, root, configFile: false, cacheDir: join(temp, "vite-fastapi"),
      server: { host: "127.0.0.1", port: 0, open: false, hmr: false },
    });
    subtest.after(() => server.close());
    await server.listen();
    const origin = "http://127.0.0.1:" + server.httpServer.address().port;
    await verifyIsolatedCartMode({ send, evaluate, events }, origin, false);
    await send("Emulation.setScrollbarsHidden", { hidden: true });
    try {
      await verifyCheckoutPreview({ send, evaluate, events }, new URL("src/pages/checkout.html", origin).href, 360);
      assert.equal(await evaluate(() =>
        globalThis.document.querySelector("[data-checkout-summary-switch]").checkVisibility()), false);
    } finally {
      await send("Emulation.setScrollbarsHidden", { hidden: false });
    }
  });

  await t.test("build rejects NODE_ENV=development before writing output", async () => {
    const outDir = join(temp, "rejected-build");
    const previousNodeEnv = env.NODE_ENV;
    env.NODE_ENV = "development";
    try {
      await assert.rejects(build({
        ...config, root, configFile: false, build: { ...config.build, outDir },
      }), /AROMA build requires NODE_ENV=production/);
      assert.equal(existsSync(outDir), false, "A rejected build must leave no output");
    } finally {
      if (previousNodeEnv === undefined) {
        delete env.NODE_ENV;
      } else {
        env.NODE_ENV = previousNodeEnv;
      }
    }
  });

  await t.test("production ships no mock cart code and ignores browser mock overrides", async (subtest) => {
    env.VITE_API_MODE = "mock";
    const outDir = join(temp, "production");
    const production = {
      ...config, root, configFile: false,
      build: { ...config.build, outDir, reportCompressedSize: false },
      logLevel: "error",
    };
    // The preceding Vite dev server may have set NODE_ENV for this process.
    const previousNodeEnv = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      await build(production);
    } finally {
      if (previousNodeEnv === undefined) {
        delete env.NODE_ENV;
      } else {
        env.NODE_ENV = previousNodeEnv;
      }
    }
    const assets = readdirSync(outDir, { recursive: true }).filter((file) => /\.m?js$/.test(file));
    assert(assets.length > 0, "Production build must emit JavaScript");
    for (const file of assets) {
      assert.doesNotMatch(readFileSync(join(outDir, file), "utf8"), /\/registration_requests/, file);
    }
    for (const file of assets) {
      assert.doesNotMatch(readFileSync(join(outDir, file), "utf8"),
        /mock-cart-(?:handoff|storage)|aroma:mock:cart:v1|Checking mock cart availability|Could not save the mock cart/,
        file);
    }
    const previewArtifacts = readdirSync(outDir, { recursive: true })
      .filter((file) => /\.(html|js|map)$/.test(file));
    for (const file of previewArtifacts.filter((path) => path.endsWith(".map"))) {
      const map = JSON.parse(readFileSync(join(outDir, file), "utf8"));
      assert(!map.sourcesContent?.some((source) => typeof source === "string"), file);
    }
    for (const file of previewArtifacts) {
      assert.doesNotMatch(readFileSync(join(outDir, file), "utf8"),
        /setupMockAdd|mock-cart-(?:handoff|storage)|aroma:mock:cart:v1|Checking mock cart availability/,
        file);
      assert.doesNotMatch(readFileSync(join(outDir, file), "utf8"),
        /Review overlay previews|review-rating-preview|review-rating-error|review-display-name-error|component-preview__open-review|review-overlay__cancel|review-preview-notice|Development simulation only|review-overlay__back|details-review-preview|review-preview-trigger/, file);
    }
    const profileHtml = readFileSync(join(outDir, "src/pages/profile.html"), "utf8");
    assert.match(profileHtml, /Account details, order history, and account actions are unavailable/);
    assert.equal(readdirSync(outDir, { recursive: true }).some((file) => /profile-order-(?:list|detail|second-detail)-example\.json$/.test(file)), false);
    for (const file of previewArtifacts) {
      assert.doesNotMatch(readFileSync(join(outDir, file), "utf8"),
        /profile-preview\.js|profile-order-(?:list|detail|second-detail)-example\.json|data-profile-order-disclosure|Development preview controls|Sample Order Recipient|Second Example Recipient|9007199254741093|data-profile-order-example|Example order API response|9007199254741094|order-history-display-adapter|data-profile-preview-form|data-profile-validation-status|profileDirty|Emily Carter|AR1048|AR1034|AR1021|AR1006|Visa ending 4242|profile-orders\.json|18 Khreshchatyk Street|Your order is being carefully prepared|emily\.carter@email\.com|\+380 67 123 45 67/, file);
    }
    const checkoutHtml = readFileSync(join(outDir, "src/pages/checkout.html"), "utf8");
    assert.match(checkoutHtml, /Checkout is currently unavailable/);
    for (const file of previewArtifacts) {
      assert.doesNotMatch(readFileSync(join(outDir, file), "utf8"),
        /emily\.carter@email\.com|Khreshchatyk Street|Apartment 12|67 123 45 67|checkout-postcode-error|Selected delivery method|Selected payment method|data-checkout-preview|data-checkout-required-message|data-checkout-summary-switch|checkout-(?:mock-summary|preview)\.js|checkout-mock-summary|Mock cart summary|Loading mock cart|checkout-quote-(?:summary|preview|display-adapter)|Example server quote|checkout-changed-quote|checkout-quote-changed-preview|QUOTE_CHANGED|qr_2pK|18810\.00|qr_7vA|17100\.00|9 780|Figma reference prices|Place Order/, file);
    }
    const server = await preview({
      ...production, preview: { host: "127.0.0.1", port: 0, open: false },
    });
    subtest.after(() => new Promise((resolve) => server.httpServer.close(resolve)));
    assert.equal(server.config.base, "/ParfumeStore/");
    const origin = "http://127.0.0.1:" + server.httpServer.address().port + server.config.base;
    await verifyRouteMatrix({ send, evaluate, events }, origin);
    await verifyComponentLinks({ send, evaluate, click }, origin);
    await verifyIsolatedCartMode({ send, evaluate, events }, origin, true);
    await send("Page.navigate", { url: new URL("src/pages/register.html", origin).href });
    await until(() => evaluate(() => globalThis.document.getElementById("register-status")?.closest("form").noValidate),
      "production Registration validation ready");
    events.length = 0;
    await evaluate(() => {
      const form = globalThis.document.querySelector("form");
      form.elements.name.value = "Browser Audit";
      form.elements.email.value = "browser-audit@example.test";
      form.querySelectorAll('input[type="password"]').forEach((input) => { input.value = "fixture-password"; });
      form.requestSubmit();
    });
    assert.match(await evaluate(() => globalThis.document.getElementById("register-status").textContent), /unavailable/i);
    assert.equal(events.some(({ method, params }) =>
      method === "Network.requestWillBeSent" && params.request.method === "POST"), false);
  });
});

