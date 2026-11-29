import { api, apiSettings } from "../api/http.js";

export class ItemService {
  constructor(client = api, mode = apiSettings.mode) {
    this.client = client;
    this.mode = mode;
  }
}
