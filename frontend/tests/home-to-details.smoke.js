import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { env } from "node:process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";
import jsonServer from "json-server";
import { createServer } from "vite";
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

test("Home to Golden Reverie Details works at 360px and 1440px", { timeout: 60000 }, async (t) => {
  const temp = mkdtempSync(join(tmpdir(), "aroma-smoke-"));
  const mock = jsonServer.create();
  mock.use(jsonServer.defaults({ logger: false }));
  mock.use(jsonServer.rewriter(readJson("api/routes.json")));
  mock.use(jsonServer.router(readJson("api/db.json")));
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
      availability: "50 ml \u00b7 In stock (5)", quantity: "1", cartDisabled: true,
    });
    await click('[name=perfume-variant][value="golden-reverie-2ml"]');
    assert.deepEqual(await productState(evaluate), {
      variant: "golden-reverie-2ml", price: "\u20b4290.00",
      availability: "2 ml sample \u00b7 In stock (2)", quantity: "1", cartDisabled: true,
    });
    await click("[data-quantity-plus]");
    assert.equal((await productState(evaluate)).quantity, "2");
    await click('[name=perfume-variant][value="golden-reverie-50ml"]');
    const reset = await productState(evaluate);
    assert.equal(reset.variant, "golden-reverie-50ml");
    assert.equal(reset.quantity, "1");
    assert.equal(reset.cartDisabled, true);
    await verifyViewport(evaluate, width);
    verifyBrowserEvents(events, apiOrigin);
    t.diagnostic(width + "px journey passed");
  }
});

