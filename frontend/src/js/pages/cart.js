import { apiSettings } from "../api/http.js";
import { CartState } from "../core/cart-state.js";
import { CartDisplayAdapter } from "../services/cart-display-adapter.js";
import { MockCartStorage } from "../services/mock-cart-storage.js";

const messages = {
  available: "In stock",
  out_of_stock: "Out of stock",
  inactive: "This size is no longer available.",
  missing_product: "This product could not be found.",
  missing_variant: "This size could not be found.",
  unavailable: "Availability could not be confirmed.",
  lookup_failed: "Could not load item details. Try again.",
};

function availabilityMessage({ status, availableQuantity }) {
  if (status === "insufficient_stock") {
    return "Only " + availableQuantity + " available. Reduce the quantity.";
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
  const name = item.name?.trim() || "Product unavailable";
  const volume = item.volumeMl === null ? "Size unavailable" : item.volumeMl + " ml";

  row.dataset.productId = item.productId;
  row.dataset.variantId = item.variantId;
  row.querySelector("[data-cart-name]").textContent = name;
  row.querySelector("[data-cart-brand]").textContent = item.brand?.trim() || "Brand unavailable";
  row.querySelector("[data-cart-volume]").textContent = item.concentration && item.volumeMl !== null
    ? item.concentration + " · " + volume : volume;
  row.querySelector("[data-cart-availability]").textContent = availabilityMessage(item.availability);
  row.querySelector("[data-cart-quantity]").textContent = item.quantity;
  row.querySelector("[data-cart-controls]").setAttribute("aria-label", "Quantity and removal for " + name + ", " + volume);
  row.querySelector("[data-cart-price] .price > span:last-child").textContent = item.unitPrice === null
    ? "Price unavailable" : formatPrice(item.unitPrice, item.currency);

  const [decrease, increase] = row.querySelectorAll(".cart-item__step");
  const remove = row.querySelector(".cart-item__remove");
  decrease.dataset.cartAction = "decrease";
  increase.dataset.cartAction = "increase";
  remove.dataset.cartAction = "remove";
  const description = name + ", " + volume;
  decrease.setAttribute("aria-label", "Decrease quantity for " + description);
  increase.setAttribute("aria-label", "Increase quantity for " + description);
  remove.setAttribute("aria-label", "Remove " + description);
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
    ? "Estimated merchandise subtotal" : "Subtotal unavailable";
  subtotal.hidden = !hasSubtotal;
  subtotal.textContent = hasSubtotal ? formatPrice(snapshot.merchandiseSubtotal, snapshot.currency) : "";
  preview.querySelector("[data-cart-layout]").hidden = snapshot.items.length === 0;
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
  const lines = storage.load() ?? [
    { productId: "golden-reverie", variantId: "golden-reverie-50ml", quantity: 1 },
    { productId: "golden-reverie", variantId: "golden-reverie-2ml", quantity: 2 },
    { productId: "rose-veil", variantId: "rose-veil-50ml", quantity: 1 },
  ];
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
        ? "Some preview details could not be loaded. Reopen the preview to retry."
        : snapshot.items.length ? "Preview items loaded." : "The preview cart is empty.";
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
    const description = name + " (" + volume + ")";
    const action = button.dataset.cartAction;

    busy = true;
    try {
      let snapshot;
      let announcement;
      let changed = true;
      if (action === "remove") {
        cart.removeLine(variantId);
        announcement = description + " removed from the preview.";
      } else if (action === "increase") {
        const quantity = line.quantity + 1;
        // Check the proposed quantity against current mock stock before committing it.
        const proposedLines = lines.with(index, { ...line, quantity });
        const proposed = await adapter.fromMock(proposedLines);
        if (proposed.items[index].availability.status === "available") {
          cart.setQuantity(variantId, quantity);
          snapshot = proposed;
          announcement = description + " quantity increased to " + quantity + ".";
        } else {
          changed = false;
          const availability = proposed.items[index].availability;
          const reason = availability.status === "insufficient_stock"
            ? "Only " + availability.availableQuantity + " available." : availabilityMessage(availability);
          announcement = description + " quantity unchanged. " + reason;
        }
      } else {
        const quantity = line.quantity - 1;
        cart.setQuantity(variantId, quantity);
        announcement = description + " quantity decreased to " + quantity + ".";
      }

      const updatedLines = cart.getLines();
      if (changed && !storage.save(updatedLines)) {
        announcement += " Changes could not be saved for reload.";
      }
      snapshot ??= await adapter.fromMock(updatedLines);
      const restoreFocus = preview.open && document.activeElement === button;
      renderSnapshot(preview, snapshot);
      if (restoreFocus) {
        focusAfterChange(preview, index, action);
      }
      status.textContent = snapshot.items.length ? announcement : announcement + " The preview cart is empty.";
    } finally {
      busy = false;
    }
  });

  preview.hidden = false;
  if (window.location.hash === "#development-cart-preview") {
    preview.open = true;
  }
}

if (import.meta.env.DEV && apiSettings.mode === "mock") {
  setupPreview(document.querySelector("[data-cart-preview]"));
}
