import { CartState } from "../core/cart-state.js";
import { CartDisplayAdapter } from "./cart-display-adapter.js";
import { MockCartStorage } from "./mock-cart-storage.js";

export async function addMockCartLine(line) {
  const storage = new MockCartStorage();
  let saved;
  try {
    saved = storage.load({ strict: true });
  } catch {
    return "Could not read the mock cart. Check that browser storage is available and the saved cart is valid.";
  }

  const cart = new CartState();
  let quantity;
  try {
    for (const savedLine of saved ?? []) {
      cart.addLine(savedLine);
    }
    quantity = cart.addLine(line);
  } catch {
    return "This selection could not be added to the mock cart. Check the size and quantity.";
  }

  const { items: [{ availability }] } = await new CartDisplayAdapter().fromMock([{ ...line, quantity }]);
  switch (availability.status) {
    case "available":
      return storage.save(cart.getLines()) ? null : "Could not save the mock cart. Check that browser storage is available.";
    case "insufficient_stock":
      return "Only " + availability.availableQuantity + " in stock for this size, including items already in the mock cart.";
    case "out_of_stock":
      return "This size is out of stock.";
    case "missing_product":
    case "missing_variant":
    case "inactive":
      return "This size is no longer available.";
    default:
      return "Could not check current mock stock. Please try again.";
  }
}
