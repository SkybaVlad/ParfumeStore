const MAX_ID = 9223372036854775807n;
const STATUSES = ["processing", "shipped", "delivered", "cancelled"];
const STRATEGIES = ["vip_customer", "large_order"];
const orderDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Kyiv", day: "numeric", month: "long", year: "numeric",
});

function requireHistory(condition, field) {
  if (!condition) {
    throw new TypeError(`Invalid order history: ${field}.`);
  }
}

function isRecord(value) {
  return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

function hasText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isPositiveInteger(value, maximum) {
  return Number.isInteger(value) && value >= 1 && value <= maximum;
}

function readUtc(value, field) {
  requireHistory(typeof value === "string" &&
    /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?(?:Z|\+00:00)$/.test(value) &&
    !value.startsWith("0000-"), field);
  const date = new Date(value);
  requireHistory(Number.isFinite(date.getTime()) && date.toISOString().slice(0, 19) === value.slice(0, 19), field);
  return date;
}

function readMoney(value, field) {
  requireHistory(typeof value === "string" && /^[0-9]+\.[0-9]{2}$/.test(value), field);
  return BigInt(value.replace(".", ""));
}

function formatUah(value) {
  const [whole, fraction] = value.split(".");
  return `${whole.replace(/\B(?=(?:[0-9]{3})+$)/g, " ")}.${fraction} \u20b4`;
}

function freezeTree(value) {
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

function mapItem(item) {
  requireHistory(isRecord(item), "item");
  const { product_name_at_purchase, volume_ml_at_purchase, quantity, unit_price_at_purchase, line_subtotal } = item;
  requireHistory(hasText(product_name_at_purchase), "product_name_at_purchase");
  requireHistory(isPositiveInteger(volume_ml_at_purchase, 32_767), "volume_ml_at_purchase");
  requireHistory(isPositiveInteger(quantity, 2_147_483_647), "quantity");
  const unit = readMoney(unit_price_at_purchase, "unit_price_at_purchase");
  const subtotal = readMoney(line_subtotal, "line_subtotal");
  requireHistory(unit * BigInt(quantity) === subtotal, "line_subtotal does not reconcile");
  return {
    product_name_at_purchase, volume_ml_at_purchase, quantity, unit_price_at_purchase, line_subtotal,
    display: { unit_price_at_purchase: formatUah(unit_price_at_purchase), line_subtotal: formatUah(line_subtotal) },
  };
}

function mapTotals(totals, items) {
  requireHistory(isRecord(totals), "totals");
  const { subtotal, discount_amount, total_order_price } = totals;
  const subtotalCents = readMoney(subtotal, "subtotal");
  const discountCents = readMoney(discount_amount, "discount_amount");
  const totalCents = readMoney(total_order_price, "total_order_price");
  const itemCents = items.reduce((sum, item) => sum + readMoney(item.line_subtotal, "line_subtotal"), 0n);
  requireHistory(subtotalCents === itemCents && subtotalCents - discountCents === totalCents, "totals do not reconcile");
  return {
    subtotal, discount_amount, total_order_price,
    display: {
      subtotal: formatUah(subtotal), discount_amount: formatUah(discount_amount),
      total_order_price: formatUah(total_order_price),
    },
  };
}

function mapOrder(order) {
  requireHistory(isRecord(order), "order");
  const { order_id, placed_at, order_status, currency, items, totals } = order;
  requireHistory(typeof order_id === "string" && /^[1-9][0-9]{0,18}$/.test(order_id) &&
    BigInt(order_id) <= MAX_ID, "order_id");
  const timestamp = readUtc(placed_at, "placed_at");
  requireHistory(STATUSES.includes(order_status), "order_status");
  requireHistory(currency === "UAH", "currency");
  requireHistory(Array.isArray(items) && items.length > 0, "items");
  const savedItems = Array.from(items, mapItem);
  return {
    order_id, placed_at, order_status, currency, items: savedItems, totals: mapTotals(totals, savedItems),
    display: { placed_at: orderDate.format(timestamp) },
  };
}

function mapDiscounts(discounts, totals) {
  requireHistory(Array.isArray(discounts), "discounts");
  let previousStrategy = -1;
  let remaining = readMoney(totals.subtotal, "subtotal");
  const rows = Array.from(discounts, (discount) => {
    requireHistory(isRecord(discount), "discount");
    const { strategy_at_purchase, percent_at_purchase, calculation_base, applied_amount } = discount;
    const strategy = STRATEGIES.indexOf(strategy_at_purchase);
    requireHistory(strategy > previousStrategy, "discount strategy or order");
    previousStrategy = strategy;
    const rate = readMoney(percent_at_purchase, "percent_at_purchase");
    const deduction = readMoney(applied_amount, "applied_amount");
    requireHistory(rate > 0n && rate <= 10000n, "percent_at_purchase");
    requireHistory(readMoney(calculation_base, "calculation_base") === remaining && deduction <= remaining,
      "discount amounts");
    remaining -= deduction;
    return {
      strategy_at_purchase, percent_at_purchase, calculation_base, applied_amount,
      display: {
        percent_at_purchase: `${percent_at_purchase}%`,
        calculation_base: formatUah(calculation_base), applied_amount: formatUah(applied_amount),
      },
    };
  });
  requireHistory(remaining === readMoney(totals.total_order_price, "total_order_price"), "discounts do not reconcile");
  return rows;
}

export class OrderHistoryDisplayAdapter {
  static fromList(response) {
    requireHistory(isRecord(response) && Array.isArray(response.orders) && isRecord(response.pagination), "list response");
    const { orders, pagination: { limit, next_cursor } } = response;
    requireHistory(isPositiveInteger(limit, 100) && orders.length <= limit, "pagination.limit");
    requireHistory(next_cursor === null || (orders.length > 0 && hasText(next_cursor)), "pagination.next_cursor");
    return freezeTree({ orders: Array.from(orders, mapOrder), pagination: { limit, next_cursor } });
  }

  static fromDetail(response) {
    const order = mapOrder(response);
    const { recipient, delivery, payment, discounts } = response;
    requireHistory(isRecord(recipient) && hasText(recipient.receiver_full_name), "recipient.receiver_full_name");
    requireHistory(isRecord(delivery), "delivery");
    const { delivery_address, delivery_company, delivery_method, requested_delivery_date } = delivery;
    requireHistory(hasText(delivery_address) && typeof delivery_company === "string" &&
      typeof delivery_method === "string", "delivery fields");
    requireHistory(typeof requested_delivery_date === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(requested_delivery_date),
      "requested_delivery_date");
    readUtc(`${requested_delivery_date}T00:00:00Z`, "requested_delivery_date");
    requireHistory(isRecord(payment), "payment");
    const { payment_method, payment_status } = payment;
    requireHistory(payment_method === "pay_on_delivery" && (payment_status === "unpaid" ||
      (payment_status === "paid_on_receipt" && order.order_status === "delivered")), "payment fields");

    return freezeTree({
      ...order,
      recipient: { receiver_full_name: recipient.receiver_full_name },
      delivery: { delivery_address, delivery_company, delivery_method, requested_delivery_date },
      payment: { payment_method, payment_status },
      discounts: mapDiscounts(discounts, order.totals),
    });
  }
}
