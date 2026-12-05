import { t } from "../core/i18n.js";
import { CartState } from "../core/cart-state.js";
import { CartDisplayAdapter } from "./cart-display-adapter.js";
import { MockCartStorage } from "./mock-cart-storage.js";

export async function addMockCartLine(line) {
  const storage = new MockCartStorage();
  let saved;
  try {
    saved = storage.load({ strict: true });
  } catch {
    return t("cart.handoff.readFailed");
  }

  const cart = new CartState();
  let quantity;
  try {
    for (const savedLine of saved ?? []) {
      cart.addLine(savedLine);
    }
    quantity = cart.addLine(line);
  } catch {
    return t("cart.handoff.invalidSelection");
  }

  const { items: [{ availability }] } = await new CartDisplayAdapter().fromMock([{ ...line, quantity }]);
  switch (availability.status) {
    case "available":
      return storage.save(cart.getLines()) ? null : t("cart.handoff.saveFailed");
    case "insufficient_stock":
      return t("cart.handoff.stockLimit", { quantity: availability.availableQuantity });
    case "out_of_stock":
      return t("cart.handoff.outOfStock");
    case "missing_product":
    case "missing_variant":
    case "inactive":
      return t("cart.thisSizeIsNoLongerAvailable");
    default:
      return t("cart.handoff.unavailable");
  }
}
