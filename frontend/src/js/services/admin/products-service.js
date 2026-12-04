import { api } from "../../api/http.js";

export class ProductsService {
  constructor(client = api) {
    this.client = client;
  }

  async list() {
    const { data } = await this.client.get("/aroma_products");
    if (!Array.isArray(data)) {
      throw new Error("Invalid admin products response.");
    }
    return data;
  }

  async create(product) {
    await this.client.post("/aroma_products", product);
  }

  async update(id, changes) {
    await this.client.patch("/aroma_products/" + encodeURIComponent(id), changes);
  }

  async updateVariants(id, changes, edits) {
    const { data } = await this.client.get("/aroma_products/" + encodeURIComponent(id));
    const variants = new Map((data.variants ?? []).map(item => [item.id, item]));
    for (const edit of edits) {
      const original = variants.get(edit.id);
      variants.set(edit.id, original ? { ...original, ...edit } : { ...edit, sku: edit.id, version: 1 });
    }
    const merged = [...variants.values()];
    if (new Set(merged.map(item => item.volume_ml)).size !== merged.length) {
      throw new Error("Duplicate volume");
    }
    await this.update(id, { ...changes, variants: merged });
  }

  async remove(id) {
    await this.client.delete("/aroma_products/" + encodeURIComponent(id));
  }
}
