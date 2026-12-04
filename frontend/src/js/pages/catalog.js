import messages from "../../i18n/en.json";
import { compareStorageKey, readCompareSelection, saveCompareSelection } from "../core/compare-selection.js";
import { HashRouter } from "../core/hash-router.js";
import { ItemService } from "../services/item-service.js";

const service = new ItemService();
const search = document.getElementById("catalog-search");
const brand = document.getElementById("catalog-brand");
const volume = document.getElementById("catalog-volume");
const priceRange = document.getElementById("catalog-price");
const sort = document.getElementById("catalog-sort");
const status = document.querySelector("[data-catalog-status]");
const retry = document.querySelector("[data-catalog-retry]");
const baseUrl = import.meta.env.BASE_URL;
const currency = new Intl.NumberFormat("en", {
  style: "currency", currency: "UAH", currencyDisplay: "narrowSymbol",
});

const responsiveImages = new Set(["golden-reverie", "rose-veil", "midnight-oud", "neroli-bloom"]
  .map((name) => `aroma/home/${name}.jpg`));

function t(key, values = {}) {
  return messages[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
}

function formatVolume(volumeMl) {
  return t("catalog.millilitres", { volume: volumeMl });
}

class ListView {
  constructor(grid, template) {
    this.grid = grid;
    this.template = template;
  }

  createCard({ product, preferred, volumes }) {
    const card = this.template.content.firstElementChild.cloneNode(true);
    card.dataset.productId = product.id;
    card.querySelector(".product-card__name").textContent = product.name;
    const brandName = card.querySelector(".product-card__brand");
    brandName.textContent = product.brand;
    if (!brandName.textContent.trim()) {
      brandName.removeAttribute("itemprop");
    }
    card.querySelector(".product-card__volumes").textContent = volumes.length
      ? volumes.map(formatVolume).join(" · ") : t("catalog.volumesUnavailable");
    card.querySelector(".price > span").textContent = preferred
      ? t("catalog.variantPrice", {
        price: currency.format(preferred.price), volume: formatVolume(preferred.volume_ml),
      }) : t("catalog.priceUnavailable");
    const offer = card.querySelector('[itemprop="offers"]');
    if (preferred) {
      offer.querySelector('[itemprop="price"]').content = preferred.price;
    } else {
      offer.remove();
    }
    const compare = card.querySelector(".product-card__compare");
    compare.setAttribute("aria-label", t("compare.addPerfume", { name: product.name }));
    compare.addEventListener("click", () => selectForComparison(product.id));

    const link = card.querySelector(".product-card__action");
    link.href = `#/item/${encodeURIComponent(product.id)}`;
    link.setAttribute("aria-label", t("productCard.viewDetailsFor", { name: product.name }));

    const path = product.images?.[0];
    if (typeof path === "string" && /^aroma\/(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png|webp|avif)$/i.test(path)) {
      const placeholder = card.querySelector(".product-card__image");
      const image = new Image(300, 300);
      image.className = "product-card__image";
      image.setAttribute("itemprop", "image");
      image.alt = t("productCard.imageAlt", { name: product.name });
      image.loading = "lazy";
      let placeholderReplacement = image;
      if (responsiveImages.has(path)) {
        const picture = document.createElement("picture");
        const source = document.createElement("source");
        source.type = "image/webp";
        source.srcset = [360, 720, 1024]
          .map((width) => baseUrl + path.replace(/\.jpg$/, `-${width}.webp`) + ` ${width}w`).join(", ");
        source.sizes = "(min-width: 1280px) 282px, (min-width: 768px) min(588px, calc((100vw - 56px) / 2)), calc(100vw - 32px)";
        picture.append(source, image);
        placeholderReplacement = picture;
      }
      image.addEventListener("error", () => placeholderReplacement.replaceWith(placeholder), { once: true });
      image.src = baseUrl + path;
      placeholder.replaceWith(placeholderReplacement);
    }
    return card;
  }

  render(results) {
    this.grid.replaceChildren(...results.map((result) => this.createCard(result)));
    refreshCompareControls();
  }
}

class Paginator {
  constructor(nav, onPageChange) {
    [this.previous, this.next] = nav.querySelectorAll("button");
    this.indicator = nav.querySelector("[aria-current='page']");
    this.number = this.indicator.firstElementChild;
    this.previous.addEventListener("click", () => onPageChange(this.page - 1));
    this.next.addEventListener("click", () => onPageChange(this.page + 1));
  }

  render(page, totalPages, loading = false) {
    this.page = page;
    this.previous.disabled = loading || page <= 1;
    this.next.disabled = loading || page >= totalPages;
    this.number.textContent = page;
    this.indicator.setAttribute("aria-label", t("catalog.pageOf", { page, totalPages }));
  }
}

const grid = document.querySelector("[data-catalog-grid]");
const compareStatus = document.querySelector("[data-compare-status]");
if (replacementSlot() !== -1) {
  compareStatus.textContent = t("compare.chooseReplacement");
}
const view = new ListView(grid, document.getElementById("catalog-product-card"));
const paginator = new Paginator(document.querySelector(".catalog-page__pagination"), (page) => {
  clearTimeout(searchTimer);
  const query = search.value.trim();
  navigate({ ...state, query, page: query === state.query ? page : 1 });
});
const defaults = { query: "", brand: "", volume: "", priceRange: "", sort: "featured", page: 1 };
let state;
let searchTimer;
let requestId = 0;
const router = new HashRouter([
  [/^#\/list$/, restoreLocation],
  [/^#\/item\/([^/]+)$/, openDetails],
], restoreLocation);

function openDetails(id) {
  clearTimeout(searchTimer);
  requestId += 1;
  const params = new URLSearchParams({ id });
  // Replace the redirect entry so Back returns directly to the Catalog filters.
  window.location.replace(`./details.html?${params}`);
}

function replacementSlot() {
  const slot = new URLSearchParams(window.location.search).get("replaceCompare");
  return ["1", "2"].indexOf(slot);
}

function refreshCompareControls() {
  const selection = readCompareSelection();
  const replacing = replacementSlot() !== -1;
  const count = selection.filter(Boolean).length;
  for (const card of grid.children) {
    const button = card.querySelector(".product-card__compare");
    const selected = selection.includes(card.dataset.productId);
    button.setAttribute("aria-pressed", String(selected));
    button.disabled = selected || (!replacing && count === selection.length);
  }
}

function selectForComparison(id) {
  const selection = readCompareSelection();
  const replacement = replacementSlot();
  const slot = replacement === -1 ? selection.indexOf(null) : replacement;
  if (selection.includes(id) || slot === -1) {
    refreshCompareControls();
    return;
  }
  selection[slot] = id;
  if (!saveCompareSelection(selection)) {
    compareStatus.textContent = t("compare.storageError");
    return;
  }
  compareStatus.textContent = "";
  refreshCompareControls();
  if (replacement !== -1) {
    const url = new URL(window.location.href);
    url.searchParams.delete("replaceCompare");
    router.writeUrl(url, "replaceState");
    window.location.assign("./compare.html");
  }
}

function readLocation() {
  const params = new URLSearchParams(window.location.search);
  const page = Number(params.get("page"));
  const volume = params.get("volume") ?? "";
  return {
    query: params.get("query")?.trim() ?? "",
    brand: params.get("brand") ?? "",
    volume: /^[1-9]\d*$/.test(volume) ? volume : "",
    priceRange: readOption(priceRange, params) ?? defaults.priceRange,
    sort: readOption(sort, params) ?? defaults.sort,
    page: Number.isSafeInteger(page) && page > 0 ? page : defaults.page,
  };
}

function readOption(select, params) {
  const value = params.get(select.name);
  return [...select.options].some((option) => option.value === value) ? value : undefined;
}

function writeLocation(mode) {
  const url = new URL(window.location.href);
  url.hash = "/list";
  for (const [key, value] of Object.entries(state)) {
    url.searchParams.delete(key);
    if (value !== defaults[key]) {
      url.searchParams.set(key, value);
    }
  }
  if (url.href !== window.location.href) {
    router.writeUrl(url, mode);
  }
}

function populateOptions(select, values, selected, format = String) {
  if (selected && !values.some((value) => String(value) === selected)) {
    values = [...values, selected];
  }
  select.replaceChildren(select.options[0], ...values.map((value) => new Option(format(value), value)));
  select.value = selected;
}

async function loadProducts() {
  const id = ++requestId;
  retry.hidden = true;
  grid.setAttribute("aria-busy", "true");
  status.textContent = t("catalog.loading");
  view.render([]);
  paginator.render(1, 1, true);
  try {
    const { items, total, page, pageSize, brands, volumes } = await service.listMockCatalog(state);
    if (id !== requestId) {
      return;
    }
    populateOptions(brand, brands, state.brand);
    populateOptions(volume, volumes, state.volume, formatVolume);
    state = { ...state, page };
    writeLocation("replaceState");
    view.render(items);
    paginator.render(page, Math.max(1, Math.ceil(total / pageSize)));
    status.textContent = total ? t("catalog.resultCount", { count: total }) : t("catalog.empty");
  } catch {
    if (id === requestId) {
      status.textContent = t("catalog.error");
      retry.hidden = false;
    }
  } finally {
    if (id === requestId) {
      grid.setAttribute("aria-busy", "false");
    }
  }
}

function navigate(next) {
  if (Object.keys(defaults).every((key) => state[key] === next[key])) {
    return;
  }
  state = next;
  writeLocation("pushState");
  loadProducts();
}

function restoreLocation() {
  clearTimeout(searchTimer);
  state = readLocation();
  search.value = state.query;
  priceRange.value = state.priceRange;
  sort.value = state.sort;
  for (const select of [brand, volume]) {
    const values = [...select.options].slice(1).map((option) => option.value);
    populateOptions(select, values, state[select.name], select === volume ? formatVolume : String);
  }
  writeLocation("replaceState");
  loadProducts();
}

search.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const query = search.value.trim();
    if (query !== state.query) {
      navigate({ ...state, query, page: 1 });
    }
  }, 250);
});
for (const select of [brand, volume, priceRange, sort]) {
  select.addEventListener("change", () => {
    clearTimeout(searchTimer);
    navigate({ ...state, [select.name]: select.value, query: search.value.trim(), page: 1 });
  });
}
retry.querySelector("button").addEventListener("click", () => {
  search.focus();
  loadProducts();
});
window.addEventListener("pageshow", refreshCompareControls);
window.addEventListener("storage", (event) => {
  if (event.key === compareStorageKey || event.key === null) {
    refreshCompareControls();
  }
});
router.start();
