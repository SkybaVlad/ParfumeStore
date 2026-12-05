import { qs } from "../../core/utils.js";
import { initFilters } from "./filters.js";

import { kyivDay, nextStatuses, orderPlacedAt, orderStatuses } from "../../services/admin/mock-admin-data.js";
import { MockAdminService } from "../../services/admin/mock-admin-service.js";
const pageSize = 6;
const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Europe/Kyiv" });
const longDay = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Europe/Kyiv" });
const currency = new Intl.NumberFormat("uk-UA", {
  style: "currency", currency: "UAH", currencyDisplay: "narrowSymbol", minimumFractionDigits: 0,
});
const interpolate = (message, values) => message.replace(/\{(\w+)\}/g, (_, key) => values[key]);
const hasText = (value) => typeof value === "string" && value.trim().length > 0;
const timestamp = (value) => hasText(value) ? Date.parse(value) : NaN;

// Read adapters supply normalized view models. Display references and saved amounts
// come from the source, including saved line totals when available.
export function orderPage(orders, { query = "", status = "", month = "", page = 1 } = {}) {
  const term = query.trim().toLowerCase().replace(/^#/, "");
  const matches = orders.filter((order) => (!status || order.status === status) &&
    (!month || kyivDay(orderPlacedAt(order)).startsWith(month)) &&
    (!term || [order.reference, order.customer].some((field) => hasText(field) && field.toLowerCase().includes(term))));
  matches.sort((a, b) => {
    const left = timestamp(orderPlacedAt(a));
    const right = timestamp(orderPlacedAt(b));
    return ((Number.isFinite(right) ? right : -Infinity) - (Number.isFinite(left) ? left : -Infinity)) ||
      String(a.id).localeCompare(String(b.id));
  });
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const current = Math.min(pages, Math.max(1, Number.isInteger(page) ? page : 1));
  const offset = (current - 1) * pageSize;
  const items = matches.slice(offset, offset + pageSize);
  return { items, current, pages, total: matches.length, first: items.length ? offset + 1 : 0, last: offset + items.length };
}

function text(value, messages) {
  return hasText(value) ? value : messages.missing;
}

function money(value, messages) {
  return (typeof value === "number" && Number.isFinite(value) && value >= 0) ||
    (typeof value === "string" && /^\d+(\.\d{1,2})?$/.test(value) && Number.isFinite(Number(value)))
    ? currency.format(Number(value)) : messages.missing;
}

function date(value, format, messages) {
  const time = timestamp(value);
  return Number.isFinite(time) ? format.format(time) : messages.missing;
}

function statusText(value, labels, messages) {
  return orderStatuses.includes(value) ? labels[value] : messages.missing;
}

export function renderOrder(template, order, messages, labels, openDetails) {
  const item = template.content.cloneNode(true);
  const reference = text(order.reference, messages);
  qs("[data-order-reference]", item).textContent = reference;
  qs("[data-order-customer]", item).textContent = text(order.customer, messages);
  qs("[data-order-total]", item).textContent = money(order.total, messages);
  const placed = qs("[data-order-date]", item);
  const time = timestamp(orderPlacedAt(order));
  placed.textContent = date(orderPlacedAt(order), day, messages);
  if (Number.isFinite(time)) {
    placed.dateTime = new Date(time).toISOString();
  }
  const status = qs("[data-order-status]", item);
  status.textContent = statusText(order.status, labels, messages);
  if (orderStatuses.includes(order.status)) {
    status.dataset.state = order.status;
  }
  const button = qs("button", item);
  button.setAttribute("aria-label", interpolate(messages.viewOrder, { reference }));
  button.addEventListener("click", () => openDetails(order, button));
  return item;
}

export function renderOrderDetails(dialog, order, messages, labels) {
  const title = qs("#order-details-title", dialog);
  title.textContent = interpolate(messages.reference, { reference: text(order.reference, messages) });
  qs("[data-details-placed]", dialog).textContent = interpolate(messages.placed, {
    date: date(orderPlacedAt(order), longDay, messages), status: statusText(order.status, labels, messages),
  });
  const deliveryFields = {
    customer: order.customer,
    phone: order.phone,
    deliveryCarrier: order.deliveryCarrier,
    deliveryCity: order.deliveryCity,
    address: [order.deliveryStreet, order.deliveryBuilding].filter(hasText).join(", ") || order.address,
    deliveryBranch: hasText(order.deliveryBranchNumber)
      ? interpolate(messages.branchNumber, { number: order.deliveryBranchNumber }) : null,
  };
  for (const [key, value] of Object.entries(deliveryFields)) {
    qs(`[data-details-field="${key}"]`, dialog).textContent = text(value, messages);
  }
  const items = order.items ?? [];
  const list = qs("[data-details-items]", dialog);
  list.hidden = items.length === 0;
  qs("[data-details-items-missing]", dialog).hidden = items.length > 0;
  const document = dialog.ownerDocument;
  list.replaceChildren(...items.map((item) => {
    const row = document.createElement("li");
    const label = document.createElement("span");
    const amount = document.createElement("span");
    label.textContent = interpolate(messages.itemSnapshot, {
      name: text(item.productNameAtPurchase, messages),
      volume: Number.isInteger(item.volumeMlAtPurchase) ? item.volumeMlAtPurchase + " ml" : messages.missing,
    });
    if (item.quantity !== 1) {
      label.textContent += " · " + interpolate(messages.lineQuantity, { quantity: item.quantity ?? messages.missing });
    }
    const lineTotal = money(item.lineTotalAtPurchase, messages);
    amount.textContent = lineTotal;
    // A historical unit price remains useful when the source omits a saved line total.
    const unitPrice = money(item.unitPriceAtPurchase, messages);
    if (unitPrice !== messages.missing && (item.quantity > 1 || lineTotal === messages.missing)) {
      const perItem = interpolate(messages.perItem, { price: unitPrice });
      amount.textContent = lineTotal === messages.missing ? perItem : lineTotal + " · " + perItem;
    }
    row.append(label, amount);
    return row;
  }));
  qs('[data-details-field="quantity"]', dialog).textContent = !Number.isInteger(order.quantity)
    ? messages.missing : interpolate(messages.quantity, { quantity: order.quantity });
  for (const key of ["discount", "total"]) {
    qs(`[data-details-field="${key}"]`, dialog).textContent = money(order[key], messages);
  }
  return title;
}

export async function initOrders(root, service = new MockAdminService()) {
  const messages = JSON.parse(root.dataset.messages);
  const labels = JSON.parse(root.dataset.labels);
  const status = qs("[data-orders-message]", root);
  status.textContent = messages.loading;
  let orders;
  try {
    orders = await service.listOrders();
    if (!Array.isArray(orders)) {
      throw new TypeError("Expected an order list");
    }
  } catch {
    status.textContent = messages.error;
    return;
  }

  const search = qs("#admin-orders-search", root);
  const filter = qs("[data-orders-filter]", root);
  const rows = qs("[data-orders-rows]", root);
  const cards = qs("[data-orders-cards]", root);
  const rowTemplate = qs("[data-orders-row]", root);
  const cardTemplate = qs("[data-orders-card]", root);
  const dialog = qs("dialog", root);
  const nav = qs("[data-orders-pagination]", root);
  const numbers = qs("[data-orders-pages]", root);
  const previous = qs(".admin-orders__previous", root);
  const next = qs(".admin-orders__next", root);
  const heading = qs("h1", root);
  const month = qs("[data-orders-month]", root);
  for (const value of [...new Set(orders.map(order => kyivDay(orderPlacedAt(order)).slice(0, 7)))].sort().reverse()) {
    const option = root.ownerDocument.createElement("option");
    option.value = option.textContent = value;
    month.append(option);
  }
  const form = qs("[data-order-update]", dialog);
  const statusSelect = form.elements.namedItem("status");
  const submit = qs("button", form);
  const notice = qs("[data-update-message]", dialog);
  let selected;
  let trigger;
  let saving = false;
  dialog.addEventListener("cancel", event => { if (saving) {event.preventDefault();} });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (saving || !nextStatuses(selected.status).includes(statusSelect.value)) {return;}
    saving = submit.disabled = true;
    notice.textContent = "Saving status...";
    try {
      selected = await service.updateStatus(selected.id, statusSelect.value);
      orders = orders.map(order => order.id === selected.id ? selected : order);
      render();
      notice.textContent = "Status saved.";
      showDetails(selected);
    } catch {
      notice.textContent = "Could not update status. Refresh and try again.";
    } finally {
      saving = submit.disabled = false;
    }
  });
  function showDetails(order) {
    const title = renderOrderDetails(dialog, order, messages, labels);
    statusSelect.replaceChildren(...nextStatuses(order.status).map(value => {
      const option = root.ownerDocument.createElement("option");
      option.value = value;
      option.textContent = labels[value];
      return option;
    }));
    form.hidden = !statusSelect.options.length;
    return title;
  }
  dialog.addEventListener("close", () => {
    if (dialog.open) {
      return;
    }
    (trigger?.getClientRects().length ? trigger : heading).focus();
    trigger = undefined;
  });
  function openDetails(order, button) {
    trigger = button;
    selected = order;
    notice.textContent = "";
    const title = showDetails(order);
    dialog.showModal();
    dialog.scrollTop = 0;
    title.focus();
  }

  let page = 1;
  function render(focusPage = false) {
    const [selectedStatus, selectedMonth] = filterValues();
    const view = orderPage(orders, { query: search.value, status: selectedStatus, month: selectedMonth, page });
    page = view.current;
    rows.replaceChildren(...view.items.map((order) => renderOrder(rowTemplate, order, messages, labels, openDetails)));
    cards.replaceChildren(...view.items.map((order) => renderOrder(cardTemplate, order, messages, labels, openDetails)));
    status.textContent = view.total ? interpolate(messages.range, view) : orders.length ? messages.noMatches : messages.empty;
    nav.hidden = view.pages < 2;
    previous.disabled = page === 1;
    next.disabled = page === view.pages;
    const buttons = Array.from({ length: nav.hidden ? 0 : view.pages }, (_, index) => {
      const number = index + 1;
      const button = root.ownerDocument.createElement("button");
      button.type = "button";
      button.className = "button button--secondary";
      button.textContent = String(number);
      if (number === page) {
        button.setAttribute("aria-current", "page");
      }
      button.addEventListener("click", () => move(number, true));
      return button;
    });
    numbers.replaceChildren(...buttons);
    if (focusPage) {
      (buttons[page - 1]?.getClientRects().length ? buttons[page - 1] :
        (page === view.pages ? previous : next)).focus();
    }
  }
  function move(number, focusPage) {
    page = number;
    render(focusPage);
  }
  function reset() {
    move(1, false);
  }
  search.disabled = filter.disabled = month.disabled = orders.length === 0;
  const filterValues = initFilters(root, [filter, month], reset);
  qs("[data-orders-summary]", root).hidden = false;
  qs("[data-orders-count]", root).textContent = orders.length === 1 ? messages.single :
    interpolate(messages.count, { total: orders.length });
  search.addEventListener("input", reset);
  previous.addEventListener("click", () => move(page - 1, page === 2));
  next.addEventListener("click", () => move(page + 1, next.ownerDocument.activeElement === next));
  render();
}

const root = globalThis.document?.querySelector("[data-admin-orders]");
if (root) {
  void initOrders(root);
}
