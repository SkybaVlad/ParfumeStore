# AROMA Store | Web Labs 2, 3 and 4

From the repository root:

    cd frontend
    npm ci
    npm run dev:vite

Open http://localhost:5173. The same command starts json-server at http://localhost:5174 with api/db.json. Set VITE_API_BASE_URL before starting Vite to use a different local API URL.

Run npm run lint and npm run build:vite to check the source and build dist/. For a local build preview, run npm run preview:vite and start json-server in another terminal with npx json-server --watch api/db.json --port 5174.

## GitHub Pages

The build targets the repository subpath /ParfumeStore/. Preview it locally at http://localhost:4173/ParfumeStore/. Products, Orders, Discounts, and Reports build under dist/src/pages/admin/.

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

## Coursework demonstration

| Lab | Mandatory | Additional marks | Bonus |
| --- | --- | --- | --- |
| 2 | Show semantic HTML, English navigation and labels, forms, the inventory table, and responsive images on Home, Catalog, Details and Cart. | Show the shared EJS header, footer and product card, then inspect the Product and Offer microdata on a rendered card. | Inspect the translation attributes and English dictionary. |
| 3 | Follow the SCSS 7-1 folders from main.scss. Show BEM, variables, functions, grid and flex layouts, typography and container mixins, and WebP sources across mobile, tablet and desktop. | Show spacing and visibility utilities, print preview, color transitions and the appear, fade and slide classes. | Show how container, row and col share the grid columns and gutters. |
| 4 | Drive catalog search, filter, sort and pagination. Show Axios, ItemService, ListView and Paginator, and submit a validated registration or Admin form. | Observe a catalog load, an API error and retry. Change filters and use Back to restore the URL-backed state. Inspect requests to see the in-memory cache. | Save a Details rating, then block its PATCH in browser developer tools and verify the previous value is restored. |

Lab 2 and Lab 3 also require a published static preview. Lab 2 asks for Classroom commit history. Lab 4 asks for a live preview, the API dataset, startup instructions and a README. The local build and preview can be reviewed before any publication.

### Translation preparation

The interface remains English. Templates render strings from src/i18n/en.json and use data-i18n for visible text. data-i18n-placeholder, data-i18n-title, data-i18n-alt and data-i18n-aria-label identify translatable attributes. Browser modules can import t from src/js/core/i18n.js for messages with dynamic values. Product names, brands, and customer-entered values are interpolated as data. There is no language selector.

### Demonstrate CRUD with a disposable dataset

1. From frontend, copy api/db.json to a new temporary directory and start json-server with that copy on port 5174. Pass the temporary file to npx json-server --watch.
2. In a separate terminal, run npx vite. Open Admin Products and add a uniquely named product with positive stock. Search for it in Catalog.
3. Edit the test product, including a variant price or stock level, and reload Admin and Catalog. Delete the test product and check both lists again.
4. Use the same disposable database for registration and rating writes. Stop the API and remove the temporary directory after the demonstration.

### How two students can explain the project

- **HTML and SCSS:** Follow one Vite entry into its EJS partials and the English dictionary. Inspect the rendered HTML. Use Home or Catalog to explain the breakpoint rules, image sources and grid. Use Admin to show the inventory table and narrow-screen cards.
- **JavaScript and data:** Follow api/db.json through json-server, Axios, ItemService and DOM rendering. Explain how Catalog tracks state in the hash and caches reads. Demonstrate a shared product update in Admin and Catalog and a rating rollback in Details.
- **Demo boundaries:** Cart and Profile store edits in the browser. Checkout validates sample delivery details. Sign In validates inputs and explains availability. Addresses and Sign Out explain the scope of the sample profile. The review dialog validates a temporary review. The separate coursework rating persists through json-server.
