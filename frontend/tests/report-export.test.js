import assert from "node:assert/strict";
import test from "node:test";
import { Buffer } from "node:buffer";
import ExcelJS from "exceljs";
import { kyivDay, reportFromOrders } from "../src/js/services/admin/mock-admin-data.js";
import { exportFilename, reportPagePeriod, resolveExportPeriod } from "../src/js/services/admin/report-period.js";
import { generateReportWorkbook } from "../src/js/services/admin/report-workbook.js";

const now = Date.parse("2032-01-01T22:15:00Z");
const leap = Date.parse("2032-03-01T22:15:00Z");
const sheets = ["Overview", "Revenue", "Order Statuses", "Top Perfumes", "Discount Usage"];

for (const [id, from, to, clock = now] of [
  ["currentMonth", "2032-01-01", "2032-01-02"],
  ["lastMonth", "2031-12-01", "2031-12-31"],
  ["lastMonth", "2032-02-01", "2032-02-29", leap],
  ["last3Months", "2031-11-01", "2032-01-02"],
  ["last6Months", "2031-08-01", "2032-01-02"],
  ["thisYear", "2032-01-01", "2032-03-02", leap],
]) {
  test(id + " resolves " + from + " through " + to + " in Kyiv", () => {
    assert.deepEqual(resolveExportPeriod(id, {}, clock), { id, from, to });
  });
}

test("rolling Reports periods open as equivalent custom ranges", () => {
  const today = kyivDay(now);
  assert.deepEqual(reportPagePeriod("30", today), { id: "custom", from: "2031-12-04", to: today });
  assert.deepEqual(reportPagePeriod("90", today), { id: "custom", from: "2031-10-05", to: today });
  assert.deepEqual(reportPagePeriod("all", today), { id: "all" });
});

test("invalid or incomplete custom ranges are rejected", () => {
  for (const [from, to] of [
    ["", "2032-01-03"], ["2032-01-03", ""], ["2032-01-03", "2032-01-02"],
    ["2031-02-29", "2031-03-01"], ["2032-02-29", "2032-02-30"], ["2032-2-1", "2032-02-03"],
  ]) {
    assert.throws(() => resolveExportPeriod("custom", { from, to }, now), RangeError);
  }
});

const snapshot = "L’Été — Київ";
const discounts = { vip_customer: "2.00", large_order: "1.00" };
const items = (quantity, name = snapshot) => [{ productId: "same-id", quantity, productNameAtPurchase: name }];
const orders = [
  { placed_at: "2032-03-27T21:59:59Z", status: "delivered", total: "999.00", discounts, items: items(100) },
  { placed_at: "2032-03-27T22:00:00Z", status: "delivered", total: "10.01", discounts, items: items(2) },
  { placedAt: "2032-04-01T20:59:59Z", status: "delivered", total: "20.00",
    discounts: { ...discounts, large_order: "0.00" }, items: items(3, "Later snapshot") },
  { placed_at: "2032-03-29T12:00:00Z", status: "cancelled", total: "999.00", discounts, items: items(100) },
  { placed_at: "2032-04-01T21:00:00Z", status: "delivered", total: "999.00", discounts, items: items(100) },
];
const range = resolveExportPeriod("custom", { from: "2032-03-28", to: "2032-04-01" }, now);

async function parseWorkbook(period) {
  const serialized = await generateReportWorkbook(orders, period, "Test Period", now);
  assert(serialized.byteLength > 0);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(serialized));
  return workbook;
}

function table(workbook, name, firstRow = 3) {
  const rows = [];
  workbook.getWorksheet(name).eachRow((row, number) => {
    if (number >= firstRow) {rows.push([row.getCell(1).value, row.getCell(2).value]);}
  });
  return rows;
}

test("serialized custom export includes both Kyiv dates across DST, numeric metrics and all five sheets", async () => {
  const original = JSON.stringify(orders);
  const workbook = await parseWorkbook(range);
  assert.equal(JSON.stringify(orders), original);
  assert.deepEqual(workbook.worksheets.map(({ name }) => name), sheets);
  const overview = workbook.getWorksheet("Overview");
  assert.equal(overview.getCell("B3").value.toISOString(), "2032-03-28T00:00:00.000Z");
  assert.equal(overview.getCell("B4").value.toISOString(), "2032-04-01T00:00:00.000Z");
  assert.equal(overview.getCell("B5").value.toISOString(), "2032-01-02T00:00:00.000Z");
  assert.match(overview.getCell("B8").numFmt, /UAH/);
  assert.deepEqual(table(workbook, "Overview", 8), [
    ["Revenue", 30.01], ["Orders Count", 3], ["Average Order Value", 15.01], ["Items Sold", 5],
  ]);
  assert.deepEqual(table(workbook, "Revenue"), [["2032-03", 10.01], ["2032-04", 20]]);
  assert.deepEqual(table(workbook, "Revenue"),
    reportFromOrders(orders, range.from, range.to).revenueSeries.map(({ label, amount }) => [label, Number(amount)]));
  assert.deepEqual(table(workbook, "Order Statuses"),
    [["Processing", 0], ["Shipped", 0], ["Delivered", 2], ["Cancelled", 1]]);
  assert.deepEqual(table(workbook, "Top Perfumes"), [[snapshot, 5]]);
  assert.deepEqual(table(workbook, "Discount Usage"), [["VIP Customer", 2], ["Large Order", 1]]);
});

test("All Time removes both boundaries", async () => {
  const period = resolveExportPeriod("all", {}, now);
  assert.deepEqual(period, { id: "all" });
  const workbook = await parseWorkbook(period);
  assert.deepEqual(table(workbook, "Overview", 6).slice(0, 2), [["Revenue", 2028.01], ["Orders Count", 5]]);
});

test("empty period produces headers, zero metrics and no fictitious sales rows", async () => {
  const workbook = await parseWorkbook(resolveExportPeriod("lastMonth", {}, now));
  assert.deepEqual(workbook.worksheets.map(({ name }) => name), sheets);
  for (const sheet of workbook.worksheets) {
    assert.equal(typeof sheet.getCell(sheet.name === "Overview" ? "A7" : "A2").value, "string");
  }
  assert.deepEqual(table(workbook, "Overview", 8).map(([, value]) => value), [0, 0, 0, 0]);
  assert.deepEqual(table(workbook, "Order Statuses").map(([, value]) => value), [0, 0, 0, 0]);
  assert.deepEqual(table(workbook, "Discount Usage").map(([, value]) => value), [0, 0]);
  assert.deepEqual(table(workbook, "Revenue"), []);
  assert.deepEqual(table(workbook, "Top Perfumes"), []);
});

test("filenames are Windows-safe and identify the selected dates", () => {
  const filename = id => exportFilename(resolveExportPeriod(id, {}, now));
  assert.equal(filename("currentMonth"), "AROMA_Sales_Report_2032-01.xlsx");
  assert.equal(filename("all"), "AROMA_Sales_Report_All_Time.xlsx");
  assert.equal(filename("last6Months"), "AROMA_Sales_Report_2031-08-01_to_2032-01-02.xlsx");
  assert.equal(exportFilename(range), "AROMA_Sales_Report_2032-03-28_to_2032-04-01.xlsx");
  assert.match(exportFilename(range), /^[\w-]+\.xlsx$/);
});
