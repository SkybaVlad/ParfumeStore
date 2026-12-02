import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, URL } from "node:url";
import ejs from "ejs";
import vite from "../vite.config.js";
import { renderReports } from "../src/js/pages/admin/reports.js";

const source = fileURLToPath(new URL("../src/", import.meta.url));
const dictionary = JSON.parse(readFileSync(join(source, "i18n/en.json"), "utf8"));
const pages = ["products", "orders", "discounts", "reports"];
const reportEntry = join(source, "pages/admin/reports.html");

test("registers Reports and preserves all active admin links", () => {
  assert(vite.build.rollupOptions.input.includes(reportEntry));
  for (const page of pages) {
    const filename = join(source, "pages/admin", page + ".html");
    const html = ejs.render(readFileSync(filename, "utf8"), {
      t: (key) => dictionary[key],
    }, { filename, views: [join(source, "templates/partials")] });
    assert.equal([...html.matchAll(/aria-current="page"/g)].length, 1);
    for (const linked of pages) {
      const link = `href="%BASE_URL%src/pages/admin/${linked}.html"`;
      assert(html.includes(link + (page === linked ? ' aria-current="page"' : ">")));
    }
    if (page === "reports") {
      assert.match(html, /Reporting data unavailable/);
      assert.match(html, /<select[^>]*aria-describedby="admin-reports-controls-help" disabled>/);
      assert.match(html, /<button[^>]*disabled>Export report/);
      assert.deepEqual([...html.matchAll(/<dd data-report-discount="([^"]+)">—/g)].map((match) => match[1]),
        ["vip_customer", "large_order"]);
      assert.match(html, /<dt>VIP<\/dt>/);
      assert.match(html, /<dt>Large Order<\/dt>/);
      assert.doesNotMatch(html, /Black Friday|Dior Weekend|248 650/);
    }
  }
});

class Element {
  children = [];
  dataset = {};
  style = {};
  hidden = false;
  textContent = "";
  setAttribute(name, value) { this[name] = value; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  set innerHTML(value) { assert.fail("Attempted HTML rendering: " + value); }
}

function reportDom() {
  const groups = {
    metric: ["revenue", "orders", "averageOrder", "itemsSold"],
    status: ["delivered", "processing", "shipped", "cancelled"],
    discount: ["vip_customer", "large_order"],
  };
  const elements = new Map();
  const root = {
    dataset: { unavailable: "Unavailable", empty: "Empty", missing: "—", comparison: "{change}% vs previous period" },
    ownerDocument: { createElement: () => new Element() },
    querySelector: (selector) => elements.get(selector),
    querySelectorAll: (selector) => [...elements].filter(([key]) => key.startsWith(selector.replace("]", "="))).map(([, value]) => value),
  };
  function add(kind, key) {
    const element = new Element();
    elements.set(`[data-report-${kind}${key ? '="' + key + '"' : ""}]`, element);
    return element;
  }
  add("availability");
  for (const [kind, names] of Object.entries(groups)) {
    for (const name of names) {
      const element = add(kind, name);
      element.dataset["report" + kind[0].toUpperCase() + kind.slice(1)] = name;
      if (kind === "metric") {
        add("comparison", name);
      }
      if (kind === "status") {
        element.nextElementSibling = new Element();
        element.nextElementSibling.firstElementChild = new Element();
      }
    }
  }
  for (const key of ["revenueSeries", "topPerfumes"]) {
    add("list", key);
    add("message", key);
  }
  return root;
}

test("renders aggregates, proportional bars and literal labels from a synthetic report", () => {
  const root = reportDom();
  const label = "<img src=x onerror=alert(1)>";
  renderReports(root, {
    metrics: { revenue: "12.34", orders: 2, averageOrder: "6.17", itemsSold: 3 },
    comparison: { orders: 10 },
    statuses: { delivered: 1, processing: 1, shipped: 0, cancelled: 0 },
    discountUsage: { vip_customer: 1, large_order: 0, unrelated: 100 },
    revenueSeries: [{ label, amount: "2.00" }, { label: "Second", amount: "10.34" }],
    topPerfumes: [{ name: label, units: 3 }],
  });
  const element = root.querySelector;
  assert.equal(element('[data-report-metric="orders"]').textContent, "2");
  assert.match(element('[data-report-metric="revenue"]').textContent, /12[.,]34/);
  assert.equal(element('[data-report-comparison="orders"]').textContent, "+10% vs previous period");
  assert.equal(element('[data-report-status="delivered"]').nextElementSibling.firstElementChild.style.width, "50%");
  assert.equal(element('[data-report-discount="large_order"]').textContent, "0");
  const chart = element('[data-report-list="revenueSeries"]');
  assert.equal(chart.hidden, false);
  assert.equal(chart.children[0].children[0].textContent, label);
  assert.equal(chart.children[1].children[2].style.height, "100%");
  assert.equal(element('[data-report-list="topPerfumes"]').children[0].children[0].textContent, label);
});

test("distinguishes unavailable, invalid, zero and empty values", () => {
  const root = reportDom();
  const element = root.querySelector;
  renderReports(root, { metrics: { orders: -1, revenue: "n/a" }, topPerfumes: [{ name: "", units: 1 }] });
  assert.equal(element("[data-report-availability]").hidden, false);
  assert.equal(element('[data-report-metric="orders"]').textContent, "—");
  assert.equal(element('[data-report-message="topPerfumes"]').textContent, "Unavailable");
  renderReports(root, { metrics: { orders: 0 }, topPerfumes: [], revenueSeries: [{ label: "Day", amount: "0.00" }] });
  assert.equal(element("[data-report-availability]").hidden, true);
  assert.equal(element('[data-report-metric="orders"]').textContent, "0");
  assert.equal(element('[data-report-message="topPerfumes"]').textContent, "Empty");
  assert.equal(element('[data-report-list="revenueSeries"]').children[0].children[2].style.height, "0%");
  renderReports(root);
  assert.equal(element("[data-report-availability]").hidden, false);
  assert.equal(element('[data-report-list="revenueSeries"]').children.length, 0);
  assert.equal(element('[data-report-list="revenueSeries"]').hidden, true);
});
