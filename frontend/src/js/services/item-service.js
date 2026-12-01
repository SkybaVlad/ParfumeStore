import { endpoints } from "../api/endpoints.js";
import { api, apiSettings } from "../api/http.js";

const catalogCacheTtl = 30_000;

export class ItemService {
  constructor(client = api, mode = apiSettings.mode) {
    this.client = client;
    this.mode = mode;
    this.catalogCache = new Map();
  }

  async listStarterItems() {
    if (this.mode !== "mock") {
      throw new Error("The starter list is available only in mock API mode.");
    }

    const { data } = await this.client.get(endpoints.items);
    if (!Array.isArray(data)) {
      throw new Error("The mock API returned an invalid item list.");
    }
    return data;
  }

  async listMockPerfumes(params) {
    if (this.mode !== "mock") {
      throw new Error("Perfume data is available only in mock API mode.");
    }

    const { data } = await this.client.get(endpoints.mockPerfumes, { params });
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
    if (this.mode !== "mock") {
      throw new Error("The Catalog is available only in mock API mode.");
    }

    const now = Date.now();
    for (const [key, entry] of this.catalogCache) {
      if (entry.expiresAt <= now) {
        this.catalogCache.delete(key);
      }
    }

    const key = JSON.stringify(params);
    const cached = this.catalogCache.get(key);
    if (cached) {
      return cached.data;
    }

    const { data } = await this.client.get(endpoints.mockCatalog, { params });
    if (!Array.isArray(data?.items) || !Array.isArray(data.brands) || !Array.isArray(data.volumes)
        || !Number.isSafeInteger(data.total) || data.total < 0
        || !Number.isSafeInteger(data.page) || data.page < 1
        || !Number.isSafeInteger(data.pageSize) || data.pageSize < 1) {
      throw new Error("The mock API returned an invalid Catalog page.");
    }
    this.catalogCache.set(key, { data, expiresAt: Date.now() + catalogCacheTtl });
    return data;
  }
}
