import { api } from "../api/http.js";
import { ItemService } from "../services/item-service.js";

const status = document.querySelector("[data-details-status]");
const content = document.querySelector("[data-details-content]");
const id = new URLSearchParams(window.location.search).get("id");

function writeText(selector, value, fallback) {
  document.querySelector(selector).textContent =
    typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function setupQuantity() {
  const minus = document.querySelector("[data-quantity-minus]");
  const plus = document.querySelector("[data-quantity-plus]");
  const output = document.querySelector("[data-quantity-value]");
  let quantity = 1;
  let limit = 0;

  function update() {
    const focused = document.activeElement;
    output.textContent = String(quantity);
    minus.disabled = quantity <= 1;
    plus.disabled = quantity >= limit;

    if (focused === minus && minus.disabled && !plus.disabled) {
      plus.focus();
    } else if (focused === plus && plus.disabled && !minus.disabled) {
      minus.focus();
    }
  }

  minus.addEventListener("click", () => {
    if (!minus.disabled) {
      quantity -= 1;
      update();
    }
  });
  plus.addEventListener("click", () => {
    if (!plus.disabled) {
      quantity += 1;
      update();
    }
  });

  return {
    get value() { return quantity; },
    reset(stock) {
      limit = stock;
      quantity = 1;
      update();
    },
  };
}

const selectedQuantity = setupQuantity();

function setupMockAdd(productId) {
  const button = document.querySelector(".details-page__cart");
  const message = document.querySelector("[data-details-cart-status]");
  let selectedVariant;
  let busy = false;

  button.addEventListener("click", async () => {
    if (busy || !selectedVariant || selectedVariant.quantity_in_stock === 0) {
      return;
    }

    busy = true;
    button.setAttribute("aria-disabled", "true");
    message.textContent = "Checking mock cart availability…";
    const line = { productId, variantId: selectedVariant.id, quantity: selectedQuantity.value };
    try {
      const { addMockCartLine } = await import("../services/mock-cart-handoff.js");
      const error = await addMockCartLine(line);
      if (error) {
        message.textContent = error;
        return;
      }

      window.location.assign(import.meta.env.BASE_URL + "src/pages/cart.html");
    } catch {
      message.textContent = "Could not add this item to the mock cart. Please try again.";
    } finally {
      busy = false;
      button.removeAttribute("aria-disabled");
    }
  });

  return (variant) => {
    selectedVariant = variant;
    button.disabled = variant.quantity_in_stock === 0;
    if (!busy) {
      message.textContent = "";
    }
  };
}

function renderVariants(records, productId) {
  const variants = Array.isArray(records) ? records.filter((variant) =>
    variant?.is_active === true &&
    typeof variant.id === "string" && variant.id.trim() &&
    Number.isInteger(variant.volume_ml) && variant.volume_ml > 0 &&
    typeof variant.price === "string" && /^\d+\.\d{2}$/.test(variant.price) &&
    Number.isInteger(variant.quantity_in_stock) && variant.quantity_in_stock >= 0
  ) : [];

  if (variants.length === 0) {
    return;
  }

  const selectForCart = setupMockAdd(productId);
  const fieldset = document.querySelector("[data-details-variants]");
  const choices = fieldset.querySelector(".details-page__choices");
  const price = document.querySelector("[data-details-variant-price] .price > span");
  const availability = document.getElementById("variant-availability");
  const currency = new Intl.NumberFormat("en", {
    style: "currency", currency: "UAH", currencyDisplay: "narrowSymbol",
  });

  // The two approved Golden Reverie options pair the full bottle with a smaller sample.
  const bottle = variants.reduce((largest, variant) =>
    variant.volume_ml > largest.volume_ml ? variant : largest
  );
  for (const variant of variants) {
    const volume = variant.volume_ml + " ml" + (variant === bottle ? "" : " sample");
    const label = document.createElement("label");
    label.className = "details-page__choice";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "perfume-variant";
    input.value = variant.id;
    input.checked = variant === bottle;
    const face = document.createElement("span");
    face.className = "button button--secondary";
    face.textContent = volume;
    label.append(input, face);
    choices.append(label);

    function showSelection() {
      price.textContent = currency.format(variant.price);
      const stock = variant.quantity_in_stock;
      selectedQuantity.reset(stock);
      selectForCart?.(variant);
      availability.textContent = stock === 0
        ? volume + " \u00b7 Out of stock"
        : volume + " \u00b7 In stock (" + stock + ")";
    }

    input.addEventListener("change", showSelection);
    if (input.checked) {
      showSelection();
    }
  }
  fieldset.disabled = false;
  fieldset.hidden = false;
}

async function renderGallery(images, name) {
  const paths = Array.isArray(images) ? images : [];
  const photos = (await Promise.all(paths.map(async (path, index) => {
    if (typeof path !== "string" || !/^aroma\/(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png|webp|avif)$/i.test(path)) {
      return null;
    }

    const image = new Image(560, 560);
    image.className = "details-page__main-image";
    const caption = index === 0 ? "Bottle" : "Photo " + (index + 1);
    image.alt = index === 0 ? name + " perfume bottle" : name + " perfume photo " + (index + 1);
    image.src = import.meta.env.BASE_URL + path;
    try {
      await image.decode();
      return { image, caption };
    } catch {
      return null;
    }
  }))).filter(Boolean);

  if (!photos.length) {
    return;
  }

  const display = document.querySelector("[data-main-image]");
  const thumbnails = document.querySelector("[data-gallery-thumbnails]");
  const buttons = photos.map(({ image, caption }, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "details-page__thumbnail-button";
    button.setAttribute("aria-pressed", "false");

    const thumbnail = image.cloneNode();
    thumbnail.className = "details-page__thumbnail";
    thumbnail.width = 96;
    thumbnail.height = 96;
    thumbnail.alt = "";

    const label = document.createElement("span");
    label.textContent = caption;
    button.append(thumbnail, label);
    button.addEventListener("click", () => select(index));
    button.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const step = event.key === "ArrowLeft" ? -1 : 1;
        const next = (index + step + buttons.length) % buttons.length;
        select(next);
        buttons[next].focus();
      }
    });

    item.append(button);
    return button;
  });

  function select(index) {
    display.replaceChildren(photos[index].image);
    buttons.forEach((button, position) => button.setAttribute("aria-pressed", String(position === index)));
  }

  thumbnails.append(...buttons.map((button) => button.parentElement));
  thumbnails.hidden = false;
  select(0);
}

function setupRating(product) {
  const form = document.querySelector("[data-coursework-rating]");
  if (!form) {
    return;
  }
  const rating = form.elements.rating;
  const button = form.querySelector("button");
  const message = form.querySelector("[role=status]");
  let saved = product.coursework_rating ?? "";
  rating.value = saved;
  form.hidden = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const selected = Number(rating.value);
    rating.disabled = button.disabled = true;
    message.textContent = "Rating: " + selected + " / 5. Saving...";
    try {
      await api.patch("/aroma_products/" + encodeURIComponent(product.id), {
        coursework_rating: selected,
      });
      saved = selected;
      message.textContent = "Saved rating: " + saved + " / 5.";
    } catch {
      rating.value = saved;
      message.textContent = saved
        ? "Could not save. Restored " + saved + " / 5."
        : "Could not save. Your rating was cleared.";
    } finally {
      rating.disabled = button.disabled = false;
    }
  });
}

function showProduct(product) {
  setupRating(product);
  writeText("#perfume-name", product.name, "Perfume");
  const name = document.getElementById("perfume-name").textContent;
  writeText("[data-details-breadcrumb]", name);
  writeText("[data-details-brand]", product.brand, "Brand unavailable");
  writeText("[data-details-description]", product.description, "Product description unavailable.");
  for (const key of ["top", "heart", "base"]) {
    writeText('[data-details-note="' + key + '"]', product.notes?.[key], "Unavailable");
  }

  renderGallery(product.images, name);

  for (const card of document.querySelectorAll("[data-preview-perfume]")) {
    card.hidden = card.dataset.previewPerfume === product.id;
  }
  renderVariants(product.variants, product.id);
  content.hidden = false;
  status.textContent = name + " loaded.";
  status.classList.add("details-page__status--announced");
}

async function loadProduct() {
  if (!id) {
    status.textContent = "No perfume selected. Choose a perfume from Home or Catalog.";
    return;
  }

  const notFound = "Perfume not found. Check the link or choose another perfume.";
  if (id.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    status.textContent = notFound;
    return;
  }

  try {
    const product = await new ItemService().findMockPerfume(id);
    if (product) {
      showProduct(product);
      return product;
    } else {
      status.textContent = notFound;
    }
  } catch {
    status.textContent = "Could not load perfume details. Check that the mock API is running and reload the page.";
  }
}

export const loadedProduct = loadProduct();
