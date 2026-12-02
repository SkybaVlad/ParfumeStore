import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import ejs from "ejs";
import { defineConfig, normalizePath } from "vite";
import { OrderHistoryDisplayAdapter } from "./src/js/services/order-history-display-adapter.js";

const pages = [
  "components", "cart", "catalog", "checkout", "compare",
  "details", "profile", "register", "signin", "admin/products", "admin/orders", "admin/discounts", "admin/reports",
];

const entries = ["index.html", ...pages.map((page) => `src/pages/${page}.html`)]
  .map((page) => fileURLToPath(new URL(page, import.meta.url)));
const entryPaths = new Set(entries.map(normalizePath));
const productEntries = new Set([
  normalizePath(entries[0]),
  normalizePath(fileURLToPath(new URL("./src/pages/compare.html", import.meta.url))),
]);
const productFixtures = new URL("./api/db.json", import.meta.url);
const publicAssets = new URL("./public/", import.meta.url);
const hasPublicAsset = (path) => existsSync(new URL(path, publicAssets));
const englishDictionary = new URL("./src/i18n/en.json", import.meta.url);
const partials = fileURLToPath(new URL("./src/templates/partials", import.meta.url));
const partialPath = normalizePath(partials);

const profilePage = normalizePath(fileURLToPath(new URL("./src/pages/profile.html", import.meta.url)));
const profileOrdersFile = fileURLToPath(new URL("./src/templates/fixtures/profile-orders.json", import.meta.url));
const profileOrderExampleFile = fileURLToPath(new URL("./src/templates/fixtures/profile-order-list-example.json", import.meta.url));

const profileOrderDetailFiles = new Map([
  ["9007199254741094", fileURLToPath(new URL("./src/templates/fixtures/profile-order-detail-example.json", import.meta.url))],
  ["9007199254741093", fileURLToPath(new URL("./src/templates/fixtures/profile-order-second-detail-example.json", import.meta.url))],
]);

export function readProfileOrderDetail(orderId, readFixture = readFileSync) {
  const filename = profileOrderDetailFiles.get(orderId);
  if (!filename) {
    return null;
  }
  try {
    const detail = OrderHistoryDisplayAdapter.fromDetail(JSON.parse(readFixture(filename, "utf8")));
    return detail.order_id === orderId ? detail : null;
  } catch {
    return null;
  }
}

function readProfileOrderExamples() {
  const response = JSON.parse(readFileSync(profileOrderExampleFile, "utf8"));
  return OrderHistoryDisplayAdapter.fromList(response).orders.map((order) => ({
    id: order.order_id,
    date: order.display.placed_at,
    datetime: order.placed_at,
    status: order.order_status[0].toUpperCase() + order.order_status.slice(1),
    items: order.items.map(({ product_name_at_purchase, volume_ml_at_purchase }) => ({
      name: product_name_at_purchase, volumeMl: volume_ml_at_purchase,
    })),
    displayTotal: order.totals.display.total_order_price,
    exampleDetail: readProfileOrderDetail(order.order_id),
  }));
}

const productionBuildGuard = {
  name: "aroma-production-build-guard",
  config(config, { command, isPreview }) {
    if (config.base === undefined && (command === "build" || isPreview)) {
      return { base: "/ParfumeStore/" };
    }
  },
  configResolved(config) {
    if (config.command === "build" && !config.isProduction) {
      throw new Error("AROMA build requires NODE_ENV=production. Unset NODE_ENV or set it to production before running vite build.");
    }
  },
};

const ejsPartials = {
  name: "aroma-ejs-partials",
  configureServer(server) {
    server.watcher.add(partials);
  },
  handleHotUpdate({ file, server }) {
    const changedPath = normalizePath(file);
    if ([profileOrdersFile, profileOrderExampleFile, ...profileOrderDetailFiles.values()].some((path) => normalizePath(path) === changedPath) ||
        (changedPath.startsWith(`${partialPath}/`) && file.endsWith(".ejs"))) {
      server.ws.send({ type: "full-reload", path: "*" });
      return [];
    }
  },
  transformIndexHtml: {
    order: "pre",
    handler(html, { filename, server }) {
      const entry = normalizePath(filename);
      if (entryPaths.has(entry)) {
        const dictionary = JSON.parse(readFileSync(englishDictionary, "utf8"));
        const t = (key, values = {}) => dictionary[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
        const products = productEntries.has(entry)
          ? JSON.parse(readFileSync(productFixtures, "utf8")).aroma_products
          : undefined;
        const data = { t, products, hasPublicAsset, devServer: Boolean(server) };
        if (server && entry === profilePage) {
          data.profileOrders = JSON.parse(readFileSync(profileOrdersFile, "utf8"));
          data.profileOrderExamples = readProfileOrderExamples();
        }
        return ejs.render(html, data, { filename, views: [partials] });
      }
    },
  },
};

export default defineConfig({
  plugins: [productionBuildGuard, ejsPartials],
  server: { port: 5173, open: true },
  preview: { port: 4173 },
  appType: "mpa",
  css: {
    preprocessorOptions: {
      scss: { api: "modern" },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: true,
    rollupOptions: {
      input: entries,
      output: { sourcemapExcludeSources: true },
    },
  },
});
