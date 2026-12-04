import messages from "../../i18n/en.json";
import { ItemService } from "../services/item-service.js";

const service = new ItemService();
const grid = document.querySelector("[data-featured-grid]");
const status = document.querySelector("[data-featured-status]");
const retry = document.querySelector("[data-featured-retry]");
const template = document.querySelector("#featured-product-card");
const baseUrl = import.meta.env.BASE_URL;
const limit = 4;
const currency = new Intl.NumberFormat("en", {
  style: "currency", currency: "UAH", currencyDisplay: "narrowSymbol",
});
const responsiveImages = new Set([
  "aroma/home/golden-reverie.jpg",
  "aroma/home/rose-veil.jpg",
  "aroma/home/midnight-oud.jpg",
  "aroma/home/neroli-bloom.jpg",
]);

function translate(key, values) {
  return messages[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
}

async function loadImage(product) {
  for (const path of Array.isArray(product.images) ? product.images : []) {
    if (typeof path !== "string" || !/^aroma\/(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png|webp|avif)$/i.test(path)) {
      continue;
    }
    const image = new Image(300, 300);
    image.className = "product-card__image";
    image.alt = translate("productCard.imageAlt", { name: product.name });
    image.src = baseUrl + path;
    if (responsiveImages.has(path)) {
      image.sizes = "(min-width: 1280px) 282px, (min-width: 768px) min(588px, calc(50vw - 28px)), calc(100vw - 32px)";
      image.srcset = [360, 720, 1024]
        .map((width) => baseUrl + path.replace(/\.jpg$/, `-${width}.webp`) + ` ${width}w`)
        .join(", ");
    }
    try {
      await image.decode();
    } catch {
      if (!image.srcset) {
        continue;
      }
      image.removeAttribute("srcset");
      try {
        await image.decode();
      } catch {
        continue;
      }
    }
    return image;
  }
  return null;
}

async function selectFeatured() {
  const pictured = [];
  const unpictured = [];
  const products = (await service.listMockPerfumes()).filter((product) =>
      typeof product?.id === "string" && product.id.length <= 100 &&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.id) &&
      typeof product.name === "string" && product.name.trim()
  );
  for (const product of products) {
    const image = await loadImage(product);
    if (image) {
      pictured.push({ product, image });
    } else if (unpictured.length < limit) {
      unpictured.push({ product });
    }
    if (pictured.length === limit) {
      break;
    }
  }
  return pictured.concat(unpictured).slice(0, limit);
}

function createCard({ product, image }) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const available = variants.filter((variant) =>
    variant?.is_active === true &&
    Number.isInteger(variant.volume_ml) && variant.volume_ml > 0 &&
    Number.isInteger(variant.quantity_in_stock) && variant.quantity_in_stock > 0 &&
    typeof variant.price === "string" && /^\d+\.\d{2}$/.test(variant.price)
  ).sort((a, b) => a.volume_ml - b.volume_ml);
  const preferred = available.find(({ volume_ml }) => volume_ml === 50) ?? available[0];
  const card = template.content.firstElementChild.cloneNode(true);
  card.dataset.productId = product.id;
  card.querySelector(".product-card__name").textContent = product.name;
  const brand = card.querySelector(".product-card__brand");
  brand.textContent = product.brand ?? "";
  if (!brand.textContent.trim()) {
    brand.removeAttribute("itemprop");
  }
  card.querySelector(".product-card__volumes").textContent = preferred
    ? translate("catalog.millilitres", { volume: preferred.volume_ml })
    : messages["catalog.volumesUnavailable"];
  card.querySelector(".price > span").textContent = preferred
    ? currency.format(preferred.price)
    : messages["catalog.priceUnavailable"];
  const offer = card.querySelector('[itemprop="offers"]');
  if (preferred) {
    offer.querySelector('[itemprop="price"]').content = preferred.price;
  } else {
    offer.remove();
  }

  const link = card.querySelector(".product-card__action");
  const params = new URLSearchParams({ id: product.id });
  link.href = `${link.getAttribute("href")}?${params}`;
  link.setAttribute("aria-label", translate("productCard.viewDetailsFor", { name: product.name }));

  if (image) {
    image.setAttribute("itemprop", "image");
    card.querySelector(".product-card__image").replaceWith(image);
  }
  return card;
}

async function loadFeatured() {
  status.hidden = false;
  status.textContent = messages["home.featured.loading"];
  if (retry.contains(document.activeElement)) {
    status.focus();
  }
  retry.hidden = true;
  grid.setAttribute("aria-busy", "true");
  try {
    const featured = await selectFeatured();
    grid.replaceChildren(...featured.map(createCard));
    status.textContent = featured.length ? "" : messages["home.featured.empty"];
    status.hidden = featured.length > 0;
  } catch {
    status.textContent = messages["catalog.error"];
    retry.hidden = false;
  } finally {
    grid.setAttribute("aria-busy", "false");
  }
}

retry.querySelector("button").addEventListener("click", loadFeatured);
loadFeatured();
