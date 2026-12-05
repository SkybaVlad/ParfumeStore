import ExcelJS from "exceljs";
import { kyivDay, reportFromOrders } from "./mock-admin-data.js";

const currencyFormat = '#,##0.00 "UAH"';
const integerFormat = "#,##0";
const dateFormat = "yyyy-mm-dd";
const workbookDate = (day) => new Date(day + "T00:00:00Z");

function createSheet(workbook, name, title, widths) {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = widths.map(width => ({ width }));
  sheet.mergeCells("A1:B1");
  const heading = sheet.getCell("A1");
  heading.value = title;
  heading.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FF302C24" } };
  sheet.getRow(1).height = 26;
  return sheet;
}

function addTable(sheet, headers, rows, formats) {
  const header = sheet.addRow(headers);
  header.height = 20;
  header.eachCell(cell => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF302C24" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECE6D9" } };
    cell.border = { bottom: { style: "thin", color: { argb: "FFC7BBA6" } } };
    cell.alignment = { vertical: "middle" };
  });
  rows.forEach((values, index) => {
    const row = sheet.addRow(values);
    row.eachCell((cell, column) => {
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF302C24" } };
      cell.alignment = { vertical: "middle", horizontal: column === 1 ? "left" : "right" };
      const format = Array.isArray(formats) ? formats[index] : formats;
      if (column === 2 && format) {cell.numFmt = format;}
    });
  });
  sheet.views = [{ state: "frozen", ySplit: header.number }];
  sheet.autoFilter = { from: { row: header.number, column: 1 }, to: { row: header.number + rows.length, column: 2 } };
}

export async function generateReportWorkbook(orders, period, label, now = Date.now()) {
  const report = reportFromOrders(orders, period.from, period.to);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AROMA";
  workbook.created = new Date(now);
  const overview = createSheet(workbook, "Overview", "AROMA Sales Report", [29, 25]);
  overview.addRow(["Reporting Period", label]);
  if (period.from) {
    overview.addRow(["Start Date", workbookDate(period.from)]).getCell(2).numFmt = dateFormat;
    overview.addRow(["End Date", workbookDate(period.to)]).getCell(2).numFmt = dateFormat;
  }
  overview.addRow(["Generated (Europe/Kyiv)", workbookDate(kyivDay(now))]).getCell(2).numFmt = dateFormat;
  overview.addRow(["Currency", "UAH"]);
  const { revenue, orders: orderCount, averageOrder, itemsSold } = report.metrics;
  addTable(overview, ["Metric", "Value"], [
    ["Revenue", Number(revenue)],
    ["Orders Count", orderCount],
    ["Average Order Value", Number(averageOrder)],
    ["Items Sold", itemsSold],
  ], [currencyFormat, integerFormat, currencyFormat, integerFormat]);

  const revenueRows = report.revenueSeries.map(({ label, amount }) => [label, Number(amount)]);
  addTable(createSheet(workbook, "Revenue", "Revenue", [23, 24]),
    ["Date / Period", "Revenue (UAH)"], revenueRows, currencyFormat);

  const statusRows = ["processing", "shipped", "delivered", "cancelled"].map(status =>
    [status[0].toUpperCase() + status.slice(1), report.statuses[status]]);
  addTable(createSheet(workbook, "Order Statuses", "Order Statuses", [25, 20]),
    ["Status", "Orders Count"], statusRows, integerFormat);

  const perfumeRows = report.topPerfumes.map(({ name, units }) => [name, units]);
  addTable(createSheet(workbook, "Top Perfumes", "Top Perfumes", [54, 18]),
    ["Product", "Units Sold"], perfumeRows, integerFormat);

  addTable(createSheet(workbook, "Discount Usage", "Discount Usage", [25, 28]),
    ["Discount Policy", "Orders Using Discount"], [
      ["VIP Customer", report.discountUsage.vip_customer],
      ["Large Order", report.discountUsage.large_order],
    ], integerFormat);
  return workbook.xlsx.writeBuffer();
}
