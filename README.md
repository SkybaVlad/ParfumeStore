# AROMA Store

AROMA is a perfume storefront with an Admin Products page for Web Development Labs 2–4. It uses HTML and EJS templates, vanilla JavaScript ES modules, Sass (SCSS), Vite, and Axios. JSON Server provides the local REST API. ESLint checks JavaScript, and `concurrently` runs both development processes.

## Run locally

From the repository root, install dependencies and start both services:

```sh
npm --prefix frontend ci
npm --prefix frontend run dev:vite
```

Vite serves the storefront at `http://localhost:5173`. JSON Server watches [frontend/api/db.json](frontend/api/db.json) on `http://localhost:5174`. To start them separately, run `cd frontend` in both terminals, then run `npx vite` in one and `npx json-server --watch api/db.json --port 5174` in the other.

To preview the production build locally, run `npm --prefix frontend run build:vite` and `npm --prefix frontend run preview:vite`, then open `http://localhost:4173/ParfumeStore/` with JSON Server running in a separate terminal.

## Project structure

| Path | Contents |
| --- | --- |
| [frontend/index.html](frontend/index.html) and [frontend/src/pages/](frontend/src/pages/) | Storefront and admin page entries |
| [frontend/src/templates/](frontend/src/templates/) and [frontend/src/i18n/](frontend/src/i18n/) | Shared EJS partials, fixtures, and English UI strings |
| [frontend/src/js/](frontend/src/js/) | Browser modules, page controllers, and API services |
| [frontend/src/styles/](frontend/src/styles/) and [frontend/public/](frontend/public/) | SCSS source and static assets |
| [frontend/vite.config.js](frontend/vite.config.js) | Multi-page build and EJS integration. Production output goes to `frontend/dist/`. |

The [official assignments](https://github.com/SkybaVlad/ParfumeStore/tree/f99785158626a947464bfceca8a25206efa5a451/sources) and [Figma reference](https://github.com/SkybaVlad/ParfumeStore/blob/f99785158626a947464bfceca8a25206efa5a451/design/FIGMA_SOURCE_2026-11-25.md) are linked at the revision that contains them.

## API data

The JSON Server database contains two top-level arrays, each exposed as a REST collection:

| Collection | Record shape and use |
| --- | --- |
| `aroma_products` | Perfume `id`, `name`, `brand`, `images`, `description`, `notes` (`top`, `heart`, `base`), `variants`, and optional `coursework_rating`. Each variant has an `id`, `sku`, `volume_ml`, decimal-string `price`, `quantity_in_stock`, `is_active`, and `version`. Admin Products reads, creates, edits, and deletes records in this collection. |
| `registration_requests` | An initially empty array of registration requests. The form posts `full_name` and `email`, and JSON Server assigns the `id`. |

## Implemented coursework features

### Lab 2 · HTML and semantics

- **Mandatory** — Semantic page structure and English navigation, labeled forms, an Admin inventory table, and responsive product and hero images.
- **Additional** — Shared EJS header, footer, and product card. Home’s featured product card template includes Schema.org Product and Offer microdata.
- **Bonus** — An English dictionary and `data-i18n` attributes for UI text and translatable attributes.

### Lab 3 · SCSS and responsive layout

- **Mandatory** — BEM and SCSS partials grouped into `abstracts`, `base`, `components`, `layout`, `pages`, and `themes`, loaded by [frontend/src/styles/main.scss](frontend/src/styles/main.scss). Shared styles use variables, grid, flex, container and typography mixins, and the `rem()` and `tracking()` functions. Mobile-first styles add responsive rules at 768 px and 1280 px. Home and Catalog use WebP images with `srcset`.
- **Additional** — Spacing and visibility utilities, print styles, color transitions, and `appear`, `fade`, and `slide` keyframes. Motion utilities respect the reduced-motion preference.
- **Bonus** — Custom `container`, `row`, and `col` mixins provide configurable gutters, column counts, and column spans.

### Lab 4 · JavaScript and REST API

- **Mandatory** — Shared Axios client in [frontend/src/js/api/http.js](frontend/src/js/api/http.js), with `ItemService`, `ListView`, and `Paginator` supporting Catalog. Catalog searches by product name or brand, filters by brand, volume, and price range, sorts by price, and paginates results. Validated registration submits a request to JSON Server. The validated Admin Products form supports product CRUD.
- **Additional** — A 30-second in-memory Catalog cache, loading and error states with retry, and hash routes for `#/list` and `#/item/<id>`. Search, filters, sort, and page are stored in URL query parameters for reload and browser history navigation.
- **Bonus** — The Details coursework rating displays the selected value while its `PATCH` is pending. If the request fails, the form restores the previous saved value and shows an error.

## GitHub Pages

[AROMA Store static preview](https://skybavlad.github.io/ParfumeStore/)

GitHub Pages serves the static preview under `/ParfumeStore/`. Run the frontend locally with JSON Server for live catalog, product details and comparison data, registration requests, saved ratings, and Admin product management.

## Verification

| Check | Observed result |
| --- | --- |
| `npm --prefix frontend run lint` | Passed with no warnings or errors. |
| `npm --prefix frontend run build:vite` | Passed with Vite 5.4.21. The minified CSS bundle is **37.93 kB** (37,930 bytes), or **7.40 kB gzip**. The verification build used a temporary output directory. |
