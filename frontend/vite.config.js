import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const pages = [
  "index", "cart", "catalog", "checkout", "compare",
  "details", "profile", "register", "signin",
];

export default defineConfig({
  server: { port: 5173, open: true },
  preview: { port: 4173 },
  appType: "mpa",
  build: {
    outDir: "dist",
    sourcemap: true,
    rollupOptions: {
      input: ["index.html", ...pages.map((page) => `src/pages/${page}.html`)]
        .map((page) => fileURLToPath(new URL(page, import.meta.url))),
    },
  },
});
