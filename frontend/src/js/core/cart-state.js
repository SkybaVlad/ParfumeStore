// Match the range of the PostgreSQL cart_item.quantity INTEGER column.
const MAX_QUANTITY = 2_147_483_647;

function validateId(id, field) {
  if (typeof id !== "string" || id.length === 0 || /\s/.test(id)) {
    throw new TypeError(field + " must be a nonempty string without whitespace.");
  }
}

function validateQuantity(quantity) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new RangeError("Quantity must be an integer between 1 and " + MAX_QUANTITY + ".");
  }
}

export class CartState {
  #lines = new Map();

  getLines() {
    return Array.from(this.#lines.values(), (line) => ({ ...line }));
  }

  // Return the merged quantity for a caller that needs the absolute value.
  addLine({ productId, variantId, quantity }) {
    validateId(productId, "productId");
    validateId(variantId, "variantId");
    validateQuantity(quantity);

    const existing = this.#lines.get(variantId);
    if (existing && existing.productId !== productId) {
      throw new Error("Variant already belongs to a different product in this cart.");
    }

    const mergedQuantity = (existing?.quantity ?? 0) + quantity;
    validateQuantity(mergedQuantity);
    this.#lines.set(variantId, { productId, variantId, quantity: mergedQuantity });
    return mergedQuantity;
  }

  setQuantity(variantId, quantity) {
    validateId(variantId, "variantId");
    validateQuantity(quantity);
    const line = this.#lines.get(variantId);
    if (!line) {
      return false;
    }

    line.quantity = quantity;
    return true;
  }

  removeLine(variantId) {
    validateId(variantId, "variantId");
    return this.#lines.delete(variantId);
  }

  clear() {
    this.#lines.clear();
  }
}
