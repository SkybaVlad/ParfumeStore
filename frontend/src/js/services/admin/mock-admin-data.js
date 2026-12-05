export const orderStatuses = ["processing", "shipped", "delivered", "cancelled"];
export const strategies = ["vip_customer", "large_order"];

export function nextStatuses(status) {
  if (status === "processing") {return ["shipped", "cancelled"];}
  return status === "shipped" ? ["delivered"] : [];
}

export function cents(value) {
  if (typeof value !== "string" || !/^\d{1,10}(?:\.\d{1,2})?$/.test(value)) {
    throw new TypeError("Expected a decimal amount");
  }
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

export function decimal(value) {
  return String(value / 100n) + "." + String(value % 100n).padStart(2, "0");
}

export function validPolicy(policy) {
  if (!policy || !strategies.includes(policy.id) || typeof policy.active !== "boolean") {return false;}
  try {
    const rate = cents(policy.rate);
    return rate > 0n && rate <= 10000n && (policy.id === "vip_customer"
      ? policy.threshold === null : cents(policy.threshold) > 0n);
  } catch {
    return false;
  }
}

export function calculateDiscounts(subtotal, vipEligible, policies) {
  const original = cents(subtotal);
  const vip = policies.find(({ id }) => id === "vip_customer");
  const large = policies.find(({ id }) => id === "large_order");
  const apply = (amount, policy) => (amount * cents(policy.rate) + 5000n) / 10000n;
  const vipAmount = vip?.active && vipEligible ? apply(original, vip) : 0n;
  const largeAmount = large?.active && original >= cents(large.threshold) ? apply(original - vipAmount, large) : 0n;
  return { vip_customer: decimal(vipAmount), large_order: decimal(largeAmount), total: decimal(original - vipAmount - largeAmount) };
}

const kyiv = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Kyiv", dateStyle: "short" });
export const orderPlacedAt = (order) => order.placed_at ?? order.placedAt;
export const kyivDay = (date) => kyiv.format(new Date(date));
export function daysAgo(day, days) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export function reportFromOrders(orders, from, to) {
  const statuses = Object.fromEntries(orderStatuses.map((status) => [status, 0]));
  const discountUsage = Object.fromEntries(strategies.map((id) => [id, 0]));
  const perfumes = new Map();
  const buckets = new Map();
  let revenue = 0n;
  let itemsSold = 0;
  let count = 0;
  for (const order of orders) {
    const day = kyivDay(orderPlacedAt(order));
    if ((from && day < from) || (to && day > to)) {continue;}
    statuses[order.status]++;
    count++;
    if (order.status !== "delivered") {continue;}
    const total = cents(order.total);
    revenue += total;
    const month = day.slice(0, 7);
    buckets.set(month, (buckets.get(month) ?? 0n) + total);
    for (const item of order.items) {
      itemsSold += item.quantity;
      const saved = perfumes.get(item.productId);
      perfumes.set(item.productId, { name: saved?.name ?? item.productNameAtPurchase, units: (saved?.units ?? 0) + item.quantity });
    }
    for (const id of strategies) {
      if (cents(order.discounts[id]) > 0n) {discountUsage[id]++;}
    }
  }
  const delivered = BigInt(statuses.delivered);
  return {
    metrics: { revenue: decimal(revenue), orders: count, averageOrder: decimal(delivered ? (revenue + delivered / 2n) / delivered : 0n), itemsSold },
    statuses, discountUsage,
    revenueSeries: [...buckets].sort(([a], [b]) => a.localeCompare(b)).map(([label, amount]) => ({ label, amount: decimal(amount) })),
    topPerfumes: [...perfumes.values()].sort((a, b) => b.units - a.units || a.name.localeCompare(b.name)).slice(0, 4),
  };
}
