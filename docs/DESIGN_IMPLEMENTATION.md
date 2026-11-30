# AROMA UI implementation map — November 25 Figma handoff

The attached `design/FIGMA_SOURCE_2026-11-25.md` contains node metadata (described as VERIFIED
from the owner's Figma MCP work). This package does **not** itself contain exported Figma assets.
Before pixel-matching, use a working Figma connection or request the original exports.

## Visual tokens
- `#F8F5EE` surface/light inverse, `#EEEADF` alt surface; `#28251E` primary text,
  `#77736E` muted, `#A47B45` accent, `#51483B` hover,
  `#D5D0C8` disabled, `#C83217` error, `#10A310` success.
- Lora headings: desktop h1/h2/h3 40/30/22; mobile 32/26/20; 120% line-height.
- Inter body 16/150%, caption 13/150%.
- 1440 reference desktop / 1200 content; 360 mobile / 328 content (16px gutters);
  product grid 4 x 282px with 24px gaps on desktop, single 328px card on mobile.
- Desktop header 92px; mobile 64px; mobile open menu; footer 100px.
  No footer on Sign In or Registration.
- Shared Button, Input/field messages, ProductCard, Price, Dropdown, Header/Footer,
  ReviewCard and dialogs. Honor instance dimensions.

## Frame index (Figma node IDs)
| Screen | Desktop | Mobile | Notes |
|---|---|---|---|
| Home | `41:2` | `110:616` | Hero, featured |
| Catalog | `61:44` | `110:640` | Filters/search/sort/pagination |
| Compare Perfumes | `62:133` | `110:667` | Two selected perfumes |
| Registration | `64:137` | `110:692` | no Footer |
| Sign In | `107:353` | `110:714` | no Footer |
| Perfume Details | `89:188` | `89:689` | gallery/notes/reviews |
| Cart | `89:202` | `89:816` | variants and summary |
| Checkout | `89:216` | `89:893` | design shows card; owner forbids cards |
| Profile | `89:230` | `89:1015` | history |
| Admin Products | `191:451` | `406:390` | no speculative mobile table |
| Admin Orders | `392:610` | `406:483` | details modal |
| Admin Discounts | `394:707` | `407:417` | only 2 business rules |
| Admin Reports | `396:860` | `407:510` | metrics from API |
| Write review dialog | `235:477` | `343:951` | purchase required |
| Review success dialog | `235:528` | `343:946` | confirmation |
| Admin Order Details | `392:934` | see updated Figma | backend-driven data |
| Admin Create Discount | `394:1011` | see updated Figma | **design reference only**; adapt to Edit Policy UI |

## Documented deviations from Figma (owner policy > visual prototype)
1. Checkout payment block: show read-only `Pay on Delivery`. Remove Card/Credit options and all card forms.
2. Admin Discounts: two editable rows `VIP discount`, `Large-order discount` only.
   Replace `Create Discount`/promotion targeting / scheduling / max-uses UI with an appropriately styled
   Edit Policy action. Avoid implementing Black Friday/Dior/Chanel promotion examples.
3. Guests can browse products and select variants and quantities on Product Details. Production
   Add to Cart requires authentication. A guest who attempts to add an item goes to Sign In with
   a validated same-origin return destination restricted to Product Details. After returning,
   the customer must explicitly confirm Add to Cart before FastAPI writes a cart line.
   FastAPI stores the signed-in account's cart in PostgreSQL. Checkout also requires sign-in.
   Production excludes guest carts, browser-storage fallback, and guest-cart merging.
   Development-only mock cart demonstrations remain isolated from production.
4. Review submission requires prior delivered purchase and user's own auth identity.
5. The Figma numeric KPI examples are static examples, not live production data.

## Build review checklist
- Compare reference-width screenshots at 1440 and 360 once actual assets/frames available.
- Test 360–390, 768, 1280+, and intermediate widths without fixed 1440px positioning.
- Verify font files/licenses/assets are appropriately sourced; no substituted generated hero images.
- Reusable components, error/loading/empty states, semantic labels and tables, keyboard dialogs.
- Confirm exact field strings from nested Figma nodes before claiming pixel-level completion.
