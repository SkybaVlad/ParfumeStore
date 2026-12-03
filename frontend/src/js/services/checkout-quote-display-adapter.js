const MAX_ID = 9223372036854775807n;
const moneyPattern = /^[0-9]+\.[0-9]{2}$/;
const currency = "UAH";
const formatter = new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" });

function requireQuote(condition, field) {
  if (!condition) {
    throw new TypeError(`Invalid checkout quote: ${field}.`);
  }
}

function isRecord(value) {
  return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

function hasText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isId(value) {
  return typeof value === "string" && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= MAX_ID;
}

function isInteger(value, minimum) {
  return Number.isInteger(value) && value >= minimum && value <= 2_147_483_647;
}

function readMoney(value, field, nullable = false) {
  if (nullable && value === null) {
    return null;
  }
  requireQuote(typeof value === "string" && moneyPattern.test(value), field);
  return BigInt(value.replace(".", ""));
}

function formatMoney(value) {
  if (value === null) {
    return null;
  }
  const [whole, fraction] = value.split(".");
  return formatter.formatToParts(BigInt(whole))
    .map((part) => part.type === "fraction" ? fraction : part.value)
    .join("");
}

function freezeTree(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    requireQuote(Array.isArray(value) || isRecord(value), "non-JSON object");
    Object.freeze(value);
    Object.values(value).forEach(freezeTree);
  }
  return value;
}

function mapLine(line, blocked) {
  requireQuote(isRecord(line), "item");
  const { product_id, variant_id, product, volume_ml, quantity, currency: lineCurrency, availability,
    unit_price, line_subtotal } = line;
  requireQuote(isId(product_id) && isId(variant_id), "item identifiers");
  requireQuote(isInteger(volume_ml, 1) && isInteger(quantity, 1) && lineCurrency === currency, "item fields");
  requireQuote(isRecord(product), "item product");
  const { slug, name, brand, concentration, image } = product;
  requireQuote([slug, name, brand, concentration].every(hasText), "product display fields");
  requireQuote(image === null || (isRecord(image) && hasText(image.url) && typeof image.alt === "string"), "product image");
  requireQuote(isRecord(availability) && isInteger(availability.available_quantity, 0), "availability");
  const { status, available_quantity } = availability;
  const expectedStatus = available_quantity >= quantity ? "available"
    : available_quantity === 0 ? "out_of_stock" : "insufficient_stock";
  requireQuote(status === expectedStatus || (status === "inactive" && available_quantity === 0), "availability status");

  const unitCents = readMoney(unit_price, "unit_price", blocked);
  const lineCents = readMoney(line_subtotal, "line_subtotal", blocked);
  if (unitCents !== null && lineCents !== null) {
    requireQuote(unitCents * BigInt(quantity) === lineCents, "line_subtotal does not reconcile");
  } else {
    requireQuote(lineCents === null, "line_subtotal has no unit price");
  }

  return {
    product_id, variant_id, volume_ml, quantity, currency: lineCurrency, unit_price, line_subtotal,
    product: { slug, name, brand, concentration, image: image === null ? null : { url: image.url, alt: image.alt } },
    availability: { status, available_quantity },
    display: { unit_price: formatMoney(unit_price), line_subtotal: formatMoney(line_subtotal) },
  };
}

function mapBlocker(blocker, linesByVariant) {
  requireQuote(isRecord(blocker) && hasText(blocker.code) && hasText(blocker.message) && isRecord(blocker.details), "blocker");
  const { code, message, details } = blocker;
  if (code === "OUT_OF_STOCK" || code === "VARIANT_INACTIVE") {
    const line = linesByVariant.get(details.variant_id);
    requireQuote(line && details.product_id === line.product_id && details.requested_quantity === line.quantity &&
      details.available_quantity === line.availability.available_quantity, "variant blocker details");
    const status = line.availability.status;
    requireQuote(code === "VARIANT_INACTIVE" ? status === "inactive"
      : ["out_of_stock", "insufficient_stock"].includes(status), "variant blocker status");
  }
  return { code, message, details: structuredClone(details) };
}

function mapDiscounts(discounts, subtotal, finalTotal) {
  let remaining = subtotal;
  let previousStrategy = -1;
  const strategies = ["vip_customer", "large_order"];
  const rows = discounts.map((discount) => {
    requireQuote(isRecord(discount), "discount");
    const { strategy, rate, base, amount } = discount;
    const index = strategies.indexOf(strategy);
    requireQuote(index > previousStrategy, "discount strategy or order");
    previousStrategy = index;
    const rateCents = readMoney(rate, "discount rate");
    const deduction = readMoney(amount, "discount amount");
    requireQuote(rateCents > 0n && rateCents <= 10000n, "discount rate range");
    requireQuote(readMoney(base, "discount base") === remaining && deduction <= remaining, "discount breakdown");
    remaining -= deduction;
    return { strategy, rate, base, amount, display: { rate: `${rate}%`, base: formatMoney(base), amount: formatMoney(amount) } };
  });
  requireQuote(remaining === finalTotal, "final_total does not reconcile");
  return rows;
}

export class CheckoutQuoteDisplayAdapter {
  // Accept a decoded GET /api/checkout/quote payload. Throw on invalid data so callers can show an error state.
  static fromApi(quote) {
    requireQuote(isRecord(quote), "response");
    const { quoted_at, quote_revision, status, currency: quoteCurrency, payment_method,
      items, merchandise_subtotal, discounts, final_total, blockers } = quote;
    requireQuote(typeof quoted_at === "string" && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(quoted_at) &&
      Number.isFinite(Date.parse(quoted_at)), "quoted_at");
    requireQuote(hasText(quote_revision), "quote_revision");
    requireQuote(["ready", "empty", "blocked"].includes(status), "status");
    requireQuote(quoteCurrency === currency && payment_method === "pay_on_delivery", "currency or payment_method");
    requireQuote(Array.isArray(items) && Array.isArray(discounts) && Array.isArray(blockers), "quote collections");

    const orderable = status === "ready";
    const lines = Array.from(items, (line) => mapLine(line, status === "blocked"));
    const linesByVariant = new Map(lines.map((line) => [line.variant_id, line]));
    requireQuote(linesByVariant.size === lines.length, "duplicate variant");
    const issues = Array.from(blockers, (blocker) => mapBlocker(blocker, linesByVariant));
    const subtotal = readMoney(merchandise_subtotal, "merchandise_subtotal", status === "blocked");
    const total = readMoney(final_total, "final_total", !orderable);

    // Reconcile the supplied amounts for validation. The snapshot retains the original server values.
    const lineAmounts = lines.map((line) => readMoney(line.line_subtotal, "line_subtotal", true));
    const expectedSubtotal = lineAmounts.includes(null) ? null : lineAmounts.reduce((sum, amount) => sum + amount, 0n);
    requireQuote(subtotal === expectedSubtotal, "merchandise_subtotal does not reconcile");
    if (orderable) {
      requireQuote(lines.length > 0 && issues.length === 0 && lines.every((line) =>
        line.availability.status === "available"), "ready state");
    } else {
      requireQuote(total === null && discounts.length === 0 && issues.length > 0, "non-orderable state");
      requireQuote(status === "empty"
        ? lines.length === 0 && issues.some(({ code }) => code === "EMPTY_CART")
        : lines.length > 0 && issues.every(({ code }) => code !== "EMPTY_CART"), "empty or blocked state");
    }

    return freezeTree({
      quoted_at, quote_revision, status, currency: quoteCurrency, payment_method, orderable,
      items: lines, merchandise_subtotal, discounts: orderable ? mapDiscounts(Array.from(discounts), subtotal, total) : [],
      final_total, blockers: issues,
      display: { merchandise_subtotal: formatMoney(merchandise_subtotal), final_total: formatMoney(final_total) },
    });
  }
}
