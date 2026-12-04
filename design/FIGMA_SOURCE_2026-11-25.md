# AROMA — Figma Design Specification for Codex

**Version:** 2026-11-25 (refreshed after new Desktop and Mobile admin screens)  
**Figma source:** https://www.figma.com/design/wo6ogK27ePFFfCHFu2IDba/WEB-Perfume-Store-Skyba-and-Ivanko  
**Purpose:** Reproduce the existing AROMA UI faithfully in the project's current web stack.  
**Status legend:** **VERIFIED** = retrieved from Figma via MCP; **IMPLEMENTATION GUIDANCE** = recommended engineering behavior, not asserted as a Figma property; **CHECK IN FIGMA** = parameter that should be measured or verified prior to pixel-perfect implementation.

> **Critical instruction to Codex:** This document is a design handoff, not permission to redesign AROMA. Do not invent layout values, components, colors, text, routes, functionality, or assets. Use the exact Figma frame/node linked in each section as the source of truth. Inspect the existing repository and its requirements before choosing a framework or file structure. If a PNG reference or actual asset conflicts with this specification, compare with the identified live Figma node and report the conflict. Do not copy generated React/Tailwind examples from Figma MCP verbatim if the project uses HTML/EJS/SCSS/vanilla JavaScript.

## 1. Project identity and scope

**VERIFIED — Figma `01 Tokens` > `Description` (`34:2`):** AROMA is an online perfume store to discover, explore, compare and purchase perfumes. The description mentions detailed fragrance descriptions, filtering and 1 ml samples. Its main entity is a perfume product. The Figma source lists references Brocard, Notino, Sephora, Douglas and Fragindex.

**VERIFIED — present in the current Figma file:** Home; Catalog; Compare Perfumes; Registration; Sign In; Perfume Details; Shopping Cart; Checkout; Profile (including order history); Admin / Products; Admin / Orders; Admin / Discounts; Admin / Reports; Write a review and Review submitted dialogs; Admin / Order Details and Admin / Create Discount dialogs. Admin Products, Orders, Discounts and Reports also have dedicated mobile frames. This is the current file inventory, not a speculative roadmap.

**Note:** The description text in Figma assigns Home/Catalog/Compare/Registration to Ivanko and product/cart/checkout/profile to Skyba. Team ownership may have changed in later project work. Do not use those names to decide ownership or to overwrite a teammate's files; follow the repository's current division of work.

### 1.1 Authoritative Figma locations

- `01 Tokens` — page ID `1:2`.
- `02 Components` — page ID `1:3`.
- `03 Desktop` — page ID `1:5`.
- `04 Mobile` — page ID `1:6`.
- Deep links use `https://www.figma.com/design/wo6ogK27ePFFfCHFu2IDba/WEB-Perfume-Store-Skyba-and-Ivanko?node-id=ID-WITH-DASH`, e.g. `node-id=41-2` for `41:2`.

## 2. Design tokens and visual language

### 2.1 Colors — VERIFIED from the actual Color Palette frame (`4:7`)

| Token/role | HEX | Purpose in Figma |
|---|---|---|
| Surface / text inverse | `#F8F5EE` | Primary background; light lettering on dark controls |
| Surface Alt | `#EEEADF` | Alternate background, including form/card areas |
| Text / Text Primary | `#28251E` | Primary dark text and primary dark controls |
| Text Muted | `#77736E` | Secondary copy, descriptions and less important UI text |
| Accent | `#A47B45` | Warm golden-brown accents, links, selected/active elements |
| Primary Hover | `#51483B` | Hover appearance for dark primary controls |
| Disabled | `#D5D0C8` | Disabled and inactive interface elements |
| Error | `#C83217` | Form error borders/messages |
| Success | `#10A310` | Success states/messages |

**Important distinction:** The Figma color-description frame calls five colors “main,” but also explicitly documents hover, disabled, error and success colors. Preserve all nine roles. A generated design-context sample also references alias variables such as `color/button-primary`, `color/text-inverse`, `text/primary` and `text/muted`; alias names and some placeholder colors may not exactly match the visible palette. Inspect actual Figma variable names before deciding the canonical SCSS/CSS token names; do not silently consolidate visually distinct tokens.

**Visual character:** elegant, restrained, editorial perfume-store UI: light cream backgrounds, dark warm text, muted supporting copy, gold-brown highlights. Avoid introducing unrelated saturated colors, heavy gradients or visual effects not present in Figma.

### 2.2 Typography — VERIFIED from Figma design context

| Style | Font | Weight | Desktop | Mobile | Line-height | Letter spacing |
|---|---|---:|---:|---:|---:|---:|
| H1 | Lora | 400 Regular | 40px | 32px | 120% | 0 |
| H2 | Lora | 400 Regular | 30px | 26px | 120% | 0 |
| H3 | Lora | 500 Medium | 22px | 20px | 120% | 0 |
| Body | Inter | 400 Regular | 16px | 16px | 150% | 0 |
| Caption | Inter | 400 Regular | 13px | 13px | 150% | 0 |

Source nodes: `Desktop_Typography` `30:43` and `Mobile_Typography` `31:2`. Figma text-style identifiers read `text/desktop/h1`, `text/desktop/h2`, `text/desktop/h3`, `text/mobile/m-h1`, `text/mobile/m-h2`, `text/mobile/m-h3`, `text/body`, `text/caption`.

**Component-specific typography overrides — VERIFIED:** The AROMA header wordmark is Lora Regular, **30px**, line-height **120%**, letter spacing **4.8px** in generated design context for the header. Card perfume names use Lora Medium 22px in the sampled Product Card. Price uses Inter 16px. The original crossed-out price uses Inter 13px. Treat these as targeted styles, not grounds to alter the global H1/H2/H3 scale.

### 2.3 Viewports, grid and layout

**VERIFIED frames:** Desktop screens are **1440px** wide. Mobile screens are **360px** wide. Desktop page content repeatedly starts at `x=120`, with a **1200px** main content region (1440−2×120). Mobile content repeatedly starts at `x=16`, with **328px** available width (360−2×16). The desktop product grid is 1200px across, with four columns of 282px and gaps of 24px (282×4+24×3=1200). The Mobile Catalog has one 328px-wide product card per row.

**Prior project convention — CHECK IN FIGMA:** A 12-column desktop layout grid with 24px gutters and a 4-column mobile grid with 16px gutters were previously documented for the lab. The Figma metadata retrieved here confirms content bounds and grid-card spacing, **not** the saved layout-grid overlay settings; inspect Figma grid configuration if those overlay definitions are needed verbatim.

**IMPLEMENTATION GUIDANCE:** Make the 1200px desktop content region responsive within the browser viewport; do not stretch 1440px fixed-position mockup HTML. Build fluid containers that preserve the 120px/16px paddings at corresponding reference widths. Exact intermediate breakpoints and tablet treatment are **not defined by these two Figma reference widths**; choose sensible breakpoint rules consistent with the existing repo and explicitly document the assumption.

## 3. Component library — `02 Components` (VERIFIED inventory)

The library is a set of **reusable components and variants**. Do not manually replicate each component's HTML/CSS on every page. Preserve states and composition, even if different pages use instances with overridden dimensions/labels.

### 3.1 Button

- Component group frame: `34:5`; variants parent: `39:21`.
- Variant axes: `Type = Primary | Secondary | Ghost`; `State = Normal | Hover | Disabled`.
- Figma variant `39:20` (Primary/Normal) measures **213×48px**, with **48px height**, **20px horizontal / 12px vertical padding**, **8px corner radius**. Text: Inter Regular **16px**, line-height 150%.
- Primary/Normal background dark `#28251E`, light foreground `#F8F5EE`. Primary/Hover should use its designated hover color (see variant); secondary and ghost must be inspected separately rather than assumed to behave like primary.
- **Observed anomaly:** The Button library tree includes two symbols named `State=Hover, Type=Ghost` (`44:4` and `44:6`). Verify whether one was intended to be Disabled; **do not silently correct the Figma definition**.
- Button label is a property (example in component: “Add to cart”); instances display Shop Now, View details, Continue Shopping, etc. Some instances are **32px**, **48px** or **50px** tall; instance overrides take precedence over default dimensions.

### 3.2 Input and Field Message

- Input group: `43:17`. Variants: `Default State` (`66:160`), `Focused` (`66:155`), `Error` (`43:28`), `Disabled` (`43:23`). Library sample is **254×108px** including label and optional helper.
- **VERIFIED** Input default: label Inter 16px, **8px label–field gap**, inner field **44px** tall, **16px horizontal / 12px vertical padding**, **8px radius**, dark **1px border**, cream surface; the example shows a placeholder. The component has `placeholderText` and `showHelper` properties in its generated interface.
- Field Message group `47:102`, variants: `Helper` (`47:108`), `Error` (`78:66`), `Success` (`78:70`). Icon/text pairing, example helper icon **24px**, **8px gap**; contextual colors from the palette.
- Supporting icon components `Icon / Circle-Check` (`85:355`) and `Icon / Circle-Alert` (`85:360`) each 24×24px.
- **IMPLEMENTATION GUIDANCE:** Use real semantic `label`/`input` relationships, browser focus and validation handling, and accessible error descriptions. Figma's appearance is the style source; it does not define validation algorithms.

### 3.3 Product Card

- Library frame `55:17`; available symbol `Type=Default` (`55:4`), base library width **300px**, height **488px**.
- Sample layout: top image **300px high** (full card width); Product Information with **12px padding** and **8px gaps**; brand and rating row (Inter 13px, accent), product name (Lora Medium 22px), concentration/volumes (Inter 13px muted), Price component (Inter 16px), and full-width outlined “View details” button.
- **IMPORTANT:** The Desktop Home/Catalog card **instances** are **282×488px**, not the 300px library sample. Mobile catalog/home instances are **328×488px**. Adapt card width to container while preserving the image/content proportions and visible design.
- Images should be **real exported product imagery**, not screenshot crops or generic replacements.

### 3.4 Price

- Group `198:895`, variants `Default` (`198:894`) and `Sale` (`198:902`). Both library frames **276×24px**.
- Default: one current price, Inter 16px dark.
- Sale: current price (Inter 16px), original price (Inter 13px muted with line-through), **8px gap**. Example strings in Figma are placeholders; price values should come from product data or the visible page instance.

### 3.5 Dropdown and Dropdown Option

- Dropdown group `95:622`; variants `Default` (`95:621`) and `Open` (`95:623`). Library example **240×76px** closed: label Inter 16px, 8px gap, field 44px high, 12px horizontal padding, 8px radius, 1px border, 20×20px chevron.
- Example instance label **Brand**, displayed value **All brands**. Catalog also uses Price, Volumes, Sort by.
- Dropdown Option group `96:647`; `Default` (`96:646`) and `Hover` (`96:648`); option example width **240px**, height **40px**. The open dropdown has a panel with selectable options.
- **IMPLEMENTATION GUIDANCE:** Preserve keyboard focus and accessibility, and do not assume an open dropdown overlays content in exactly the same way on desktop and mobile without checking its actual open-state node.

### 3.6 Header, Navigation and Footer

- `Header / Navigation Item` group `104:46`: `Default` (`104:47`) and `Active` (`104:45`).
- `Header / Navigation Menu` group `115:1085`: `Device=Desktop` (`102:41`) and `Device=Mobile` (`117:1355`). Desktop sample is **399×24px**, with **36px** gap between navigation items. Labels: **Home, Catalog, Compare, Cart, Profile**.
- `Header` group `117:1097`: `Desktop / Closed` (`102:42`), **1438×92px** library sample (page instances typically 1440×92px); `Mobile / Closed` (`117:1098`), **360×64px**; `Mobile / Opened` (`116:1521`), **360×348px**.
- Desktop header: horizontally arranged wordmark and nav; example padding **120px horizontal, 28px vertical**. Wordmark “AROMA” as described in typography section.
- Mobile Closed: logo on left, **24×24px menu icon** on right; **16px horizontal padding, 14px vertical padding**. Mobile Opened: uses menu icon changed to close/X and vertical menu; the generated design context shows `surface-alt` background in opened state, a **360×348px** container and 48px-tall stacked menu items. Implement opening/closing without unintentionally pushing/covering page content; inspect overlay behavior if needed.
- `Footer` group `116:1513`: `Device=Desktop` (`106:950`) **1440×100px**; `Device=Mobile` (`116:1514`) **360×100px**. Both show **only the AROMA wordmark**, with **32px vertical padding**; desktop horizontal padding **120px**, mobile **16px**. No copyright line or link columns in the sampled reusable footer.
- **VERIFIED:** Registration and Sign In frames **do not include a Footer instance**. Other main customer-facing page frames do. Respect those exceptions rather than adding a footer everywhere.

### 3.7 Review Card and review overlays

- `Review card` component `243:519` measured approximately **378.7×238px** in the Components page.
- Desktop `Write a review / Overlay` node `235:477` is **640×776px**, containing review introduction, fragrance rating, display name, review title, review body and action buttons.
- Desktop `Review submitted / Overlay` node `235:528` is **560×260px**, with confirmation heading/text and Back to perfume action.
- Mobile corresponding nodes `343:951` (**328×871px**) and `343:946` (**328×278px**). Preserve mobile-specific vertical composition and accessible dialog behavior.

## 4. Desktop screen inventory — `03 Desktop` (VERIFIED frame geometry)

All screen widths below are **1440px** except dialogs, which are standalone overlay examples. Heights refer to Figma frame bounds, **not fixed browser height constraints**.

| Page | Node | Figma dimensions | Primary sections / key structure |
|---|---|---|---|
| Home | `41:2` | 1440×1404 | Header; Hero; Featured Products; Footer |
| Catalog | `61:44` | 1440×1765 | Header; intro; filters; result count/sorting; 8 product cards; pagination; Footer |
| Compare Perfumes | `62:133` | 1440×1475 | Header; intro; comparison overview for 2 perfumes; attribute rows; detail actions; Footer |
| Registration | `64:137` | 1440×1000 | Header; centered registration form; **no Footer** |
| Perfume Details | `89:188` | 1440×2250 | Header; breadcrumbs; gallery/purchase; notes; reviews; recommendations; Footer |
| Shopping Cart | `89:202` | 1440×1020 | Header; introduction; cart items; order summary; Footer |
| Checkout | `89:216` | 1440×1852 | Header; introduction; contact/delivery/payment; order summary; Footer |
| Profile | `89:230` | 1440×1870 | Header; intro; account sidebar; personal details; order history; Footer |
| Sign In | `107:353` | 1440×1000 | Header; centered sign-in form; **no Footer** |
| Admin / Products | `191:451` | 1440×1020 | Admin navigation/sidebar; product-management main panel |
| Admin / Orders | `392:610` | 1440×1020 | Admin navigation/sidebar; searchable/filterable orders table, pagination |
| Admin / Discounts | `394:707` | 1440×1020 | Discount listing/table, filters, Create Discount action |
| Admin / Reports | `396:860` | 1440×1020 | KPIs, revenue chart, order status bars, popular products, discounts |
| Admin / Order Details / Overlay | `392:934` | 560×887 | Customer/delivery, order items, payment, totals, Update Status and Close |
| Admin / Create Discount / Overlay | `394:1011` | 632×999 | Promotion details, rules, schedule/limits, Save and Cancel |
| Write a review / Overlay | `235:477` | 640×776 | Rating, name, title, text, actions |
| Review submitted / Overlay | `235:528` | 560×260 | Success/confirmation dialog |

### 4.1 Home — `41:2`

- Header x=0 y=0, **1440×92**.
- Hero x=0 y=92, **1440×560**; left copy block at x=120 relative to hero, y=114, **624×316**; eyebrow (small accent line), large two-line headline, body description, **Shop Now button 180×48**.
- Hero photograph at x=768 relative to hero, y=40, **552×464**. Do not replace with a CSS-generated approximation.
- Featured Products x=0 y=652, **1440×652**; section title inside the 1200px content region. Product grid x=120, y=92 relative to section, **1200×488** with Golden Reverie, Rose Veil, Midnight Oud and Neroli Bloom, each **282×488**, **24px gap**.
- Footer y=1304, **1440×100**.

### 4.2 Catalog — `61:44`

- Intro x=0 y=92, **1440×164**; page title and subtitle at x=120.
- Filters x=0 y=256, **1440×108**: Search **384×76** at x=120; Brand **264×76** at x=528; Price **240×76** at x=816; Volumes **240×76** at x=1080.
- Result count + sorting x=0 y=364, **1440×125**; Sort by control on right, **240×76**.
- Product grid x=0 y=489, **1440×1016**; two rows of 4 cards (**282×488** each), with **40px** gap between rows. Items row 1: Golden Reverie, Rose Veil, Midnight Oud, Neroli Bloom; row 2: Citrus Muse, Velvet Iris, Santal Dusk, Vanilla Noire.
- Pagination x=0 y=1505, **1440×160**; Previous, pages 1–3, Next, horizontally centered; page controls 48px tall.
- Footer y=1665, **1440×100**.

### 4.3 Compare Perfumes — `62:133`

- Intro after 92px header, **1440×164**.
- Overview starts y=256, **1440×502**. Left summary column **282px** wide; two perfume overview columns **435px** wide, with images **435×360** and descriptions/actions beneath.
- Columns present Golden Reverie and Rose Veil.
- Comparison table y=758, **1440×455**; each attribute row **1200×65** across the content region. Attributes: **Brand, Price, Rating, Top Notes, Heart Notes, Base Notes, Available Volumes**. Two fragrance values appear alongside attribute label. Use actual semantic comparison markup where suitable, preserving responsive design.
- Product-action area with a View Details action for each perfume; Footer after main content.

### 4.4 Registration and Sign In — `64:137`, `107:353`

- Both 1440×1000, header plus centered account form; **no Footer**.
- Registration: form **420×584** with heading **420×48**, form-fields group **420×376**, account-actions group **420×96**.
- Sign In: form **420×432** with heading **420×48**, fields group **420×224**, actions group **420×96**.
- **CHECK IN FIGMA:** exact field labels/placeholder strings, validation messages and decorative behavior should be read from these nested nodes before copying text verbatim. Maintain actual label order rather than assuming identical registration/sign-in fields.

### 4.5 Perfume Details — `89:188`

- Header, breadcrumbs (Home / Catalog / Golden Reverie), product purchase/gallery area with **1200×700** desktop content block and gallery/product information columns approximately **560px** each.
- Fragrance Notes plus Additional Product Information, two **560px** columns; reviews section includes action and review cards; You May Also Love recommendations use the Product Card design.
- Product imagery, volumes, quantity, purchase CTA, notes and review UI should reflect Figma's instance data; backend behavior not encoded by the screenshot.

### 4.6 Shopping Cart — `89:202`

- Page intro **1200×84**; two-column main area **1200×608** with **744px** products region and **408px** order summary.
- Cards include product image/name/volume/price, quantity controls and remove action; order summary displays subtotal, delivery, total and checkout action.

### 4.7 Checkout — `89:216`

- Page intro **1200×80**; main two-column form/summary region **1200×1444**, with **720px** contact, delivery and payment form and **432px** order summary.
- Form groups include contact information, address fields, delivery method and payment method. Keep labels, optional markers and feedback distinct from static text.

### 4.8 Profile — `89:230`

- Page intro **1200×84**, with account sidebar **240×366** and profile/orders content region **912×1458**. Includes personal information form and order history.

### 4.9 Admin / Products and Admin / Orders — `191:451`, `392:610`

- Both **1440×1020**. These are **additional screens currently present in Figma**, not part of the original four lab pages. Admin header, sidebar/navigation and main management panel differ from the consumer storefront.
- The Products screen exposes nav items: **Admin Panel, Products, Orders, Discounts, Reports**, plus a View Store link. **Discounts and Reports now have dedicated frames**, documented below.
- **VERIFIED Orders structure:** title with `8 orders`; search, Status dropdown, Date range dropdown; table columns Order, Customer, Order Date, Total, Status, Actions; table footer “Showing 1–6 of 8 orders”; Previous / 1 / 2 / Next pagination. The main content region begins at x=267 inside the admin main frame, with the shared admin sidebar alongside.
- **IMPLEMENTATION GUIDANCE:** use actual table semantics and meaningful status badges, preserve the order search/filter and pagination UI; screen existence does not prove operational CRUD behavior.

### 4.10 Admin / Discounts — `394:707` (NEW, VERIFIED 2026-11-25)

- Desktop frame **1440×1020**, with shared storefront-style top Header at y=0 height **92px**, a **240×320px** account/admin sidebar at x=48 y=93, and `View Store` action at top right. Admin top-level content starts at x=48 y=93; main management section is a **1126×762px** region at relative x=267.
- Heading `Discounts` with subtitle `6 promotions`. Right-aligned **Create Discount** button (component instance about 170×48px).
- Filter row: **Search**, **Applies to**, **Status**, each with a label above a control; three desktop columns inside the 1126px panel. Nested filter groups measure about **423px**, **309px**, and **358px** wide in the Figma structure. Do not substitute a different filter arrangement.
- Desktop discounts table: **1124×508px**. Column labels, in order: `Promotion`, `Applies to`, `Benefit`, `Min. spend`, `Period`, `Status`, `Actions`. Header height **46px**; rows about **77px** tall.
- Example promotions visible in the frame: **Black Friday Sale**, **Dior Weekend**, **VIP Privilege**, **Big Order Bonus**, **Chanel Special**, **Autumn Oud**. The page footer reads `Showing 1–6 of 6 promotions`.
- Source groups: `394:714` heading, `394:722` filters, `394:735` table, `394:892` table body. Business rules and save/update operations are not guaranteed by the visual design.

### 4.11 Admin / Create Discount / Overlay — `394:1011` (NEW, VERIFIED)

- Standalone desktop overlay **632×999px**, visually distinct from the admin page itself. Outer horizontal inset **40px**. Heading `Create Discount` and subtitle `Configure a promotion for products, brands or orders.`
- **Promotion details**, card at x=40 y=118, **552×229px**: Promotion name text input; `Applies to` and `Select brand` controls in two roughly **244px** columns, gap **24px**.
- **Discount rules**, card at x=40 y=365, **552×229px**: `Discount method`, `Discount value`, `Minimum order amount`, `Customer eligibility` arranged as two rows of two controls.
- **Schedule & limits**, card at x=40 y=612, **552×229px**: `Starts on`, `Ends on`, `Maximum uses`, `Status` in another two-column, two-row layout.
- Advisory notes near bottom: `Only matching products receive this discount.` and `For overlapping promotions, apply the eligible highest discount.` These are **visible UI copy**. Actual collision-resolution logic must be reconciled with product/backend requirements, not assumed simply from the mockup.
- Bottom actions: `Save Discount` and `Cancel`, each about **264×48px**, separated by **24px**. Ensure the modal scrolls or adapts to smaller desktop heights rather than truncating the 999px content.
- **IMPLEMENTATION GUIDANCE:** accessible dialog semantics, focus trap and return focus, proper labels, numeric/date validation, conditional brand/item selectors based on `Applies to`; do not claim behavior exists in Figma without a prototype specification.

### 4.12 Admin / Order Details / Overlay — `392:934` (NEW, VERIFIED)

- Standalone desktop overlay **560×887px**, x-inset **40px**, content region **480px** wide. Heading sample `Order #AR1048`; subtitle `Placed 9 November 2026 · Processing`.
- `Customer & delivery` panel at x=40 y=111, **480×220px**. Fields: Customer (`Emily Carter`), Phone (`+380 67 123 45 67`), Delivery (`Standard · Free`), Address (`Kyiv, Ukraine`).
- `Order items` panel at x=40 y=349, **480×180px**: `Golden Reverie · 50 ml` and `Rose Veil · 50 ml`, each `4 890 ₴`; `Quantity` displays `2 items`.
- `Payment & total` panel at x=40 y=547, **480×180px**: Payment method `Pay on delivery`, Discount `0 ₴`, Total `9 780 ₴`.
- Bottom actions: `Update Status` at y=745, **480×48px**, and `Close` at y=811, **480×44px**. Use correct order data; these are examples, not immutable values.

### 4.13 Admin / Reports — `396:860` (NEW, VERIFIED)

- Desktop frame **1440×1020**, same admin navigation/sidebar pattern as other admin pages; report content **1080×813px** starts at x=267 within the main region.
- Header: `Reports`, `Sales insights · Example data`; period dropdown **212×76px** and an `Export` button about **161×45px**.
- Four KPI cards in one row, overall **1080×142px**: **Revenue** `248 650 ₴` (+12.8%), **Orders** `58` (+9.4%), **Average order** `4 287 ₴` (+3.1%), **Items sold** `83` (+7.8%). Individual cards are **258×142px**, spaced **16px**.
- Charts section **1080×305px**: a **666×305px** `Revenue over time` bar chart (Week 1, Week 2, Week 3, Week 4, Current) alongside a **390×305px** `Order statuses` breakdown (Delivered `35`, Processing `11`, Shipped `7`, Cancelled `5`) with horizontal progress/status bars.
- Bottom panels: **Top-selling perfumes** (`530×234px`: Dior Sauvage Elixir `18 sold`, Bleu de Chanel `14 sold`, Golden Reverie `12 sold`, Tom Ford Oud Wood `9 sold`); **Discount usage** (`530×234px`: Black Friday Sale `34 orders`, Dior Weekend `12`, VIP Privilege `8`, Big Order Bonus `4`).
- **IMPORTANT:** Screen explicitly uses **example data**. Replicate those examples in a visual demo but source real results from the backend when operational; do not present mock values as live metrics. Export behavior/data format are not described by the design.

## 5. Mobile screen inventory — `04 Mobile` (VERIFIED frame geometry)

| Page | Node | Figma dimensions | Key structural difference |
|---|---|---|---|
| Home / Mobile | `110:616` | 360×2931 | Stacked hero, full-width photo, vertical product list |
| Catalog / Mobile | `110:640` | 360×5090 | Stacked search/filters/sorting, one card per row, vertical pagination layout |
| Compare Perfumes / Mobile | `110:667` | 360×1471 | Two compact fragrance columns and vertically stacked attribute labels/values |
| Registration / Mobile | `110:692` | 360×800 | 328px form, no Footer |
| Sign In / Mobile | `110:714` | 360×800 | 328px form, no Footer |
| Perfume Details / Mobile | `89:689` | 360×4439 | Single-column product description, notes, reviews and recommendations |
| Shopping Cart / Mobile | `89:816` | 360×1560 | Vertical cart items, then order summary |
| Checkout / Mobile | `89:893` | 360×2639 | Vertically stacked fields, delivery/payment, then summary |
| Profile / Mobile | `89:1015` | 360×2594 | Vertical account details and history |
| Review submitted / Overlay / Mobile | `343:946` | 328×278 | Mobile dialog |
| Write a review / Overlay / Mobile | `343:951` | 328×871 | Mobile review form dialog |
| Admin / Products / Mobile | `406:390` | 360×1387 | Six product inventory cards and controls |
| Admin / Orders / Mobile | `406:483` | 360×1253 | Six vertically stacked order cards and search |
| Admin / Discounts / Mobile | `407:417` | 360×1356 | Six vertically stacked promotion cards |
| Admin / Reports / Mobile | `407:510` | 360×1685 | Stacked KPIs, revenue bars, statuses and rankings |

**UPDATED 2026-11-25:** The Figma file **does** now contain dedicated Mobile Admin Products, Orders, Discounts, and Reports screens. Do not invent their responsive layout from desktop or reuse the old assumption that mobile admin screens are absent. Use the exact nodes below.

### 5.1 Home Mobile — `110:616` (detail VERIFIED from design context)

- Top header **360×64**; menu button with hamburger icon.
- Hero padding **16px horizontal / 32px vertical**, vertical gap **24px**. The copy group has **20px vertical gaps**. Eyebrow: `THE ART OF FINE FRAGRANCE` (Inter 13px, accent, 2.08px tracking). Heading: `Discover Your Signature Scent` using mobile H1 **32px**, across two lines. Supporting description Inter 16px muted. **Shop Now** button **48px** high and spans available 328px width.
- Hero product photo **328×276px**, below copy.
- Featured Products section includes **26px** Lora heading, vertical list of four card instances (Golden Reverie, Rose Veil, Midnight Oud, Neroli Bloom), each **328×488px**; section horizontal padding **16px**, **24px** gap between its main elements and **40px bottom padding** in retrieved design-context sample.
- Footer **360×100** with 16px horizontal padding.

### 5.2 Catalog Mobile — `110:640`

- Title and description use **328px** content width.
- Search, Brand, Price and Volumes are each **328×76px**, arranged vertically, not as the desktop horizontal row.
- Result count and Sort by appear below filters; Sort by also **328×76px**.
- Eight product cards displayed as a single vertical stack, each **328×488px**.
- Pagination differs from desktop: page-number group **328×48px**, then **Previous** and **Next** in a **328×48px** pair (each ~160px).

### 5.3 Compare Perfumes Mobile — `110:667`

- Intro, count, selected perfumes and details all use 328px content width.
- Selected perfume region **328×304px**, containing two **156×304px** fragrance columns.
- Attribute sections (Brand, Price, Rating, Top Notes, Heart Notes, Base Notes, Available Volumes) are **stacked**: label on a separate line with two perfume values aligned below (each row group typically 89 or 113px high depending on wrap).
- Two View Details buttons appear beneath, each about **156×50px**.

### 5.4 Registration and Sign In Mobile — `110:692`, `110:714`

- Both 360×800 reference frame, content region **328px** wide; **no Footer**.
- Registration form **328×574px**, heading height 38, fields group height 376, actions group height 96.
- Sign In form **328×422px**, heading height 38, fields group height 224, actions group height 96.

### 5.5 Perfume Details Mobile — `89:689`

- Long vertically scrolling frame **360×4439**; 16px side insets. Product image, purchase controls, note tables, additional product information, customer reviews and recommended product cards are arranged in a mobile stack.
- Visible note labels: Top notes, Heart notes, Base notes. Recommended products appear as stacked cards.

### 5.6 Cart Mobile — `89:816`

- 360×1560; header 64px; content inset 16px. Two example products: Golden Reverie and Rose Veil; per-product bottle imagery approx **96×112px**, descriptive columns, quantity/remove controls. Order Summary **328×380px** below product list; Checkout CTA inside.

### 5.7 Checkout Mobile — `89:893`

- 360×2639; four vertically stacked groups: **1. Contact information**, **2. Delivery address**, **3. Delivery method**, **4. Payment method**. Example methods include Standard/Express delivery and Credit/Debit Card/Pay on Delivery. Order summary follows, **328×661px**, includes Place Order.

### 5.8 Profile Mobile — `89:1015`

- 360×2594; vertically stacked greeting, customer overview, personal information fields, Save Changes and detailed Order History. Example customer name `Emily Carter` is mock data, not an API contract.

### 5.9 Admin / Products / Mobile — `406:390` (NEW, VERIFIED 2026-11-25)

- Mobile screen **360×1387px**. Shared mobile header **360×64px**. Main admin content starts directly beneath at y=64, uses **16px horizontal insets**, 328px available width.
- Mobile admin navigation block at x=16 y=16, **328×82px**, consisting of two **38px**-high rows. Preserve the actual compact mobile navigation instead of trying to fit the wide desktop sidebar onscreen.
- `Products` heading, subtitle `8 products · Inventory manag…` (truncated in the Figma node name; inspect displayed text for full wording). Full-width `+ Add Product` CTA **328×40px**, then Search **328×44px**.
- Inventory displayed as **six vertically stacked 328×144px cards** with about **16px spacing**, each with product details and an action row. Visible sample products in order: Golden Reverie, Rose Veil, Sauvage Elixir, Bleu de Chanel, Oud Wood, Dior Homme. Do not substitute a horizontally overflowing desktop table.
- Bottom copy: `Showing 1–6 of 8 products`. Figma frame does not show all eight items simultaneously; do not invent unseen card contents.

### 5.10 Admin / Orders / Mobile — `406:483` (NEW, VERIFIED)

- Mobile screen **360×1253px**, header **64px**, admin navigation **328×82px** at 16px inset. Heading `Orders`, subtitle `8 orders · Customer purchases…` (node name is truncated), Search control **328×44px**.
- **Six order summary cards**, each **328×131px** and separated by approximately **16px**. They contain order ID, customer/date text, status and actions instead of desktop table columns.
- Visible orders, in order: `#AR1048` (Emily Carter · 9 Nov 2026), `#AR1045` (Noah Bennett · 8 Nov 2026), `#AR1034` (Emily Carter · 6 Nov 2026), `#AR1030` (Mia Wilson · 4 Nov 2026), `#AR1021` (Emily Carter · 12 Oct 2026), `#AR1006` (Emily Carter · 28 Sep 2026).
- Footer copy: `Showing 1–6 of 8 orders`. Reuse order state and details dialog logic from desktop; a separately designed mobile order-details overlay was **not** found at the top level.

### 5.11 Admin / Discounts / Mobile — `407:417` (NEW, VERIFIED)

- Mobile screen **360×1356px**; header **360×64px**; admin navigation area **328×82px**. Title `Discounts`, subtitle `6 promotions · Manage campaigns`.
- Primary CTA `+ Create Discount` is full-width **328×40px** at content-relative y=202. Below it are **six promotion cards**, each **328×154px**, with roughly **16px vertical gaps**.
- Cards in order: `Black Friday Sale` (`All products`), `Dior Weekend` (`Brand: Dior`), `VIP Privilege` (`VIP customers`), `Big Order Bonus` (`Entire order`), `Chanel Special` (`Brand: Chanel`), and `Autumn Oud` (`Perfume: Oud Wood`). Each contains promotion title/benefit, scope, info row, and actions.
- Do not collapse the promotion cards into a generic list or replace them with desktop table columns. There is **no dedicated mobile Create Discount overlay** found in the top-level Mobile page; keep form responsive and flag any unprovided mobile arrangement as implementation guidance.

### 5.12 Admin / Reports / Mobile — `407:510` (NEW, VERIFIED)

- Mobile screen **360×1685px**. Shared header **64px**; admin navigation **328×82px**; page heading `Reports`, subtitle `Sales overview · Example data`.
- Period dropdown **328×76px** appears above metrics. KPI region **328×490px** contains **four vertically stacked 328×115px cards**, separated by **10px**: Revenue, Orders, Average order, Items sold.
- Below KPIs: `Revenue over time` card **328×210px**, chart region **300×145px**; `Order statuses` card **328×159px**; `Top-selling perfumes` card **328×159px**; `Discount usage` card **328×159px**.
- Sample rankings match the desktop conceptual reports: Dior Sauvage Elixir `18`, Bleu de Chanel `14`, Golden Reverie `12`, Tom Ford Oud Wood `9`; discounts Black Friday Sale `34`, Dior Weekend `12`, VIP Privilege `8`, Big Order Bonus `4`.
- Full-width `Export report` button **328×40px** near the page bottom. **Do not** merely scale the desktop two-column report; on mobile the sections stack in exactly this order.

### 5.13 Admin responsive implementation crosswalk (IMPLEMENTATION GUIDANCE)

| Desktop UI | Mobile counterpart | Responsive rule evidenced by Figma |
|---|---|---|
| Admin sidebar + wide main section | Compact admin navigation above content | Vertical restructuring, not horizontal scrolling |
| Product inventory/table | Six individual inventory cards | Product fields and actions grouped within 328px cards |
| Orders table with search/status/date range | Six order cards and search | Mobile screenshot does not display all desktop filter controls; do not invent them |
| Discounts table | Six promotion cards | Preserve title, scope, value/status/actions per card |
| Reports four KPI row, two chart panels, two ranking panels | Four vertical KPIs, revenue, status, top products, discounts | Preserve ordering and full-width sections |
| Order Details / Create Discount desktop overlays | No separate mobile overlay node identified | Adapt accessibly only as necessary and flag as extrapolation |

## 6. Content and imagery

**VERIFIED visible example product names:** Golden Reverie, Rose Veil, Midnight Oud, Neroli Bloom, Citrus Muse, Velvet Iris, Santal Dusk, Vanilla Noire. Store navigation text is in English. Price examples use **₴**, generally with spaced thousands groups such as `4 890 ₴`. Do not assume inconsistent sample prices across multiple screens indicate a deliberate price policy; use product data once integrated.

**Design asset policy:** Export the actual hero/photo/product fills and SVG icons from Figma (or reuse exact matching originals already in the repository). **Do not use a PNG of the entire Figma page as a substitute for HTML/CSS.** Do not replace imagery with stock pictures or approximate perfume bottles. Figma MCP temporary asset URLs are **not persistent production URLs**—save assets locally and use stable repository paths. Preserve crop, object-fit and aspect ratios.

**Suggested asset mapping convention (IMPLEMENTATION GUIDANCE):** `assets/hero/...`, `assets/products/<slug>...`, `assets/icons/...`; actual names can follow existing repository convention. Maintain mapping documentation so Codex can identify source file ↔ visible Figma image fill ↔ rendered element.

## 7. Semantic, reusable implementation (IMPLEMENTATION GUIDANCE)

- Inspect the current codebase first. This file describes design, not technology selection. For the user's web-tech lab the expected direction is semantic HTML, reusable templates/partials where appropriate, SCSS with BEM naming, and vanilla JavaScript modules; **do not silently add React, Tailwind or a new UI framework** because a Figma MCP example happened to emit React/Tailwind.
- Use appropriate `header`, `nav`, `main`, `section`, `article`, `aside`, `footer`, `form`, `label`, `button`, `table` elements. Actual comparisons can be a semantic table if it preserves the reference layout; on mobile ensure labels/values stay associated.
- Make controls functional according to the app's requirements: menu toggling, filters, sorting, pagination, form validation, cart quantity and checkout operations. Figma only establishes appearance and some interaction states; business behavior is defined in separate requirements/backend contracts.
- Shared templates/partials: site Header, Footer, Button, Input/Field Message, Product Card, Price, Dropdown, account form shell, reviews; separate Admin layout if required. Use a single source of truth for colors and typography.
- Match Figma at **1440px desktop** and **360px mobile** first, then handle widths between them responsibly. Avoid fixed page heights; screens should grow naturally with content.
- Accessibility: keyboard-accessible nav/dropdowns, visible focus, proper input labels, error descriptions, dialog focus management, meaningful image alt texts and correct button/link semantics. Don't sacrifice fidelity unnecessarily.
- The original Figma design can include mock placeholders; do not hardcode them as production backend responses. Preserve mock data when verifying visual layout only.

### 7.1 Suggested phased work order

1. Inventory existing files/dependencies, identify current routing and ownership.
2. Establish token styles and font loading (with licensing/source handled by the project).
3. Implement and verify shared components + both Header states and Footer variants.
4. Implement Home desktop/mobile. Compare actual browser screenshots with Figma references and correct discrepancies.
5. Implement Catalog, Compare, Registration, Sign In; verify per page.
6. Implement Details, Cart, Checkout, Profile; use the existing API architecture without redesigning the screens.
7. Implement review overlays and all four admin sections (Products, Orders, Discounts, Reports), including desktop admin dialogs and the four designed mobile admin layouts, only in the appropriate scope/branch.
8. Validate usability/responsiveness, collect explicit unresolved discrepancies.

## 8. Visual QA and acceptance checklist

- [ ] Fonts/weights/line heights match Lora and Inter definitions.
- [ ] All palette roles match the Figma HEX values and known aliases are resolved.
- [ ] Header desktop/mobile states correct; mobile opened/closed interaction works.
- [ ] Footer appears on appropriate pages, and **not** on Registration/Sign In.
- [ ] Site content width 1200px at 1440px and 328px at 360px where shown.
- [ ] Hero photo and product images are the exact asset/crop from Figma.
- [ ] Card variants and widths: 282px desktop in grids, 328px mobile; library reference is 300px.
- [ ] Catalog desktop 4×2 product grid and mobile vertical list with the correct order.
- [ ] Comparison desktop column table and mobile compact, stacked attribute arrangement.
- [ ] Buttons, inputs, dropdowns, prices and helper messages cover documented states.
- [ ] Registration and Sign In form structures are different, with correct fields and actions.
- [ ] Cart/checkout/profile and admin screens honor their own layouts.
- [ ] Desktop and mobile review dialogs behave like real accessible dialogs.
- [ ] Admin Products/Orders/Discounts/Reports have their **actual 360px mobile card/dashboard designs**, rather than inferred responsive layouts.
- [ ] Admin Create Discount and Order Details desktop dialogs match their dedicated Figma overlays.
- [ ] Browser screenshots taken at **1440px** and **360px** are compared side by side with Figma, then corrected.
- [ ] Any incomplete measurements or behaviors are listed as open questions, **not guessed**.

## 9. Unresolved items — verify before claiming pixel-perfect fidelity

This handoff was built from top-level Figma structure, selected nested metadata, token text, and several component design-context extractions. It is **not** a complete dump of every node's visual properties.

1. Exact colors/geometry for all Secondary/Ghost Button states, Hover/Disabled options, and Open Dropdown overlay placement.
2. The apparent duplicate `Ghost/Hover` button variant in Figma's component tree.
3. All field labels and placeholders in Registration/Sign In and all specific interactive states of those forms.
4. Precise opacity, stroke, corner radius, border and shadow of every section/card; only explicitly verified component measurements are authoritative.
5. For existing Admin Products `191:451`, inspect deeper table rows and control styles; for Admin Orders `392:610`, Discounts `394:707`, Reports `396:860` and the new overlays, section hierarchy and examples are now verified but detailed stroke/color, shadows and every row action still require screenshot-level QA.
6. Figma layout-grid overlay configuration, tablet breakpoints and responsive behaviors between 360px and 1440px.
7. Original image asset mapping and crop coordinates for each screen. Do not use expiring MCP links directly.
8. Functional/API rules (VIP status, discounts, payment, stock, delivery, auth) must come from project requirements and backend, not be inferred from design screenshots.

## 10. Codex startup instruction (copy into your Codex task)

> See the original Figma specification in sources/AROMA_FIGMA_CODEX_SPEC_UPDATED.md. It describes the live AROMA Figma file, source link, design tokens, desktop/mobile page nodes, components, dimensions and known gaps. Inspect the existing repository, available PNG references and locally exported assets. Produce a page/component/asset mapping and identify any conflicts or missing data before editing code. Follow the existing HTML/SCSS/JS stack and architecture (do not introduce React/Tailwind unless the repo already uses them). Implement incrementally using reusable components. Compare screenshots at 1440px and 360px with the Figma references. Do not redesign or invent undocumented values. Preserve teammates' out-of-scope work.

---

**Source verification:** Direct Figma MCP reads on 2026-11-24 **and refreshed against the live Figma document on 2026-11-25**. The refreshed inventory identifies 17 Desktop top-level frames and 15 Mobile top-level frames. New desktop nodes `392:610`, `392:934`, `394:707`, `394:1011`, `396:860`; new mobile nodes `406:390`, `406:483`, `407:417`, `407:510`. Detailed subtree inspection covered admin orders/discounts tables, discount form, order-details dialog and reports KPI/chart/list sections. Primary page IDs `1:2`, `1:3`, `1:5`, `1:6`; detailed design contexts on typography nodes `30:43`, `31:2`, components `39:20`, `66:160`, `95:621`, `116:1521`, `198:902`, `55:4`, `106:950`, `102:42`, and mobile Home `110:616`. Geometry and section names for the remaining pages were inspected from the corresponding Figma metadata nodes. When a property was not retrieved, it is explicitly noted above.
