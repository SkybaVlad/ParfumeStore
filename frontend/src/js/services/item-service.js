import { catalogPage } from "./catalog-page.js";

const productsUrl = "/aroma_products";
import { api } from "../api/http.js";

const catalogCacheTtl = 30_000;

export class ItemService {
  constructor(client = api) {
    this.client = client;
    this.catalogCache = null;
  }

  async listMockPerfumes(params) {
    const { data } = await this.client.get(productsUrl, { params });
    if (!Array.isArray(data)) {
      throw new Error("The mock API returned an invalid perfume list.");
    }
    return data;
  }

  async findMockPerfume(id) {
    const data = await this.listMockPerfumes({ id });
    return data.find((perfume) => perfume?.id === id) ?? null;
  }

  async listMockCatalog(params) {
    if (!this.catalogCache || Date.now() >= this.catalogCache.expiresAt) {
      const data = await this.listMockPerfumes();
      this.catalogCache = { data, expiresAt: Date.now() + catalogCacheTtl };
    }
    return catalogPage(this.catalogCache.data, params);
  }
}
