import { t } from "../core/i18n.js";
import { CartDisplayAdapter } from "../services/cart-display-adapter.js";
import { MockCartStorage } from "../services/mock-cart-storage.js";

const availabilityMessages = {
  available: t("admin.products.available"),
  out_of_stock: t("admin.products.soldOut"),
  inactive: t("cart.thisSizeIsNoLongerAvailable"),
  missing_product: t("cart.thisProductCouldNotBeFound"),
  missing_variant: t("cart.thisSizeCouldNotBeFound"),
  unavailable: t("cart.availabilityCouldNotBeConfirmed"),
  lookup_failed: t("checkout.couldNotLoadItemDetails"),
};

function formatPrice(amount, currency) {
  return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).format(amount);
}

function renderItem(template, item) {
  const row = template.content.firstElementChild.cloneNode(true);
  const name = typeof item.name === "string" && item.name.trim() || t("cart.productUnavailable");
  const volume = item.volumeMl === null ? t("cart.sizeUnavailable") : t("catalog.millilitres", { volume: item.volumeMl });
  const { status, availableQuantity } = item.availability;

  row.dataset.variantId = item.variantId;
  row.querySelector("[data-name]").textContent = name;
  row.querySelector("[data-variant]").textContent = `${volume} · Qty ${item.quantity}`;
  row.querySelector("[data-unit-price]").textContent = item.unitPrice === null
    ? t("checkout.unitPriceUnavailable") : t("checkout.itemPrice", { price: formatPrice(item.unitPrice, item.currency) });
  row.querySelector("[data-availability]").textContent = status === "insufficient_stock"
    ? t("checkout.itemStock", { quantity: availableQuantity }) : availabilityMessages[status];

  const image = row.querySelector("img");
  const placeholder = row.querySelector("[data-image-placeholder]");
  if (item.image?.url) {
    image.addEventListener("error", () => {
      image.hidden = true;
      placeholder.hidden = false;
    }, { once: true });
    image.alt = item.image.alt || name;
    image.src = item.image.url;
    image.hidden = false;
    placeholder.hidden = true;
  }

  return row;
}

export function createMockCheckoutSummary(summary) {
  const status = summary.querySelector("[data-checkout-mock-status]");
  const items = summary.querySelector("[data-checkout-mock-items]");
  const totals = summary.querySelector("[data-checkout-mock-totals]");
  const template = summary.querySelector("[data-checkout-mock-row]");
  const storage = new MockCartStorage();
  const adapter = new CartDisplayAdapter();
  let load = 0;

  return async function loadMockSummary() {
    const currentLoad = ++load;
    items.replaceChildren();
    items.hidden = true;
    totals.hidden = true;
    status.hidden = false;
    status.textContent = "Loading mock cart…";

    let lines;
    try {
      lines = storage.load({ strict: true });
    } catch (error) {
      status.textContent = error.reason === "invalid"
        ? t("checkout.theSavedMockCartIsInvalid") : t("checkout.mockCartStorageIsInaccessible");
      return;
    }
    if (lines === null || lines.length === 0) {
      status.textContent = lines === null ? t("checkout.noSavedMockCartWasFound") : t("checkout.theSavedMockCartIsEmpty");
      return;
    }

    const snapshot = await adapter.fromMock(lines);
    if (currentLoad !== load || summary.hidden) {
      return;
    }
    items.append(...snapshot.items.map((item) => renderItem(template, item)));
    items.hidden = false;
    const subtotal = snapshot.merchandiseSubtotal;
    totals.hidden = subtotal === null;
    summary.querySelector("[data-checkout-mock-subtotal]").textContent = subtotal === null
      ? "" : formatPrice(subtotal, snapshot.currency);
    status.hidden = subtotal !== null;
    status.textContent = subtotal === null ? t("cart.subtotalUnavailable") : "";
  };
}
