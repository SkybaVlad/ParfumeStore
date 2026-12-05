import { t } from "../../core/i18n.js";
import { qs } from "../../core/utils.js";
import { ProductsService } from "../../services/admin/products-service.js";
import { initFilters } from "./filters.js";

const pageSize = 6;
const currency = new Intl.NumberFormat("uk-UA", {
  style: "currency", currency: "UAH", currencyDisplay: "narrowSymbol", minimumFractionDigits: 0,
});
const interpolate = (message, values) => message.replace(/\{(\w+)\}/g, (_, key) => values[key]);

function availability(product) {
  if (!product.variants?.length) {
    return "unavailable";
  }
  return product.variants.some((variant) => variant.is_active && variant.quantity_in_stock > 0)
    ? "available" : "soldOut";
}

export function inventoryPage(products, query, page, brandFilter = "", statusFilter = "") {
  const term = query.trim().toLowerCase();
  const matches = products.filter(({ name, brand }) =>
    (!brandFilter || brand === brandFilter) &&
    (name.toLowerCase().includes(term) || brand.toLowerCase().includes(term)))
    .filter((product) => !statusFilter || availability(product) === statusFilter);
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const current = Math.min(pages, Math.max(1, page));
  const offset = (current - 1) * pageSize;
  const items = matches.slice(offset, offset + pageSize);
  return {
    items, current, pages, total: matches.length,
    first: items.length ? offset + 1 : 0,
    last: offset + items.length,
  };
}

export function renderProduct(template, product, messages, base = import.meta.env.BASE_URL) {
  const item = template.content.cloneNode(true);
  qs("[data-product-name]", item).textContent = product.name;
  qs("[data-product-brand]", item).textContent = product.brand;
  const image = qs("[data-product-image]", item);
  const path = product.images?.find((value) => /^aroma\/(?:[\w-]+\/)*[\w.-]+\.(?:webp|jpe?g|png|avif)$/i.test(value));
  if (path) {
    image.addEventListener("error", () => { image.hidden = true; }, { once: true });
    image.src = base + path;
    image.hidden = false;
  }

  const variants = product.variants ?? [];
  const volumes = [...new Set(variants.map(({ volume_ml }) => volume_ml))].sort((a, b) => a - b);
  const prices = variants.map(({ price }) => Number(price));
  const minimum = Math.min(...prices);
  const maximum = Math.max(...prices);
  qs("[data-product-variants]", item).textContent = volumes.length
    ? volumes.join(", ") + " ml" : messages.unavailable;
  let price = messages.unavailable;
  if (prices.length) {
    price = minimum === maximum ? currency.format(minimum) : currency.formatRange(minimum, maximum);
  }
  qs("[data-product-price]", item).textContent = price;
  const badge = qs("[data-product-availability]", item);
  const state = availability(product);
  badge.textContent = messages[state];
  badge.dataset.state = state;

  return item;
}

export async function initProducts(root, service = new ProductsService()) {
  const messages = JSON.parse(root.dataset.messages);
  const status = qs("[data-inventory-status]", root);
  const results = qs("[data-inventory-results]", root);
  const search = qs("#admin-products-search", root);
  const count = qs("[data-inventory-count]", root);
  const brand = qs("[data-inventory-brand]", root);
  const statusFilter = qs("[data-inventory-availability]", root);
  const pagination = qs("[data-inventory-pagination]", root);
  const pages = qs("[data-inventory-pages]", root);
  const previous = qs("[data-inventory-previous] button", root);
  const next = qs("[data-inventory-next] button", root);
  const rows = qs("[data-inventory-rows]", root);
  const cards = qs("[data-inventory-cards]", root);
  const rowTemplate = qs("[data-inventory-row]", root);
  const cardTemplate = qs("[data-inventory-card]", root);

  let products;
  try {
    products = await service.list();
  } catch {
    status.textContent = messages.requestError;
    return;
  }

  let page = 1;
  count.textContent = products.length === 1 ? messages.single
    : interpolate(messages.count, { total: products.length });
  for (const value of [...new Set(products.map((product) => product.brand))].sort()) {
    const option = root.ownerDocument.createElement("option");
    option.value = value;
    option.textContent = value;
    brand.append(option);
  }

  const openEditor = service.create && setupEditor(root, service, () => window.location.reload());

  function productRow(template, product) {
    const row = renderProduct(template, product, messages);
    if (openEditor) {
      const edit = qs(".admin-products__edit", row);
      edit.disabled = false;
      edit.addEventListener("click", () => openEditor(product));
    }
    return row;
  }

  function render() {
    const [selectedBrand, selectedAvailability] = filterValues();
    const view = inventoryPage(products, search.value, page, selectedBrand, selectedAvailability);
    page = view.current;
    rows.replaceChildren(...view.items.map((product) => productRow(rowTemplate, product)));
    cards.replaceChildren(...view.items.map((product) => productRow(cardTemplate, product)));
    results.hidden = view.items.length === 0;
    const focused = root.ownerDocument.activeElement;
    pagination.hidden = view.pages < 2;
    const buttons = Array.from({ length: view.pages > 1 ? view.pages : 0 }, (_, index) => {
      const button = root.ownerDocument.createElement("button");
      const number = index + 1;
      button.type = "button";
      button.className = "button button--secondary";
      button.textContent = String(number);
      if (number === page) {
        button.setAttribute("aria-current", "page");
      }
      button.addEventListener("click", () => {
        page = number;
        render();
      });
      return button;
    });
    const focusedPage = focused?.parentElement === pages;
    pages.replaceChildren(...buttons);
    if (focusedPage) {
      buttons[page - 1]?.focus();
    }
    previous.disabled = page === 1;
    next.disabled = page === view.pages;
    if ((focused === previous && previous.disabled) || (focused === next && next.disabled)) {
      const remaining = focused === previous ? next : previous;
      (remaining.disabled ? search : remaining).focus();
    }
    if (view.total === 0) {
      status.textContent = products.length ? messages.noMatches : messages.empty;
    } else {
      status.textContent = view.total === 1 ? messages.oneResult : interpolate(messages.range, view);
    }
  }

  function filter() {
    page = 1;
    render();
  }
  search.disabled = brand.disabled = statusFilter.disabled = products.length === 0;
  const filterValues = initFilters(root, [brand, statusFilter], filter);
  search.addEventListener("input", filter);
  previous.addEventListener("click", () => {
    page -= 1;
    render();
  });
  next.addEventListener("click", () => {
    page += 1;
    render();
  });
  render();
}

function setupEditor(root, service, refresh) {
  const dialog = qs("[data-product-editor]", root);
  if (!dialog) {
    return null;
  }

  const form = dialog.querySelector("form");
  const variants = form.querySelector("[data-editor-variants]");
  const variantTemplate = form.querySelector("[data-variant-template]");
  const originalVariants = new Map();
  function addVariant(saved) {
    const fieldset = variantTemplate.content.firstElementChild.cloneNode(true);
    const input = (name) => fieldset.querySelector('[name="' + name + '"]');
    input("volume").value = saved?.volume_ml ?? "";
    input("price").value = saved?.price ?? "";
    input("stock").value = saved?.quantity_in_stock ?? "";
    input("active").checked = saved?.is_active ?? true;
    variants.append(fieldset);
    if (saved) {
      originalVariants.set(fieldset, saved);
    }
    return input("volume");
  }
  form.querySelector("[data-variant-add]").addEventListener("click", () => addVariant().focus());
  const remove = form.querySelector("[data-editor-delete]");
  const status = form.querySelector("[role=status]");
  const save = form.querySelector("[type=submit]");
  let product;

  function open(selected) {
    product = selected;
    form.reset();
    form.elements.name.value = product?.name ?? "";
    form.elements.brand.value = product?.brand ?? "";
    form.elements.description.value = product?.description ?? "";
    originalVariants.clear();
    variants.replaceChildren();
    for (const saved of product?.variants ?? []) {
      addVariant(saved);
    }
    if (!variants.children.length) {
      addVariant();
    }
    remove.hidden = !product;
    status.textContent = "";
    dialog.querySelector("h2").textContent = t(product ? "admin.products.editTitle" : "admin.products.addTitle");
    dialog.showModal();
  }

  async function write(request) {
    save.disabled = remove.disabled = true;
    status.textContent = t("admin.products.saving");
    try {
      await request();
      dialog.close();
      refresh();
    } catch {
      status.textContent = t("admin.products.couldNotSaveCheckJson");
    } finally {
      save.disabled = remove.disabled = false;
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const fields = new FormData(form);
    const changes = {
      name: fields.get("name").trim(),
      brand: fields.get("brand").trim(),
      description: fields.get("description").trim(),
    };
    if (!changes.name || !changes.brand) {
      status.textContent = t("admin.products.enterAProductNameAnd");
      return;
    }
    const edits = [...variants.children].map(fieldset => {
      const input = name => fieldset.querySelector('[name="' + name + '"]');
      return {
        id: originalVariants.get(fieldset)?.id ?? "variant-" + crypto.randomUUID(),
        volume_ml: Number(input("volume").value),
        price: Number(input("price").value).toFixed(2),
        quantity_in_stock: Number(input("stock").value),
        is_active: input("active").checked,
      };
    });
    if (new Set(edits.map(item => item.volume_ml)).size !== edits.length) {
      status.textContent = t("admin.products.uniqueVolumes");
      return;
    }
    if (product) {
      void write(() => service.updateVariants(product.id, changes, edits));
      return;
    }
    void write(() => service.create({
      ...changes,
      id: "perfume-" + crypto.randomUUID(),
      images: [],
      variants: edits.map(item => ({ ...item, sku: item.id, version: 1 })),
    }));
  });

  remove.addEventListener("click", () => {
    if (product && window.confirm(t("admin.products.deleteConfirm", { name: product.name }))) {
      void write(() => service.remove(product.id));
    }
  });
  form.querySelector("[data-editor-cancel]").addEventListener("click", () => dialog.close());
  const add = qs(".admin-products__add", root);
  add.disabled = false;
  add.addEventListener("click", () => open());
  return open;
}

const root = globalThis.document?.querySelector("[data-admin-products]");
if (root) {
  void initProducts(root);
}
