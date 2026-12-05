// Run after the production build with PLAYWRIGHT_MODULE and CHROMIUM_PATH set.
import assert from "node:assert/strict";
import console from "node:console";
import { spawn } from "node:child_process";
import { copyFile, mkdtemp, readFile, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { env, execPath } from "node:process";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath, pathToFileURL, URL } from "node:url";
import ExcelJS from "exceljs";
import { reportFromOrders } from "../src/js/services/admin/mock-admin-data.js";

const { chromium } = await import(pathToFileURL(env.PLAYWRIGHT_MODULE).href);
const cwd = fileURLToPath(new URL("../", import.meta.url));
const base = "http://localhost:4173/ParfumeStore/";
const appApi = "http://localhost:5174";
const api = "http://localhost:45174";
const fixture = join(cwd, "api", "db.json");
const orders = JSON.parse(await readFile(fixture)).aroma_orders;
const temporary = await mkdtemp(join(tmpdir(), "aroma-browser-"));
const database = join(temporary, "db.json");
const servers = [];
let browser;

function run(script, args) {
  servers.push(spawn(execPath, [script, ...args], { cwd, stdio: "ignore", windowsHide: true }));
}

async function ready(url) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await globalThis.fetch(url).catch(() => null);
    if (response?.ok) {return;}
    await setTimeout(100);
  }
  throw new Error("Server failed to start at " + url);
}

try {
  for (const url of [base, api]) {
    assert.equal(await globalThis.fetch(url).then(() => true, () => false), false, "Test port already in use: " + url);
  }
  await copyFile(fixture, database);
  run("node_modules/json-server/lib/cli/bin.js", ["--watch", database, "--port", "45174"]);
  run("node_modules/vite/bin/vite.js", ["preview", "--port", "4173", "--strictPort"]);
  await Promise.all([ready(base), ready(api + "/aroma_orders")]);
  browser = await chromium.launch({ executablePath: env.CHROMIUM_PATH });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  await page.route(appApi + "/**", route => route.continue({ url: route.request().url().replace(appApi, api) }));
  await page.clock.setFixedTime(new Date("2026-12-05T10:00:00Z"));
  const errors = [];
  const downloads = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    const simulatedFailure = message.location().url === appApi + "/aroma_orders" && message.text().includes("503");
    if (message.type() === "error" && !simulatedFailure) {errors.push(message.text());}
  });
  page.on("download", download => downloads.push(download.suggestedFilename()));

  await page.goto(base + "src/pages/admin/products.html");
  const nav = page.locator(".admin-navigation");
  const navigate = (name) => nav.getByRole("link", { name, exact: true }).click();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), width);
    await page.goto(base + "src/pages/admin/orders.html");
    await navigate("Products");
    const search = page.locator("#admin-products-search");
    await search.fill("Golden Reverie");
    await page.getByText("Golden Reverie", { exact: true }).filter({ visible: true }).first().waitFor();

    await navigate("Orders");
    const order = page.locator(".admin-orders__view:visible").first();
    await order.click();
    await page.locator("dialog[open]").waitFor();
    await page.keyboard.press("Escape");

    await navigate("Discounts");
    await page.locator('[data-discount-edit] button[aria-haspopup="dialog"]:visible').first().click();
    await page.locator("dialog[open]").waitFor();
    await page.keyboard.press("Escape");

    await navigate("Reports");
    await page.waitForFunction(() => !globalThis.document.querySelector("#admin-reports-period").disabled);
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), width);
  }
  console.log("Storefront loaded and all four Admin routes passed smoke checks.");

  const pagePeriod = page.locator("#admin-reports-period");
  const trigger = page.getByRole("button", { name: "Export report", exact: true });
  const dialog = page.getByRole("dialog", { name: "Export Sales Report" });
  const period = dialog.getByLabel("Reporting Period");
  const from = dialog.getByLabel("Start Date");
  const to = dialog.getByLabel("End Date");
  const submit = dialog.getByRole("button", { name: "Download Excel" });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  const revenue = page.locator('[data-report-metric="revenue"]');
  const reportUrl = page.url();
  const start = "2026-11-01";
  const end = "2026-11-09";
  const expected = reportFromOrders(orders, start, end);

  await pagePeriod.selectOption("30");
  const originalMetric = await revenue.textContent();
  await trigger.click();
  assert.equal(await period.inputValue(), "custom");
  assert.equal(await from.inputValue(), "2026-11-06");
  assert.equal(await to.inputValue(), "2026-12-05");
  assert(await period.evaluate(element => element === globalThis.document.activeElement));
  await period.selectOption("last6Months");
  assert(await from.isHidden());
  assert.equal(await pagePeriod.inputValue(), "30");
  assert.equal(await revenue.textContent(), originalMetric);

  await period.selectOption("custom");
  await from.fill(end);
  await to.fill(start);
  await submit.click();
  assert.match(await dialog.locator("#report-export-validation").textContent(), /start date must be on or before/i);
  assert.equal(await to.getAttribute("aria-invalid"), "true");
  assert.equal(downloads.length, 0);

  async function downloadReport() {
    const [download] = await Promise.all([page.waitForEvent("download"), submit.click()]);
    assert.match(download.suggestedFilename(), /^AROMA_Sales_Report_[\w-]+\.xlsx$/);
    const bytes = await readFile(await download.path());
    assert(bytes.length > 0);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes);
    assert.deepEqual(workbook.worksheets.map(sheet => sheet.name),
      ["Overview", "Revenue", "Order Statuses", "Top Perfumes", "Discount Usage"]);
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => globalThis.document.activeElement === globalThis.document.querySelector(".admin-reports__export button"));
    assert.equal(page.url(), reportUrl);
    return workbook;
  }

  await from.fill(start);
  await to.fill(end);
  await page.route(appApi + "/aroma_orders", async route => {
    await setTimeout(300);
    await route.fulfill({ status: 503, json: {} });
  });
  await submit.click();
  const generating = dialog.getByRole("button", { name: "Generating…" });
  assert(await generating.isDisabled());
  await page.keyboard.press("Escape");
  assert(await dialog.isVisible());
  await dialog.getByRole("alert").filter({ hasText: "Could not load orders" }).waitFor();
  assert.equal(downloads.length, 0);
  assert(await submit.isEnabled());
  await page.unroute(appApi + "/aroma_orders");

  const workbook = await downloadReport();
  assert.equal(downloads[0], "AROMA_Sales_Report_2026-11-01_to_2026-11-09.xlsx");
  assert.equal(workbook.getWorksheet("Overview").getCell("B8").value, Number(expected.metrics.revenue));
  assert.equal(workbook.getWorksheet("Overview").getCell("B9").value, expected.metrics.orders);
  assert.equal(workbook.getWorksheet("Order Statuses").getCell("B5").value, expected.statuses.delivered);
  assert.equal(workbook.getWorksheet("Top Perfumes").getCell("A3").value, expected.topPerfumes[0].name);
  assert.equal(await pagePeriod.inputValue(), "30");
  assert.equal(await revenue.textContent(), originalMetric);

  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 600 });
    await trigger.click();
    assert.equal(await period.inputValue(), "custom");
    const bounds = await dialog.boundingBox();
    assert(bounds.x >= 0 && bounds.x + bounds.width <= width);
    assert(bounds.y >= 0 && bounds.y + bounds.height <= 600);
    assert(await dialog.evaluate(element => element.scrollWidth === element.clientWidth));
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), width);
    for (const input of [from, to, submit]) {
      const control = await input.boundingBox();
      assert(control.x >= bounds.x && control.x + control.width <= bounds.x + bounds.width);
    }
    for (let index = 0; index < 7; index++) {
      await page.keyboard.press("Tab");
      assert(await dialog.evaluate(element => element.contains(globalThis.document.activeElement) || globalThis.document.activeElement === globalThis.document.body));
    }
    await cancel.click();
    await dialog.waitFor({ state: "hidden" });
  }
  assert.equal(downloads.length, 1);

  await trigger.click();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert(await trigger.evaluate(element => element === globalThis.document.activeElement));
  await trigger.click();
  await from.fill("2020-01-01");
  await to.fill("2020-01-01");
  const empty = await downloadReport();
  assert.equal(empty.getWorksheet("Overview").getCell("B8").value, 0);
  assert.equal(empty.getWorksheet("Top Perfumes").rowCount, 2);
  assert.equal(downloads.length, 2);
  assert.deepEqual(errors, []);
  console.log("Chromium passed download parsing, validation, API failure and retry, empty export, keyboard, and modal layout at 360/390/768/1024/1440 px.");
} finally {
  await browser?.close();
  for (const server of servers) {server.kill();}
  await unlink(database).catch(error => {
    if (error.code !== "ENOENT") {throw error;}
  });
  await rmdir(temporary);
}
