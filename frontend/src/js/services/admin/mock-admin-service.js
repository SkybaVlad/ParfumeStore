import { api } from "../../api/http.js";
import { cents, nextStatuses, orderPlacedAt, orderStatuses, strategies, validPolicy } from "./mock-admin-data.js";

const orders = "/aroma_orders";
const policies = "/aroma_discount_policies";
const resource = (collection, id) => collection + "/" + encodeURIComponent(id);

function orderRecord(order) {
  if (!order || typeof order.id !== "string" || typeof order.reference !== "string" ||
      typeof order.customer !== "string" || !orderStatuses.includes(order.status) ||
      !Number.isFinite(Date.parse(orderPlacedAt(order))) || !Array.isArray(order.items) ||
      !order.items.every(item => typeof item.productId === "string" && Number.isSafeInteger(item.quantity) && item.quantity > 0)) {
    throw new TypeError("Invalid order record");
  }
  cents(order.total);
  for (const id of strategies) {cents(order.discounts?.[id]);}
  return order;
}

export class MockAdminService {
  constructor(client = api) {
    this.client = client;
  }

  async listOrders() {
    const { data } = await this.client.get(orders);
    if (!Array.isArray(data)) {throw new TypeError("Invalid order list");}
    return data.map(orderRecord);
  }

  async getOrder(id) {
    const { data } = await this.client.get(resource(orders, id));
    return orderRecord(data);
  }

  async updateStatus(id, status) {
    const current = await this.getOrder(id);
    if (!nextStatuses(current.status).includes(status)) {throw new Error("Unsupported status transition");}
    await this.client.patch(resource(orders, id), { status });
    return this.getOrder(id);
  }

  async listPolicies() {
    const { data } = await this.client.get(policies);
    if (!Array.isArray(data) || data.length !== 2 || !data.every(validPolicy) ||
        new Set(data.map(({ id }) => id)).size !== 2) {throw new TypeError("Invalid discount policies");}
    return data;
  }

  async updatePolicy(policy) {
    if (!validPolicy(policy)) {throw new TypeError("Invalid discount settings");}
    const { id, rate, threshold, active } = policy;
    await this.client.patch(resource(policies, id), { rate, threshold, active });
    return this.listPolicies();
  }
}
