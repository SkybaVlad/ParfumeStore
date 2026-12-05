import { URL } from "node:url";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { calculateDiscounts, kyivDay, nextStatuses, reportFromOrders, validPolicy } from "../src/js/services/admin/mock-admin-data.js";

const fixture = JSON.parse(readFileSync(new URL("../api/db.json", import.meta.url), "utf8"));
const policies = fixture.aroma_discount_policies;

test("requires positive rates with two decimal places and the approved threshold shape", () => {
  assert(policies.every(validPolicy));
  for (const rate of ["0", "100.01", "5.001", "-1"]) {
    assert(!validPolicy({ ...policies[0], rate }));
  }
  assert(!validPolicy({ ...policies[1], threshold: "0" }));
  assert(!validPolicy({ ...policies[0], threshold: "1" }));
});

test("rounds deductions half-up and evaluates the threshold before applying VIP", () => {
  assert.deepEqual(calculateDiscounts("20000.00", true, policies),
    { vip_customer: "2000.00", large_order: "900.00", total: "17100.00" });
  assert.equal(calculateDiscounts("15000.00", true, policies).large_order, "675.00");
  assert.equal(calculateDiscounts("14999.99", true, policies).large_order, "0.00");
  assert.equal(calculateDiscounts("0.05", true, policies).vip_customer, "0.01");
  assert.equal(calculateDiscounts("20000.00", true, policies.map(policy => ({ ...policy, active: false }))).total, "20000.00");
});

test("allows only approved order status transitions", () => {
  assert.deepEqual(nextStatuses("processing"), ["shipped", "cancelled"]);
  assert.deepEqual(nextStatuses("shipped"), ["delivered"]);
  assert.deepEqual(nextStatuses("delivered"), []);
  assert.deepEqual(nextStatuses("cancelled"), []);
});

test("aggregates historical sales by Kyiv calendar dates and excludes cancelled revenue", () => {
  const paid = { ...fixture.aroma_orders[2], placed_at: "2026-11-09T22:01:00Z" };
  const cancelled = { ...paid, status: "cancelled" };
  assert.equal(kyivDay(paid.placed_at), "2026-11-10");
  const result = reportFromOrders([paid, cancelled], "2026-11-10", "2026-11-10");
  assert.deepEqual(result.metrics, { revenue: paid.total, orders: 2, averageOrder: paid.total, itemsSold: paid.quantity });
  assert.equal(result.statuses.cancelled, 1);
  assert.equal(result.topPerfumes[0].units, paid.quantity);
  assert.equal(result.discountUsage.vip_customer, 1);
  assert.equal(result.discountUsage.large_order, Number(Number(paid.discounts.large_order) > 0));
  assert.deepEqual(reportFromOrders([paid], "2026-11-09", "2026-11-09").metrics,
    { revenue: "0.00", orders: 0, averageOrder: "0.00", itemsSold: 0 });
});
