import { daysAgo, kyivDay } from "./mock-admin-data.js";

function monthStart(day, monthsAgo) {
  const date = new Date(day.slice(0, 7) + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() - monthsAgo);
  return date.toISOString().slice(0, 10);
}

function validDay(day) {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith("0000")) {
    return false;
  }
  const date = new Date(day + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

export function reportPagePeriod(value, today) {
  if (value === "30" || value === "90") {
    return { id: "custom", from: daysAgo(today, Number(value) - 1), to: today };
  }
  return { id: "all" };
}

export function resolveExportPeriod(id, { from, to } = {}, now = Date.now()) {
  const today = kyivDay(now);
  switch (id) {
    case "currentMonth": return { id, from: monthStart(today, 0), to: today };
    case "lastMonth": return { id, from: monthStart(today, 1), to: daysAgo(monthStart(today, 0), 1) };
    case "last3Months": return { id, from: monthStart(today, 2), to: today };
    case "last6Months": return { id, from: monthStart(today, 5), to: today };
    case "thisYear": return { id, from: today.slice(0, 4) + "-01-01", to: today };
    case "all": return { id };
    case "custom":
      if (!validDay(from) || !validDay(to) || from > to) {
        throw new RangeError("Invalid custom reporting period");
      }
      return { id, from, to };
    default: throw new RangeError("Unknown reporting period");
  }
}

export function exportFilename({ id, from, to }) {
  let suffix = "All_Time";
  if (id === "currentMonth" || id === "lastMonth") {
    suffix = from.slice(0, 7);
  } else if (id !== "all") {
    suffix = from + "_to_" + to;
  }
  return "AROMA_Sales_Report_" + suffix + ".xlsx";
}
