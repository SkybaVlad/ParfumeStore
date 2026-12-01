import { CheckoutQuoteDisplayAdapter } from "../services/checkout-quote-display-adapter.js";

export const exampleQuote = {
  quoted_at: "2026-12-01T10:00:00Z",
  quote_revision: "qr_7vA",
  status: "ready",
  currency: "UAH",
  payment_method: "pay_on_delivery",
  items: [{
    product_id: "9007199254740993",
    variant_id: "9007199254740995",
    product: {
      slug: "golden-reverie",
      name: "Golden Reverie",
      brand: "AROMA",
      concentration: "Eau de Parfum",
      image: { url: import.meta.env.BASE_URL + "aroma/home/golden-reverie.jpg", alt: "Golden Reverie bottle" },
    },
    volume_ml: 50,
    quantity: 2,
    unit_price: "10000.00",
    line_subtotal: "20000.00",
    currency: "UAH",
    availability: { status: "available", available_quantity: 5 },
  }],
  merchandise_subtotal: "20000.00",
  discounts: [
    { strategy: "vip_customer", rate: "10.00", base: "20000.00", amount: "2000.00" },
    { strategy: "large_order", rate: "5.00", base: "18000.00", amount: "900.00" },
  ],
  final_total: "17100.00",
  blockers: [],
};

const availabilityLabels = {
  available: "In stock",
  inactive: "This size is no longer available.",
  out_of_stock: "Out of stock",
};
const discountLabels = { vip_customer: "VIP discount", large_order: "Large-order discount" };

function renderItem(template, item) {
  const row = template.content.firstElementChild.cloneNode(true);
  row.dataset.variantId = item.variant_id;
  row.querySelector("[data-name]").textContent = item.product.name;
  row.querySelector("[data-variant]").textContent = `${item.volume_ml} ml · Qty ${item.quantity}`;
  row.querySelector("[data-unit-price]").textContent = item.display.unit_price === null
    ? "Unit price unavailable" : `${item.display.unit_price} each`;
  row.querySelector("[data-line-subtotal]").textContent = item.display.line_subtotal === null
    ? "Line subtotal unavailable" : `Line subtotal: ${item.display.line_subtotal}`;
  const { status, available_quantity } = item.availability;
  row.querySelector("[data-availability]").textContent = status === "insufficient_stock"
    ? `Only ${available_quantity} in stock for this size.` : availabilityLabels[status];

  const image = row.querySelector("img");
  const placeholder = row.querySelector(".checkout-page__image-placeholder");
  if (item.product.image) {
    image.addEventListener("error", () => {
      image.hidden = true;
      placeholder.hidden = false;
    }, { once: true });
    image.alt = item.product.image.alt || item.product.name;
    image.src = item.product.image.url;
    image.hidden = false;
    placeholder.hidden = true;
  }
  return row;
}

function appendAmount(totals, label, amount, className = "") {
  const doc = totals.ownerDocument;
  const row = doc.createElement("div");
  const term = doc.createElement("dt");
  const value = doc.createElement("dd");
  row.className = className;
  term.textContent = label;
  value.textContent = amount;
  row.append(term, value);
  totals.append(row);
}

export function renderCheckoutQuote(summary, quote = exampleQuote) {
  const items = summary.querySelector("[data-checkout-quote-items]");
  const totals = summary.querySelector("[data-checkout-quote-totals]");
  const status = summary.querySelector("[data-checkout-quote-status]");
  items.replaceChildren();
  totals.replaceChildren();
  items.hidden = true;
  totals.hidden = true;

  let snapshot;
  try {
    snapshot = CheckoutQuoteDisplayAdapter.fromApi(quote);
  } catch {
    status.hidden = false;
    status.textContent = "Example quote unavailable.";
    return null;
  }

  status.textContent = snapshot.blockers.map(({ message }) => message).join(" ");
  status.hidden = snapshot.blockers.length === 0;
  const template = summary.querySelector("[data-checkout-quote-item]");
  items.append(...snapshot.items.map((item) => renderItem(template, item)));
  items.hidden = snapshot.items.length === 0;

  appendAmount(totals, "Merchandise subtotal", snapshot.display.merchandise_subtotal ?? "Unavailable");
  for (const discount of snapshot.discounts) {
    appendAmount(totals, `${discountLabels[discount.strategy]} (${discount.display.rate})`, discount.display.amount);
  }
  if (snapshot.display.final_total !== null) {
    appendAmount(totals, "Final total", snapshot.display.final_total, "checkout-page__total");
  }
  totals.hidden = false;
  return snapshot;
}
