# AROMA Store frontend

The frontend uses HTML5, SCSS and vanilla JavaScript ES modules. Vite serves
the frontend and builds each HTML entry as a separate page.

## Local development

From this directory, install dependencies and start Vite with the Lab 4 mock API.

```sh
npm ci
npm run dev:vite
```

The storefront runs at http://localhost:5173 and json-server at
http://localhost:5174. See the [mock API documentation](./api/API_MAP.md).

## Public API settings

Mock mode is the default and uses `http://localhost:5174`. For a local
override, copy `.env.example` to `.env.local` and set `VITE_API_MODE`
(`mock` or `fastapi`) and `VITE_API_BASE_URL`, then restart Vite or
rebuild for preview. FastAPI mode uses the current origin when no URL is
set. `ItemService` owns endpoint selection. The starter list uses the
existing mock-only `/test/items` route, and FastAPI catalog calls will be
added in a later phase.

Vite includes these public settings in the browser bundle. Keep passwords,
database URLs, and other private settings in the backend environment.

## Starter list regression tests

```powershell
node --test tests/starter-list.test.js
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
npm run lint
npm run build:vite
npm run preview:vite
```

The build runs ESLint 9 before Vite and writes to `dist/`. The root entry
is `dist/index.html`. The entries under `src/pages/` retain their paths in
the output, including `dist/src/pages/catalog.html`. Several pages are
currently HTML placeholders.

Preview runs at http://localhost:4173. To load mock products in preview,
start json-server in a second terminal from this directory.

```sh
npx json-server --watch api/db.json --routes api/routes.json --port 5174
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
- SCSS 7–1, BEM.
- Mixins & functions (grid, container, rem(), color helpers).
- 3 breakpoints: 360–390 / 768 / ≥1280, responsive images.

## LAB 4 – JS + API (json-server)
- axios-based API client, list + filters + search + sort.
- Pagination (buttons or infinite scroll).
- Form with validation; localStorage cache.
- (+) Optional: hash-router; debounce search; optimistic UI for likes.

---

## Academic honesty / AI usage
- Keep a weekly **DEVLOG.md** and **Prompts.md** if AI was used.
- Unique prefixes in class/selectors encouraged to reduce plagiarism.
