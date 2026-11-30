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
import { build, createServer, preview } from "vite";
import config from "../vite.config.js";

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
    const details = await open("/src/pages/details.html?id=golden-reverie&VITE_API_MODE=mock&mode=mock&DEV=true",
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

    await open("/src/pages/cart.html?VITE_API_MODE=mock&mode=mock&DEV=true#development-cart-preview");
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
    return globalThis.location.href === url && doc.readyState === "complete" &&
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
      headings: [...doc.querySelectorAll(".checkout-page h2")].map((heading) => heading.textContent),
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
    ["country", "text", "shipping country-name", "Ukraine"],
  ];
  const state = () => evaluate(() => {
    const doc = globalThis.document;
    return {
      values: [...doc.querySelectorAll(".checkout-page input")].map((input) => input.value),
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
    return [postcode.value, postcode.getAttribute("aria-invalid"), doc.getElementById("checkout-apartment").required];
  }), ["", "true", false]);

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

    // A synthetic paste tests event handling without writing to the system clipboard.
    assert.equal(await evaluate((value) => {
      const clipboardData = new globalThis.DataTransfer();
      clipboardData.setData("text/plain", value);
      return globalThis.document.activeElement.dispatchEvent(new globalThis.ClipboardEvent("paste", {
        clipboardData, bubbles: true, cancelable: true,
      }));
    }, value), true);
    await send("Input.insertText", { text: value });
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

test("Store previews work across mobile and desktop widths", { timeout: 60000 }, async (t) => {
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
  mock.use(jsonServer.router(database));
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
      });
    }
    await t.test("Checkout preview edits all fields and retains values across focus and viewport changes", async () => {
      await verifyCheckoutEditing({ send, evaluate, events }, checkoutUrl);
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

  assert(methods.length > 0);
  assert(methods.every((method) => method === "GET"), "Mock inventory requests must be read-only");
  const response = await globalThis.fetch(apiOrigin + "/aroma_products?id=golden-reverie");
  const [current] = await response.json();
  assert.deepEqual(current.variants, initialVariants);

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
      assert.doesNotMatch(readFileSync(join(outDir, file), "utf8"),
        /mock-cart-(?:handoff|storage)|aroma:mock:cart:v1|Checking mock cart availability|Could not save the mock cart/,
        file);
    }
    const previewArtifacts = readdirSync(outDir, { recursive: true })
      .filter((file) => /\.(html|js|map)$/.test(file));
    for (const file of previewArtifacts) {
      assert.doesNotMatch(readFileSync(join(outDir, file), "utf8"),
        /Review overlay previews|review-rating-preview|review-rating-error|review-display-name-error|component-preview__open-review|review-overlay__cancel|review-preview-notice|Development simulation only|review-overlay__back|details-review-preview|review-preview-trigger/, file);
    }
    const checkoutHtml = readFileSync(join(outDir, "src/pages/checkout.html"), "utf8");
    assert.match(checkoutHtml, /Checkout is currently unavailable/);
    for (const file of previewArtifacts) {
      assert.doesNotMatch(readFileSync(join(outDir, file), "utf8"),
        /emily\.carter@email\.com|Khreshchatyk Street|Apartment 12|67 123 45 67|checkout-postcode-error|9 780|Figma reference prices|Place Order/, file);
    }
    const server = await preview({
      ...production, preview: { host: "127.0.0.1", port: 0, open: false },
    });
    subtest.after(() => new Promise((resolve) => server.httpServer.close(resolve)));
    const origin = "http://127.0.0.1:" + server.httpServer.address().port;
    await verifyIsolatedCartMode({ send, evaluate, events }, origin, true);
  });
});

