import { ItemService } from "./item-service.js";

const CURRENCY = "UAH";
const EMPTY_AVAILABILITY = { status: "unavailable", availableQuantity: null };

function toCents(price) {
  if (typeof price !== "string" || !/^\d{1,10}\.\d{2}$/.test(price)) {
    return null;
  }
  return BigInt(price.replace(".", ""));
}

function formatCents(cents) {
  return String(cents / 100n) + "." + String(cents % 100n).padStart(2, "0");
}

function makeSnapshot(items) {
  let subtotal = 0n;
  for (const { unitPrice, quantity } of items) {
    const cents = toCents(unitPrice);
    if (cents === null) {
      return { items, merchandiseSubtotal: null, currency: CURRENCY };
    }
    subtotal += cents * BigInt(quantity);
  }
  return { items, merchandiseSubtotal: formatCents(subtotal), currency: CURRENCY };
}

function displayLine({ productId, variantId, quantity }, product, variant, availability) {
  return {
    productId,
    variantId,
    quantity,
    name: product?.name ?? null,
    brand: product?.brand ?? null,
    concentration: product?.concentration ?? null,
    image: product?.image ? { ...product.image } : null,
    volumeMl: variant?.volumeMl ?? null,
    unitPrice: toCents(variant?.unitPrice) === null ? null : variant.unitPrice,
    currency: CURRENCY,
    availability: { ...availability },
  };
}

function mockAvailability(product, variant, quantity) {
  if (!product) {return { status: "missing_product", availableQuantity: null };}
  if (!variant) {return { status: "missing_variant", availableQuantity: null };}
  if (product.is_active === false || variant.is_active === false) {
    return { status: "inactive", availableQuantity: 0 };
  }

  const stock = variant.quantity_in_stock;
  if (variant.is_active !== true || !Number.isSafeInteger(stock) || stock < 0 ||
      !Number.isInteger(variant.volume_ml) || variant.volume_ml <= 0 ||
      toCents(variant.price) === null) {
    return EMPTY_AVAILABILITY;
  }

  if (stock === 0) {return { status: "out_of_stock", availableQuantity: stock };}
  if (stock < quantity) {return { status: "insufficient_stock", availableQuantity: stock };}
  return { status: "available", availableQuantity: stock };
}

export class CartDisplayAdapter {
  constructor(itemService = new ItemService()) {
    this.itemService = itemService;
  }

  async fromMock(lines) {
    const products = new Map();
    const items = await Promise.all(lines.map(async ({ productId, variantId, quantity }) => {
      const line = { productId, variantId, quantity };
      if (!products.has(productId)) {
        products.set(productId, Promise.resolve().then(() => this.itemService.findMockPerfume(productId)));
      }

      let product;
      try {
        product = await products.get(productId);
      } catch {
        return displayLine(line, null, null, { status: "lookup_failed", availableQuantity: null });
      }

      const variant = Array.isArray(product?.variants)
        ? product.variants.find((candidate) => candidate?.id === variantId)
        : undefined;
      const path = Array.isArray(product?.images) ? product.images[0] : null;
      const image = typeof path === "string" && path
        ? { url: (import.meta.env?.BASE_URL ?? "/") + path, alt: "" }
        : null;

      return displayLine(
        line,
        product && { ...product, image },
        variant && {
          volumeMl: Number.isInteger(variant.volume_ml) && variant.volume_ml > 0 ? variant.volume_ml : null,
          unitPrice: variant.price,
        },
        mockAvailability(product, variant, quantity),
      );
    }));
    return makeSnapshot(items);
  }

  // Accept a decoded, contract-valid GET /api/cart response.
  static fromApi({ items }) {
    return makeSnapshot(items.map((item) => displayLine(
      { productId: item.product_id, variantId: item.variant_id, quantity: item.quantity },
      item.product,
      { volumeMl: item.volume_ml, unitPrice: item.unit_price },
      { status: item.availability.status, availableQuantity: item.availability.available_quantity },
    )));
  }
}
