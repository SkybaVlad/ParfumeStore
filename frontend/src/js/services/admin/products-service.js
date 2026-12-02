import { endpoints } from "../../api/endpoints.js";
import { api, apiSettings } from "../../api/http.js";

const nonempty = (value) => typeof value === "string" && value.trim().length > 0;

function validVariant(variant) {
  return variant && nonempty(variant.id) && nonempty(variant.sku) &&
    Number.isInteger(variant.volume_ml) && variant.volume_ml > 0 &&
    typeof variant.price === "string" && /^\d+\.\d{2}$/.test(variant.price) &&
    Number.isFinite(Number(variant.price)) &&
    Number.isInteger(variant.quantity_in_stock) && variant.quantity_in_stock >= 0 &&
    typeof variant.is_active === "boolean" &&
    Number.isInteger(variant.version) && variant.version > 0;
}

function validProduct(product) {
  return product && nonempty(product.id) && nonempty(product.name) && nonempty(product.brand) &&
    (product.images === undefined || (Array.isArray(product.images) && product.images.every(nonempty))) &&
    (product.variants === undefined || (Array.isArray(product.variants) && product.variants.every(validVariant)));
}

export class ProductsService {
  constructor(client = api, mode = apiSettings.mode) {
    this.client = client;
    this.mode = mode;
  }

  async list() {
    if (this.mode !== "mock") {
      throw new Error("Admin product reads are unavailable in this API mode.", { cause: "unsupportedMode" });
    }

    const { data } = await this.client.get(endpoints.mockPerfumes);
    if (!Array.isArray(data) || !data.every(validProduct)) {
      throw new Error("Invalid admin products response.", { cause: "invalidResponse" });
    }
    return data;
  }
}
