import { t } from "../core/i18n.js";
import { CartState } from "../core/cart-state.js";
import { CartDisplayAdapter } from "../services/cart-display-adapter.js";
import { MockCartStorage } from "../services/mock-cart-storage.js";

const messages = {
  available: t("admin.products.available"),
  out_of_stock: t("admin.products.soldOut"),
  inactive: t("cart.thisSizeIsNoLongerAvailable"),
  missing_product: t("cart.thisProductCouldNotBeFound"),
  missing_variant: t("cart.thisSizeCouldNotBeFound"),
  unavailable: t("cart.availabilityCouldNotBeConfirmed"),
  lookup_failed: "Could not load item details. Try again.",
};

function availabilityMessage({ status, availableQuantity }) {
  if (status === "insufficient_stock") {
    return t("cart.stockShortage", { quantity: availableQuantity });
  }
  return messages[status] ?? messages.unavailable;
}

function formatPrice(amount, currency) {
  const [whole, fraction] = amount.split(".");
  const formatter = new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" });
  return formatter.formatToParts(BigInt(whole))
    .map((part) => part.type === "fraction" ? fraction : part.value)
    .join("");
}

function renderItem(template, item) {
  const row = template.content.firstElementChild.cloneNode(true);
  const name = item.name?.trim() || t("cart.productUnavailable");
  const volume = item.volumeMl === null ? t("cart.sizeUnavailable") : t("catalog.millilitres", { volume: item.volumeMl });

  row.dataset.productId = item.productId;
  row.dataset.variantId = item.variantId;
  row.querySelector("[data-cart-name]").textContent = name;
  row.querySelector("[data-cart-brand]").textContent = item.brand?.trim() || t("cart.brandUnavailable");
  row.querySelector("[data-cart-volume]").textContent = item.concentration && item.volumeMl !== null
    ? item.concentration + " · " + volume : volume;
  row.querySelector("[data-cart-availability]").textContent = availabilityMessage(item.availability);
  row.querySelector("[data-cart-quantity]").textContent = item.quantity;
  row.querySelector("[data-cart-controls]").setAttribute("aria-label", t("cart.controlsFor", { item: t("cart.itemDescription", { name, volume }) }));
  row.querySelector("[data-cart-price] .price > span:last-child").textContent = item.unitPrice === null
    ? t("catalog.priceUnavailable") : formatPrice(item.unitPrice, item.currency);

  const [decrease, increase] = row.querySelectorAll(".cart-item__step");
  const remove = row.querySelector(".cart-item__remove");
  decrease.dataset.cartAction = "decrease";
  increase.dataset.cartAction = "increase";
  remove.dataset.cartAction = "remove";
  const description = t("cart.itemDescription", { name, volume });
  decrease.setAttribute("aria-label", t("cart.decreaseFor", { item: description }));
  increase.setAttribute("aria-label", t("cart.increaseFor", { item: description }));
  remove.setAttribute("aria-label", t("cart.removeItem", { item: description }));
  decrease.disabled = item.quantity <= 1;
  increase.disabled = item.availability.status !== "available" ||
    item.quantity >= Math.min(item.availability.availableQuantity, 2_147_483_647);
  remove.disabled = false;

  const image = row.querySelector("img");
  const placeholder = row.querySelector("[data-cart-image-placeholder]");
  if (item.image?.url) {
    image.addEventListener("error", () => {
      image.hidden = true;
      placeholder.hidden = false;
    }, { once: true });
    image.alt = item.image.alt;
    image.src = item.image.url;
    image.hidden = false;
    placeholder.hidden = true;
  }

  return row;
}

function renderSnapshot(preview, snapshot) {
  const template = preview.querySelector("[data-cart-item-template]");
  const rows = snapshot.items.map((item) => renderItem(template, item));
  preview.querySelector("[data-cart-items]").replaceChildren(...rows);

  const subtotal = preview.querySelector("[data-cart-subtotal]");
  const hasSubtotal = snapshot.merchandiseSubtotal !== null;
  preview.querySelector("[data-cart-subtotal-label]").textContent = hasSubtotal
    ? t("cart.estimatedMerchandiseSubtotal") : t("cart.subtotalUnavailable");
  subtotal.hidden = !hasSubtotal;
  subtotal.textContent = hasSubtotal ? formatPrice(snapshot.merchandiseSubtotal, snapshot.currency) : "";
  preview.querySelector("[data-cart-layout]").hidden = snapshot.items.length === 0;
  document.querySelector(".cart-page__empty").hidden = snapshot.items.length > 0;
}

function focusAfterChange(preview, index, action) {
  const rows = preview.querySelectorAll(".cart-item");
  const row = rows[Math.min(index, rows.length - 1)];
  const preferred = row?.querySelector('[data-cart-action="' + action + '"]:enabled');
  const fallback = row?.querySelector(".cart-item__step:enabled, .cart-item__remove:enabled");
  (preferred ?? fallback ?? preview.querySelector("summary")).focus();
}

function setupPreview(preview) {
  const status = preview.querySelector("[data-cart-status]");
  const adapter = new CartDisplayAdapter();
  const cart = new CartState();

  const storage = new MockCartStorage();
  const lines = storage.load() ?? [];
  for (const line of lines) {
    cart.addLine(line);
  }

  let busy = false;

  preview.addEventListener("toggle", async () => {
    if (!preview.open || busy) {
      return;
    }

    busy = true;
    status.textContent = "Loading preview items…";
    try {
      const snapshot = await adapter.fromMock(cart.getLines());
      renderSnapshot(preview, snapshot);
      status.textContent = snapshot.items.some((item) => item.availability.status === "lookup_failed")
        ? t("cart.previewDetailsError")
        : snapshot.items.length ? t("cart.previewItemsLoaded") : t("cart.emptyStatus");
    } finally {
      busy = false;
    }
  });

  preview.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-cart-action]");
    if (!button || button.disabled || busy) {
      return;
    }

    const row = button.closest(".cart-item");
    const { variantId } = row.dataset;
    const lines = cart.getLines();
    const index = lines.findIndex((line) => line.variantId === variantId);
    const line = lines[index];
    const name = row.querySelector("[data-cart-name]").textContent;
    const volume = row.querySelector("[data-cart-volume]").textContent;
    const description = t("cart.itemAnnouncementName", { name, volume });
    const action = button.dataset.cartAction;

    busy = true;
    try {
      let snapshot;
      let announcement;
      let changed = true;
      if (action === "remove") {
        cart.removeLine(variantId);
        announcement = t("cart.itemRemoved", { item: description });
      } else if (action === "increase") {
        const quantity = line.quantity + 1;
        // Check the proposed quantity against current mock stock before committing it.
        const proposedLines = lines.with(index, { ...line, quantity });
        const proposed = await adapter.fromMock(proposedLines);
        if (proposed.items[index].availability.status === "available") {
          cart.setQuantity(variantId, quantity);
          snapshot = proposed;
          announcement = t("cart.quantityIncreased", { item: description, quantity });
        } else {
          changed = false;
          const availability = proposed.items[index].availability;
          const reason = availability.status === "insufficient_stock"
            ? t("cart.stockRemaining", { quantity: availability.availableQuantity }) : availabilityMessage(availability);
          announcement = t("cart.quantityUnchanged", { item: description, reason });
        }
      } else {
        const quantity = line.quantity - 1;
        cart.setQuantity(variantId, quantity);
        announcement = t("cart.quantityDecreased", { item: description, quantity });
      }

      const updatedLines = cart.getLines();
      if (changed && !storage.save(updatedLines)) {
        announcement += " " + t("cart.storageWriteFailed");
      }
      snapshot ??= await adapter.fromMock(updatedLines);
      const restoreFocus = preview.open && document.activeElement === button;
      renderSnapshot(preview, snapshot);
      if (restoreFocus) {
        focusAfterChange(preview, index, action);
      }
      status.textContent = snapshot.items.length ? announcement : announcement + " " + t("cart.emptyStatus");
    } finally {
      busy = false;
    }
  });

  preview.hidden = false;
  preview.open = true;
}

setupPreview(document.querySelector("[data-cart-preview]"));
