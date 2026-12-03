import messages from "../../i18n/en.json";
import { compareStorageKey, readCompareSelection, saveCompareSelection } from "../core/compare-selection.js";
import { ItemService } from "../services/item-service.js";

const service = new ItemService();
const baseUrl = import.meta.env.BASE_URL;
const countLabel = document.querySelector("[data-compare-count]");
const status = document.querySelector("[data-compare-status]");
const retry = document.querySelector("[data-compare-retry]");
const table = document.querySelector("[data-compare-table]");
const slots = [...document.querySelectorAll("[data-compare-slot]")];
const currency = new Intl.NumberFormat("en", {
  style: "currency", currency: "UAH", currencyDisplay: "narrowSymbol",
});
let requestId = 0;

function t(key, values = {}) {
  return messages[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
}

function describe(product) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const available = variants.filter((variant) =>
    variant?.is_active === true && Number.isInteger(variant.quantity_in_stock)
    && variant.quantity_in_stock > 0 && Number.isInteger(variant.volume_ml)
    && variant.volume_ml > 0).sort((a, b) => a.volume_ml - b.volume_ml);
  const preferred = available.find(({ volume_ml }) => volume_ml === 50) ?? available[0];
  const volume = (ml) => t("catalog.millilitres", { volume: ml });
  const volumes = [...new Set(available.map(({ volume_ml }) => volume_ml))].map(volume).join(", ");
  const price = typeof preferred?.price === "string" && /^\d+\.\d{2}$/.test(preferred.price)
    ? t("catalog.variantPrice", { price: currency.format(preferred.price), volume: volume(preferred.volume_ml) })
    : undefined;

  return {
    "catalog.brand": product.brand,
    "compare.price": price,
    "compare.rating": product.rating,
    "compare.topNotes": product.notes?.top,
    "compare.heartNotes": product.notes?.heart,
    "compare.baseNotes": product.notes?.base,
    "compare.availableVolumes": volumes,
  };
}

function renderSlot(slot, id, item, name) {
  const media = slot.querySelector(".compare-page__media");
  media.querySelector("picture")?.remove();
  slot.hidden = !id;
  if (!id) {
    return;
  }
  slot.dataset.productId = id;
  const { product, attributes } = item ?? {};
  slot.querySelector(".compare-page__name").textContent = name;
  slot.querySelector(".compare-page__summary").textContent =
    [product?.concentration, attributes?.["compare.availableVolumes"]].filter(Boolean).join(" · ");
  slot.querySelector("a").setAttribute("aria-label", t("compare.changePerfumeFor", { name }));
  slot.querySelector("button").setAttribute("aria-label", t("compare.removePerfume", { name }));

  const paths = Array.isArray(product?.images) ? product.images : [];
  const path = paths.find((value) => typeof value === "string"
    && /^aroma\/(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png|webp|avif)$/i.test(value));
  if (!path) {
    return;
  }
  const picture = document.createElement("picture");
  if (/^aroma\/home\/(?:golden-reverie|rose-veil|midnight-oud|neroli-bloom)\.jpg$/.test(path)) {
    const source = document.createElement("source");
    source.type = "image/webp";
    source.srcset = [360, 720, 1024]
      .map((width) => baseUrl + path.replace(/\.jpg$/, `-${width}.webp`) + ` ${width}w`).join(", ");
    source.sizes = "(min-width: 1280px) 435px, (min-width: 768px) calc(40vw - 28.8px), calc((100vw - 48px) / 2)";
    picture.append(source);
  }
  const image = document.createElement("img");
  image.className = "compare-page__image";
  image.width = 435;
  image.height = 360;
  image.alt = t("productCard.imageAlt", { name });
  image.addEventListener("error", () => { picture.hidden = true; });
  picture.append(image);
  image.src = baseUrl + path;
  media.prepend(picture);
}

function renderTable(items) {
  for (const [index, { product, attributes }] of items.entries()) {
    const header = table.querySelectorAll("thead th")[index + 1];
    header.textContent = product.name;
    for (const row of table.querySelectorAll("[data-compare-attribute]")) {
      const value = attributes[row.dataset.compareAttribute];
      row.cells[index + 1].textContent = value === undefined || value === null || value === ""
        ? t("compare.unavailable") : value;
    }
    const link = table.querySelectorAll(".compare-page__details")[index];
    link.href = `./details.html?id=${encodeURIComponent(product.id)}`;
    link.setAttribute("aria-label", t("productCard.viewDetailsFor", { name: product.name }));
  }
  table.hidden = false;
}

async function loadComparison() {
  const request = ++requestId;
  const selection = readCompareSelection();
  const count = selection.filter(Boolean).length;
  countLabel.textContent = t(count === 1 ? "compare.selectionOne" : "compare.selectionCount", { count });
  status.textContent = t(count ? "compare.loading" : "compare.empty");
  retry.hidden = true;
  table.hidden = true;
  slots.forEach((slot, index) => renderSlot(slot, selection[index], null, t("compare.loading")));
  if (!count) {
    return;
  }

  const results = await Promise.allSettled(selection.map((id) => id ? service.findMockPerfume(id) : null));
  if (request !== requestId) {
    return;
  }
  const items = results.map(({ value }) => value ? { product: value, attributes: describe(value) } : null);
  slots.forEach((slot, index) => {
    const name = results[index].status === "rejected" ? t("compare.unavailable") : t("compare.missing");
    renderSlot(slot, selection[index], items[index], items[index]?.product.name ?? name);
  });
  const failed = results.some(({ status }) => status === "rejected");
  retry.hidden = !failed;
  if (items.every(Boolean)) {
    status.textContent = "";
    renderTable(items);
  } else {
    status.textContent = t(failed ? "compare.loadError" : "compare.empty");
  }
}

for (const [index, slot] of slots.entries()) {
  slot.querySelector("button").addEventListener("click", () => {
    const selection = readCompareSelection();
    if (selection[index] !== slot.dataset.productId) {
      loadComparison();
      return;
    }
    selection[index] = null;
    if (saveCompareSelection(selection)) {
      loadComparison();
    } else {
      status.textContent = t("compare.storageError");
    }
  });
}
retry.querySelector("button").addEventListener("click", loadComparison);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    loadComparison();
  }
});
window.addEventListener("storage", (event) => {
  if (event.key === compareStorageKey || event.key === null) {
    loadComparison();
  }
});
loadComparison();
