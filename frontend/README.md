# AROMA Store | Web Labs 2, 3 and 4

From the repository root:

    cd frontend
    npm ci
    npm run dev:vite

Open http://localhost:5173. The same command starts json-server at http://localhost:5174 with api/db.json. Set VITE_API_BASE_URL before starting Vite to use a different local API URL.

Run npm run lint and npm run build:vite to check the source and build dist/. For a local build preview, run npm run preview:vite and start json-server in another terminal with npx json-server --watch api/db.json --port 5174.

## GitHub Pages

The build targets the repository subpath /ParfumeStore/. Preview it locally at http://localhost:4173/ParfumeStore/. The four Admin pages build under dist/src/pages/admin/.

The published gh-pages branch contains an older build without Admin Products. GitHub Pages serves static files. Home's hero, navigation, page layouts, Sign In validation, and the browser-local Profile demo work there. Product data, populated Compare/Cart/Checkout views, registration, ratings, and Admin CRUD require json-server. The default public build displays a notice on API-dependent pages and makes no API calls. On localhost, the default API is http://localhost:5174. Start both processes with the local command above for the full Lab 4 demonstration.

Lab 4 asks for a live preview, a repository with db.json, json-server startup instructions and an updated README. It specifies a local json-server and does not explicitly require publicly hosted CRUD. GitHub Pages provides the static preview. Demonstrate API behavior in the running local application. A remote build can opt into an approved API with VITE_API_BASE_URL. Do not publish a writable coursework API without a separate decision.

### Publish the static build

Run these PowerShell commands from the repository root after approval. Use a new publishing checkout path.

```powershell
$repo = (Get-Location).Path
$publish = Join-Path (Split-Path $repo -Parent) 'ParfumeStore-pages'
if (Test-Path -LiteralPath $publish) { throw "Use a new publishing checkout path." }

Push-Location (Join-Path $repo 'frontend')
try {
    Remove-Item Env:VITE_API_BASE_URL -ErrorAction SilentlyContinue
    npm ci
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed." }
    npm run build:vite
    if ($LASTEXITCODE -ne 0) { throw "Build failed." }
    $dist = (Resolve-Path dist).Path
} finally {
    Pop-Location
}

git fetch origin gh-pages
if ($LASTEXITCODE -ne 0) { throw "Could not fetch gh-pages." }
git worktree add --detach $publish FETCH_HEAD
if ($LASTEXITCODE -ne 0) { throw "Could not create the publishing checkout." }

# Replace the old tracked build only in the new publishing checkout.
git -C $publish rm -r -- .
if ($LASTEXITCODE -ne 0) { throw "Could not remove the previous build." }
Get-ChildItem -LiteralPath $dist -Force | Copy-Item -Destination $publish -Recurse -Force -ErrorAction Stop
git -C $publish add -A
git -C $publish diff --cached --check
if ($LASTEXITCODE -ne 0) { throw "Review the staged build before publishing." }
git -C $publish diff --cached --stat
```

Review the staged files, including .nojekyll and src/pages/admin/products.html, then run:

```powershell
git -C $publish commit -m "Publish AROMA Store coursework preview"
if ($LASTEXITCODE -ne 0) { throw "Publication commit failed." }
git -C $publish push origin HEAD:refs/heads/gh-pages
```

In GitHub Settings > Pages, verify that the source is gh-pages, /(root). After deployment, open the public Home and Admin Products URLs. Admin should render with the static-preview notice.

## How to explain the project

1. Vite opens index.html or a page under src/pages/. EJS compiles shared heading, navigation, footer, button, form and product markup from src/templates/partials/. The browser gets ordinary HTML.
2. SCSS starts at src/styles/main.scss. The 7-1 folders hold shared tokens, mixins and functions, base rules, components, layouts, page rules, theme and vendor guidance.
3. Axios uses src/js/api/http.js. ItemService reads aroma_products. Catalog filters, searches, sorts and paginates the result before ListView renders it. Hash navigation keeps catalog state in the URL.
4. Admin Products uses GET and POST on /aroma_products plus PATCH and DELETE on /aroma_products/:id. Save and Delete wait for the API, then reload inventory. Reload Catalog to fetch the updated collection.
5. Registration posts name and email to registration_requests. Sign In demonstrates form validation. Details demonstrates optimistic rating and restores the previous selection on a failed PATCH. Compare and Cart keep selections in browser storage and read current product records through Axios.
6. Checkout validates demo delivery details, displays the current cart subtotal, and shows pay on delivery. Profile saves contact edits in the browser and displays sample order history. The review dialog demonstrates validation and confirmation.

## Lab requirements matrix

| Lab | Requirement | Implementation | Evidence | Status |
| --- | --- | --- | --- | --- |
| 2 | Four semantic, navigable English pages | Home, Catalog, Details and Cart with shared navigation and semantic markup | Chromium loaded all four layouts at three widths | PASS |
| 2 | Responsive images, picture/srcset, alt and accessible controls | Home hero and product images, labeled links and controls | Rendered Home at 360, 768 and 1440 px and inspected the templates | PASS |
| 2 | Shared template partials | Vite compiles EJS includes | Successful build of all ten pages | PASS |
| 2 | Schema.org entity markup | Product and Offer markup | Shared product card and Home template | PASS |
| 2 | Translation preparation | data-i18n attributes and English dictionary | Shared navigation and UI templates | PASS |
| 2 and 3 | Published static preview and Classroom submission | Static Vite output is available locally | Public Home returns HTTP 200, but the retained Admin route returns HTTP 404. The hosted build is older than this tree | FAIL |
| 3 | SCSS 7-1, BEM, grid/flex/container and typography mixins, functions | src/styles and main.scss | SCSS compiled with Vite | PASS |
| 3 | Responsive layout and WebP srcset | Mobile layout and 768/1280 px breakpoints | Ten routes at 360, 768 and 1440 px with no horizontal overflow | PASS |
| 3 | Spacing and visibility utilities, print, transitions and appear/fade/slide | SCSS base partials | Chromium verified computed styles in the production preview at 360, 768 and 1440 px | PASS |
| 3 | Custom grid with gutters | container, row and col mixins | src/styles/abstracts/_mixins.scss | PASS |
| 3 | SCSS source and short explanation | Source folders and this README | Repository files | PASS |
| 4 | Axios, json-server, ItemService, ListView and Paginator | Catalog and Details | Browser navigation and API reads | PASS |
| 4 | Search, filters, sort, pagination and state | Catalog controls, hash and catalog service | Chromium verified search, combined volume/price filters, ascending prices, pagination and URL state | PASS |
| 4 | Validated persisted form with required, pattern, min and maxlength | Registration and Admin Products | Baseline Registration and post-cleanup Admin creation through Chromium | PASS |
| 4 | In-memory cache, loading and error feedback, hash routing | ItemService and Catalog | Chromium verified sorting without a repeated collection GET, hash navigation, and error states | PASS |
| 4 | Optimistic action with rollback | Details coursework rating | Chromium persisted a rating and restored it after a forced HTTP 503 | PASS |
| 4 | Local live demo, db.json and launch instructions | Vite and json-server | Chromium with a disposable database copy | PASS |
| 2 to 4 | Dedicated automated tests or CI | Local assessment checks | Assignments do not prescribe a test suite or CI workflow | NOT REQUIRED |

## Cleanup inventory

| Classification | Files or groups | Reason |
| --- | --- | --- |
| KEEP | sources/, design/, visual handoffs in docs/ | Original assignments and design references |
| KEEP | frontend HTML, EJS, SCSS, retained modules, public assets, db.json, package files and ESLint | Storefront, coursework, responsive design and Admin CRUD |
| SIMPLIFY | Admin Products, Cart, Checkout, Profile, Review, Axios and Vite | Shared coursework data flow and one UI per page |
| DELETE | backend/, database/, codex/, repository_reference/, production documentation and root Python launcher | Cancelled production work and archived duplicates |
| DELETE | Admin Orders, Discounts and Reports, component gallery, quote and profile API variants, historical tests and fixtures | Prototype or verification code for superseded workflows |
| REVIEW | Locally modified IDE module file | Local work preserved for owner review |

The 80 existing frontend tests and 32 existing browser checks provided the baseline. The coursework repository carries no dedicated historical test suite.

## Admin mock data

Admin Products uses the existing `aroma_products` collection. Orders uses
`GET /aroma_orders` and `GET/PATCH /aroma_orders/:id`. The status update only
writes the status field. Discounts uses `GET /aroma_discount_policies` and
`PATCH /aroma_discount_policies/:id`. Both resource collections contain fictional
development fixtures. Reports reads the same orders and uses Europe/Kyiv dates.
Delivered orders contribute to sales metrics. All matching orders contribute to
order counts and the status breakdown.

A later Profile integration can read `/aroma_orders?customerId=<demo-id>` and
render the saved item and total snapshots. Profile and Checkout currently keep
their existing demo behavior.
