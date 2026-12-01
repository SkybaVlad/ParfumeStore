import { resolveApiSettings } from "../api/http.js";
import { CartState } from "../core/cart-state.js";

const STORAGE_KEY = "aroma:mock:cart:v1";
const enabled = import.meta.env?.DEV === true && resolveApiSettings(import.meta.env).mode === "mock";

function validatedLines(lines) {
  if (!Array.isArray(lines)) {
    throw new TypeError("Mock cart storage requires an array of cart lines.");
  }

  const cart = new CartState();
  for (const line of lines) {
    if (line === null || typeof line !== "object" || Array.isArray(line)) {
      throw new TypeError("Mock cart storage requires cart line objects.");
    }
    cart.addLine(line);
  }
  return cart.getLines();
}

// Temporary storage for the development demonstration only.
// Authentication and production cart persistence belong to FastAPI.
class MockCartReadError extends Error {
  constructor(reason, cause) {
    super(reason === "access" ? "Could not access mock cart storage." : "Invalid saved mock cart.", { cause });
    this.reason = reason;
  }
}

export class MockCartStorage {
  // Null means no usable snapshot. An empty array represents a saved empty cart.
  load({ strict = false } = {}) {
    if (!enabled) {
      return null;
    }

    let raw;
    try {
      raw = globalThis.sessionStorage.getItem(STORAGE_KEY);
    } catch (error) {
      if (strict) {
        throw new MockCartReadError("access", error);
      }
      return null;
    }

    try {
      return raw === null ? null : validatedLines(JSON.parse(raw));
    } catch (error) {
      if (strict) {
        throw new MockCartReadError("invalid", error);
      }
      return null;
    }
  }

  // True means the browser accepted the complete, validated snapshot.
  save(lines) {
    if (!enabled) {
      return false;
    }

    try {
      const snapshot = JSON.stringify(validatedLines(lines));
      globalThis.sessionStorage.setItem(STORAGE_KEY, snapshot);
      return true;
    } catch {
      return false;
    }
  }
}