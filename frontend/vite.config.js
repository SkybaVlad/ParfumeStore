import { fileURLToPath } from "node:url";
import ejs from "ejs";
import { defineConfig, normalizePath } from "vite";

const pages = [
  "index", "components", "cart", "catalog", "checkout", "compare",
  "details", "profile", "register", "signin",
];

const entries = ["index.html", ...pages.map((page) => `src/pages/${page}.html`)]
  .map((page) => fileURLToPath(new URL(page, import.meta.url)));
const entryPaths = new Set(entries.map(normalizePath));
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
      if (entryPaths.has(normalizePath(filename))) {
        return ejs.render(html, {}, { filename, views: [partials] });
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
