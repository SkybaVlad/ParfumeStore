import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import ejs from "ejs";
import { defineConfig, normalizePath } from "vite";

const pages = [
  "cart", "catalog", "checkout", "compare",
  "details", "profile", "register", "signin", "admin/products", "admin/orders", "admin/discounts", "admin/reports",
];

const entries = ["index.html", ...pages.map((page) => `src/pages/${page}.html`)]
  .map((page) => fileURLToPath(new URL(page, import.meta.url)));
const entryPaths = new Set(entries.map(normalizePath));
const englishDictionary = new URL("./src/i18n/en.json", import.meta.url);
const partials = fileURLToPath(new URL("./src/templates/partials", import.meta.url));
const partialPath = normalizePath(partials);

const profilePage = normalizePath(fileURLToPath(new URL("./src/pages/profile.html", import.meta.url)));
const profileOrdersFile = fileURLToPath(new URL("./src/templates/fixtures/profile-orders.json", import.meta.url));
const deploymentBase = {
  name: "aroma-deployment-base",
  config(config, { command, isPreview }) {
    if (config.base === undefined && (command === "build" || isPreview)) {
      return { base: "/ParfumeStore/" };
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
    if (normalizePath(profileOrdersFile) === changedPath ||
        (changedPath.startsWith(`${partialPath}/`) && file.endsWith(".ejs"))) {
      server.ws.send({ type: "full-reload", path: "*" });
      return [];
    }
  },
  transformIndexHtml: {
    order: "pre",
    handler(html, { filename }) {
      const entry = normalizePath(filename);
      if (entryPaths.has(entry)) {
        const dictionary = JSON.parse(readFileSync(englishDictionary, "utf8"));
        const t = (key, values = {}) => dictionary[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
        const data = { t };
        if (entry === profilePage) {
          data.profileOrders = JSON.parse(readFileSync(profileOrdersFile, "utf8"));
        }
        return ejs.render(html, data, { filename, views: [partials] });
      }
    },
  },
};

export default defineConfig({
  plugins: [deploymentBase, ejsPartials],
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
