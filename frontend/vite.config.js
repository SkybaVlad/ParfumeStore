import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import ejs from "ejs";
import { defineConfig, normalizePath } from "vite";

const pages = [
  "components", "cart", "catalog", "checkout", "compare",
  "details", "profile", "register", "signin",
];

const entries = ["index.html", ...pages.map((page) => `src/pages/${page}.html`)]
  .map((page) => fileURLToPath(new URL(page, import.meta.url)));
const entryPaths = new Set(entries.map(normalizePath));
const homeEntry = normalizePath(entries[0]);
const productFixtures = new URL("./api/db.json", import.meta.url);
const englishDictionary = new URL("./src/i18n/en.json", import.meta.url);
const partials = fileURLToPath(new URL("./src/templates/partials", import.meta.url));
const partialPath = normalizePath(partials);

const ejsPartials = {
  name: "aroma-ejs-partials",
  configureServer(server) {
    server.watcher.add(partials);
  },
  handleHotUpdate({ file, server }) {
    if (normalizePath(file).startsWith(`${partialPath}/`) && file.endsWith(".ejs")) {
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
        const products = entry === homeEntry
          ? JSON.parse(readFileSync(productFixtures, "utf8")).aroma_products
          : undefined;
        return ejs.render(html, { t, products }, { filename, views: [partials] });
      }
    },
  },
};

export default defineConfig({
  plugins: [ejsPartials],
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
    rollupOptions: { input: entries },
  },
});
