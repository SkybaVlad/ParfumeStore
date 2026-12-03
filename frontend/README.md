# AROMA Store frontend

The frontend uses HTML5, SCSS and vanilla JavaScript ES modules. Vite serves
the frontend and builds each HTML entry as a separate page.

## Local development

From this directory, install dependencies and start Vite with the Lab 4 mock API.

```sh
npm ci
npm run dev:vite
```

The storefront runs at http://localhost:5173. Lab 4 requires the local
json-server at http://localhost:5174 for product data and registration.
`dev:vite` starts both processes using `api/db.json` and the catalog middleware.

## Public API settings

Mock mode is the default and uses `http://localhost:5174`. For a local
override, copy `.env.example` to `.env.local` and set `VITE_API_MODE`
(`mock` or `fastapi`) and `VITE_API_BASE_URL`, then restart Vite or
rebuild for preview. Use `mock` for the Lab 4 flows. FastAPI mode uses the
current origin when no URL is set.

Vite includes these public settings in the browser bundle. Keep passwords,
database URLs, and other private settings in the backend environment.

## API settings regression test

```powershell
node --test tests/api-settings.test.js
```

## Home-to-Details browser smoke test

Run from the frontend directory with Node.js 22+ and Chrome, Chromium, or Edge installed.

```sh
node --test tests/home-to-details.smoke.js
```

Set `AROMA_BROWSER_PATH` if the browser is installed outside the standard paths.
The test starts Vite and an in-memory json-server on local ports and runs the
Golden Reverie journey at 360px and 1440px.


## Production build

```sh
npm run build:vite
npm run preview:vite
```

The build runs ESLint 9 before Vite and writes to `dist/`. The root entry
is `dist/index.html`. The entries under `src/pages/` retain their paths in
the output, including `dist/src/pages/catalog.html`. Lab 4 registration
writes are available through `npm run dev:vite` in mock mode.

Preview runs at <http://localhost:4173/ParfumeStore/>. To run the Lab 4 mock API alongside
preview, start json-server in a second terminal from this directory.

```sh
npx json-server --watch api/db.json --routes api/routes.json --middlewares api/catalog.cjs --port 5174
```

---

## LAB 1 – Figma (Web + Mobile), 4 pages (BEGINNER-FRIENDLY)
**Goal:** build simple desktop & mobile mockups and reusable elements.

### Required (6 pts)
1) Colors: pick 3–5 main colors (background, text, accent).  
2) Fonts: define 2 text styles (Headings, Body).  
3) Components: Button (default + hover), Input (default).  
4) Grids: 12-col (desktop ≥1280px), 4-col (mobile 360–390px).  
5) Pages: Design **4 pages** in both desktop & mobile.

### Optional (to 8 pts)
6) Use Auto layout on sections (cards, lists, forms).  
7) Create a small library: buttons, inputs, cards.

### Bonus (to 10–12 pts)
8) Prototype one flow (e.g., Search → Details → Form).  
9) Basic accessibility: check color contrast, add focus state.

**Submit:** Figma view link + short description of pages and chosen colors/fonts.

---

## LAB 2 – HTML & Semantics (skeleton)
- 4 pages with semantic tags (header/nav/main/section/article/aside/footer).
- Accessible images (alt), forms with labels.  
- (+) Extra: server-side templating (EJS/Pug) for repeated parts.

## LAB 3 – SCSS & Responsive

Home, Catalog, Compare, Registration, and Sign In share the AROMA design tokens
and BEM components. Layouts start at mobile widths (360–390px) and adapt at
768px and 1280px. Product and hero images use WebP and `srcset` where
available.

The Sass entry point is `src/styles/main.scss`, which loads modules with
`@use`:

| Directory | Contents |
| --- | --- |
| `abstracts/` | Shared tokens, breakpoint and typography mixins, and the `rem()` and `tracking()` functions |
| `base/` | Reset, typography, spacing and visibility utilities, motion, and print rules |
| `components/` | Buttons, input fields, dropdowns, and product cards |
| `layout/` | Header, footer, and shared container |
| `pages/` | Page-specific layout and styling |
| `themes/` | Default AROMA page colors |
| `vendors/` | Reserved for third-party CSS overrides. No vendor CSS is currently required. |

The reusable grid mixins take a width and side gutter in `container()`, a
column count and gap in `row()`, and a column span in `col()`. Spacing and
visibility are opt-in via `.u-mt-0`, `.u-mt-4`, `.u-hidden`, and
`.u-hidden-md` (hidden at 768px and wider). The three `.u-animate-*` classes
(`appear`, `fade`, `slide`) and `.u-transition-colors` apply motion only when
the user has expressed no preference for reduced motion. Print styles hide
header navigation and keep headings with their following content where possible.

From `frontend/`, run `npm ci` and `npm run dev:vite` for local development.
Run `npm run lint` and `npm run build:vite` before submission. Use
`npm run preview:vite` to check the production build at
<http://localhost:4173/ParfumeStore/>. The Lab 3 submission also requires a published GitHub
Pages preview at <https://skybavlad.github.io/ParfumeStore/>.

## LAB 4 – JS + API (json-server)

- **Home** loads featured perfumes from the mock API and links to product details.
- **Catalog** uses Axios, `ItemService`, `ListView`, and `Paginator` for debounced
  search, brand/volume/price filters, price sorting, and 12-item pages. It restores
  search and navigation state from the URL with `#/list` and `#/item/<id>` routes.
  Catalog responses are cached in memory for 30 seconds.
- **Compare** stores up to two distinct selections in localStorage and fetches
  their data for a side-by-side comparison.
- **Registration** validates required fields, email format, field lengths, and
  password confirmation. It posts only the name and email to
  `/registration_requests` in json-server.
- **Sign In** validates required fields and email format and displays an
  unavailable message on valid submission.

Home, Catalog, and Compare show loading, empty, and error states with a retry
action on API failure.

**Live preview for submission** · [Add runnable preview URL here]

The preview needs a mock API reachable from the browser.

---

## Academic honesty / AI usage
- Keep a weekly **DEVLOG.md** and **Prompts.md** if AI was used.
- Unique prefixes in class/selectors encouraged to reduce plagiarism.
