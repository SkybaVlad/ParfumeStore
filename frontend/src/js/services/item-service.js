import { endpoints } from "../api/endpoints.js";
import { api, apiSettings } from "../api/http.js";

export class ItemService {
  constructor(client = api, mode = apiSettings.mode) {
    this.client = client;
    this.mode = mode;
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

  async findMockPerfume(id) {
    if (this.mode !== "mock") {
      throw new Error("Perfume details are available only in mock API mode.");
    }

    const { data } = await this.client.get(endpoints.mockPerfumes, { params: { id } });
    if (!Array.isArray(data)) {
      throw new Error("The mock API returned an invalid perfume list.");
    }
    return data.find((perfume) => perfume?.id === id) ?? null;
  }
}
