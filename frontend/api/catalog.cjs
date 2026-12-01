function availableVariants(product) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  return variants.filter((variant) =>
    variant?.is_active === true &&
    Number.isInteger(variant.volume_ml) && variant.volume_ml > 0 &&
    Number.isInteger(variant.quantity_in_stock) && variant.quantity_in_stock > 0 &&
    typeof variant.price === "string" && /^\d+\.\d{2}$/.test(variant.price)
  );
}

function comparePrice(a, b, direction) {
  if (!a.preferred || !b.preferred) {
    return Number(!a.preferred) - Number(!b.preferred);
  }
  return direction * (Number(a.preferred.price) - Number(b.preferred.price));
}

module.exports = (req, res, next) => {
  if (req.method !== "GET" || req.path !== "/aroma_catalog") {
    return next();
  }

  const pageSize = 12;
  const read = (key) => typeof req.query[key] === "string" ? req.query[key] : "";
  const parsedPage = Number(read("page"));
  const requestedPage = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const products = req.app.db.get("aroma_products").value();
  const results = filterCatalog(products, {
    query: read("query"), brand: read("brand"), volume: read("volume"), priceRange: read("priceRange"),
  });
  const sort = read("sort");
  if (sort === "price-asc" || sort === "price-desc") {
    results.sort((a, b) => comparePrice(a, b, sort === "price-asc" ? 1 : -1));
  }

  const total = results.length;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
  const offset = (page - 1) * pageSize;
  return res.json({
    items: results.slice(offset, offset + pageSize).map(({ product, preferred, volumes }) => ({
      product: { id: product.id, name: product.name, brand: product.brand, images: product.images },
      preferred,
      volumes,
    })),
    total,
    page,
    pageSize,
    brands: [...new Set(products.map(({ brand }) => brand))].sort(),
    volumes: catalogVolumes(products.flatMap(availableVariants)),
  });
};

function catalogVolumes(variants) {
  return [...new Set(variants.map(({ volume_ml }) => volume_ml))].sort((a, b) => a - b);
}

function filterCatalog(products, { query = "", brand = "", volume = "", priceRange = "" } = {}) {
  const search = query.trim().toLowerCase();
  const [lower = "0", upper = "plus"] = priceRange ? priceRange.split("-") : [];
  const minimum = Number(lower);
  const maximum = upper === "plus" ? Infinity : Number(upper);

  return products.flatMap((product) => {
    if ((brand && product.brand !== brand) ||
        ![product.name, product.brand].some((value) => value.toLowerCase().includes(search))) {
      return [];
    }

    const variants = availableVariants(product);
    const matches = variants.filter(({ volume_ml, price }) =>
      (!volume || volume_ml === Number(volume)) &&
      Number(price) >= minimum && Number(price) < maximum
    );
    if (matches.length === 0 && (volume || priceRange)) {
      return [];
    }

    const preferred = matches.find(({ volume_ml }) => volume_ml === 50)
      ?? matches.reduce((smallest, variant) =>
        !smallest || variant.volume_ml < smallest.volume_ml ? variant : smallest, null);
    return [{ product, preferred, volumes: catalogVolumes(variants) }];
  });
}
