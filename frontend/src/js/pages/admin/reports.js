import { kyivDay, reportFromOrders } from "../../services/admin/mock-admin-data.js";
import { MockAdminService } from "../../services/admin/mock-admin-service.js";
import { reportPagePeriod } from "../../services/admin/report-period.js";
import { bindReportExport } from "./report-export.js";

const counts = new Intl.NumberFormat("en-UA");
const money = new Intl.NumberFormat("en-UA", { style: "currency", currency: "UAH", currencyDisplay: "narrowSymbol" });
const percent = new Intl.NumberFormat("en-UA", { signDisplay: "exceptZero", maximumFractionDigits: 1 });
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const isMoney = (value) => typeof value === "string" && /^\d{1,10}\.\d{2}$/.test(value);
const hasText = (value) => typeof value === "string" && value.trim().length > 0;

function showList(root, key, data, isValid, renderRow) {
  const list = root.querySelector(`[data-report-list="${key}"]`);
  const message = root.querySelector(`[data-report-message="${key}"]`);
  const valid = Array.isArray(data) && Array.from(data).every(isValid);
  list.replaceChildren(...(valid ? data.map(renderRow) : []));
  list.hidden = !valid || data.length === 0;
  message.hidden = !list.hidden;
  message.textContent = valid ? root.dataset.empty : root.dataset.unavailable;
  return valid;
}

export function renderReports(root, report) {
  const create = (tag) => root.ownerDocument.createElement(tag);
  let hasData = false;
  const setValue = (element, value, valid, formatter) => {
    const available = valid(value);
    hasData ||= available;
    element.textContent = available ? formatter.format(value) : root.dataset.missing;
  };
  for (const field of root.querySelectorAll("[data-report-metric]")) {
    const key = field.dataset.reportMetric;
    const monetary = key === "revenue" || key === "averageOrder";
    const value = report?.metrics?.[key];
    const valid = monetary ? isMoney : isCount;
    setValue(field, value, valid, monetary ? money : counts);
    const change = report?.comparison?.[key];
    const detail = root.querySelector(`[data-report-comparison="${key}"]`);
    detail.hidden = !valid(value) || !Number.isFinite(change);
    detail.textContent = detail.hidden ? "" : root.dataset.comparison.replace("{change}", percent.format(change));
  }

  const statuses = [...root.querySelectorAll("[data-report-status]")];
  const statusValues = statuses.map(({ dataset }) => report?.statuses?.[dataset.reportStatus]);
  const allStatuses = statusValues.every(isCount);
  const statusTotal = allStatuses ? statusValues.reduce((sum, count) => sum + count, 0) : 0;
  statuses.forEach((field, index) => {
    const value = statusValues[index];
    setValue(field, value, isCount, counts);
    const bar = field.nextElementSibling;
    bar.hidden = !allStatuses;
    bar.firstElementChild.style.width = (statusTotal > 0 ? value / statusTotal * 100 : 0) + "%";
  });

  for (const field of root.querySelectorAll("[data-report-discount]")) {
    setValue(field, report?.discountUsage?.[field.dataset.reportDiscount], isCount, counts);
  }

  const series = report?.revenueSeries;
  const isBucket = (bucket) => hasText(bucket?.label) && isMoney(bucket?.amount);
  const maximum = Array.isArray(series)
    ? series.reduce((max, bucket) => isBucket(bucket) ? Math.max(max, Number(bucket.amount)) : max, 0)
    : 0;
  const hasSeries = showList(root, "revenueSeries", series, isBucket, ({ label, amount }) => {
    const row = create("li");
    const value = create("strong");
    value.textContent = money.format(amount);
    const bar = create("span");
    bar.className = "admin-reports__bar";
    bar.setAttribute("aria-hidden", "true");
    bar.style.height = (maximum > 0 ? Number(amount) / maximum * 100 : 0) + "%";
    const caption = create("span");
    caption.textContent = label;
    row.append(caption, value, bar);
    return row;
  });

  const hasRanking = showList(root, "topPerfumes", report?.topPerfumes,
    (entry) => hasText(entry?.name) && isCount(entry?.units),
    ({ name, units }) => {
      const row = create("li");
      const label = create("span");
      label.textContent = name;
      const value = create("span");
      value.textContent = counts.format(units);
      row.append(label, " ", value);
      return row;
    });
  root.querySelector("[data-report-availability]").hidden = hasData || hasSeries || hasRanking;
}

const root = globalThis.document?.querySelector("[data-admin-reports]");
if (root) {
  const service = new MockAdminService();
  const today = kyivDay(Date.now());
  bindReportExport(root, service, today);
  void loadReports(root, service, today);
}

async function loadReports(root, service, today) {
  const notice = root.querySelector("[data-report-availability]");
  const period = root.querySelector("#admin-reports-period");
  notice.textContent = "Loading reports...";
  try {
    const orders = await service.listOrders();
    const draw = () => {
      const { from } = reportPagePeriod(period.value, today);
      const report = reportFromOrders(orders, from, today);
      renderReports(root, report);
      notice.hidden = report.metrics.orders !== 0;
      notice.textContent = "No orders match this period.";
    };
    period.disabled = false;
    period.addEventListener("change", draw);
    draw();
  } catch {
    notice.textContent = "Could not load order data for reports.";
  }
}
