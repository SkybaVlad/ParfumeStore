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

  async remove(id) {
    await this.client.delete("/aroma_products/" + encodeURIComponent(id));
  }
}
