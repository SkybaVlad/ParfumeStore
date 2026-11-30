# AROMA Checkout — Desktop and Mobile Implementation Description

## Part A — Desktop implementation description

### Purpose and source

Implement the supplied AROMA fragrance-store checkout as a responsive UI. This description is intended to be handed to ChatGPT or another implementer. Part A describes “Checkout / Desktop”, frame 89:216, at 1440 × 1652 px. Part B describes “Checkout / Mobile”, frame 89:893, at 360 × 2415 px. Both source frames are in this Figma file, on their respective design pages. Measurements are CSS-pixel equivalents at 1×, relative to the top-left of the corresponding frame. Preserve each supplied reference while keeping unresolved cross-design differences explicit.

The captured state has contact and delivery information filled in except for Postcode. Postcode is visibly invalid with a “Required” message. Delivery and payment methods are selected. The order-submission button is disabled. Preserve this state in the initial reproduction.

## 1. Visual direction

A restrained, warm, premium fragrance-store aesthetic. Use a pale ivory page, slightly darker beige panels, dark brown-black text, elegant serif headings, and clean sans-serif UI text. The layout is airy and orderly. Panels are flat rectangular blocks with no visible borders or shadows. Only inputs and option/button controls have rounded corners. Do not introduce gradients, floating cards, extra promotional content, or additional navigation icons.

### Color palette

| **Role** | **Value** | **Usage** |
|---|---|---|
| Page / input background | #F8F5EE | Entire page, input interiors, text on dark controls |
| Panel surface | #EEEADF | Four form sections and order-summary panel |
| Primary ink | #28251E | Headings, body text, normal input borders, selected option fills |
| Muted ink | #77736E | Breadcrumb, supporting text, product metadata, placeholder, disabled-button text |
| Divider / disabled surface | #D5D0C8 | Summary rules and disabled Place Order background |
| Error | approximately #C83217 | Postcode border, alert icon, “Required” text |

### Typography

Use Lora for the wordmark and headings, and Inter for navigation, form fields, prices, and supporting copy. Load these font families explicitly rather than relying on browser defaults.

| **Element** | **Font** | **Size / line height** |
|---|---|---|
| Header wordmark | Lora Regular 400 | 30 / 36 px; visibly tracked lettering |
| Main title | Lora Regular 400 | 40 / 48 px |
| Section headings | Lora Medium 500 | 22 / 26 px |
| “Your Order” | Lora Regular 400 | 30 / 36 px |
| Total label and amount | Lora Medium 500 | 22 / 26 px |
| Navigation, field labels/values, product titles/prices, controls | Inter Regular 400 | 16 / 24 px |
| Breadcrumb and secondary copy | Inter Regular 400 | 13 / 20 px |
| Footer wordmark | Lora Regular 400 | 30 / 36 px |

## 2. Page structure and desktop geometry

Use this hierarchy: header; main containing introduction and a two-column checkout area; footer. The desktop content is 1200 px wide, centered with 120 px outer margins at a 1440 px viewport.

| **Region** | **X, Y** | **Width × height** |
|---|---|---|
| Header | 0, 0 | 1440 × 92 |
| Main | 0, 92 | 1440 × 1460 |
| Introduction | 120, 132 | 1200 × 80 |
| Form + summary row | 120, 244 | 1200 × 1244 |
| Left form column | 120, 244 | 720 × 1244 |
| Right order summary | 888, 244 | 432 × 668 |
| Footer | 0, 1552 | 1440 × 100 |

Main padding: 40 px top, 120 px horizontally, 64 px bottom. Introduction-to-columns gap: 32 px. Column gap: 48 px. Both columns align at the top. The summary ends well before the form; do not stretch it to the form height. The left column stacks its four panels with 24 px gaps. Prefer flex/grid and normal document flow over absolute positioning; the coordinates describe the reference, not a requirement to absolutely position everything.

## 3. Header

Height 92 px with 28 px vertical padding and 120 px horizontal padding. Transparent background over the page ivory. Vertically center both ends of the header.

At left, show the text wordmark “AROMA” at x=120, y=28, in Lora 30/36. Its reference width is 127 px, including letter spacing. At right, show a single-line navigation row at x=921, y=34, width 399 px. Navigation labels, in order: “Home”, “Catalog”, “Compare”, “Cart”, “Profile”. Use Inter 16/24 and 36 px gaps. All links have the same dark, regular-weight appearance; no active underline or badge is visible.

## 4. Introduction

Show “Checkout” at x=120, y=132. Below it, after 12 px, show the exact breadcrumb text “Cart / Delivery & payment / Confirmation” at y=192 in muted Inter 13/20. It is visually a simple text line, not a large progress indicator.

## 5. Shared form styling

Each section is a square-cornered #EEEADF panel with 24 px padding and a 16 px vertical gap between its immediate children. Inner full-width content is 672 px wide. Section headings are numbered.

Each ordinary field consists of a 24 px-high label, an 8 px gap, and a 44 px-high input, for a 76 px field group. Inputs have an ivory fill, 1 px dark border, 8 px radius, and 16 px horizontal inner padding. Values are vertically centered and use Inter 16/24. Two-field rows have a 24 px gap and two 324 px columns. There are no visible dropdown arrows, required asterisks, or placeholder icons in ordinary fields.

### 5.1 Contact information

Panel: x=120, y=244, 720 × 294 px.

Heading: “1. Contact information”. Stack these items with 16 px gaps:

- Label “Email address”; value “emily.carter@email.com”. Field group starts at x=144, y=310; input top is y=342.
- Label “Phone number”; value “+380 67 123 45 67”. Field group starts at y=402; input top is y=434.
- Supporting copy: “Your receipt and order updates will arrive by email.” at x=144, y=494, in muted 13/20 text.

### 5.2 Delivery address

Panel: x=120, y=562, 720 × 566 px.

Heading: “2. Delivery address”. Fields in order:

| **Row / starting Y** | **Label** | **Displayed content** | **Width** |
|---|---|---|---|
| 628 | First name | Emily | 324 px |
| 628, right column at x=492 | Last name | Carter | 324 px |
| 720 | Street address | 18 Khreshchatyk Street | 672 px |
| 812 | Apartment (optional) | Apartment 12 | 672 px |
| 904 | City | Kyiv | 324 px |
| 904, right column at x=492 | Postcode | Empty; placeholder “Enter postcode” | 324 px |
| 1028 | Country | Ukraine | 672 px |

Postcode error state: the 44 px input begins at y=936. Use the normal ivory interior but change the border to the error color. The placeholder is muted. Beneath the input, leave 8 px then show a 24 px row at y=988: a 24 × 24 px circular exclamation alert icon followed by “Required” in error-colored Inter 16/24, with an 8 px gap. This makes the City/Postcode row 108 px tall, rather than 76 px. City remains top-aligned with Postcode. The next Country field starts 16 px below that full error row. Country is shown as a plain field with no visible select chevron.

### 5.3 Delivery method

Panel: x=120, y=1152, 720 × 174 px.

Heading: “3. Delivery method”. At x=144, y=1218, show a full-width 672 × 48 px dark control with 8 px corners. Center the ivory label exactly: “●  Simple delivery · Complimentary”. The filled-dot marker communicates the selected state. Below, at y=1282, show muted 13/20 text: “Nova Poshta courier · 2–3 working days”. Do not add an extra delivery-price row to the summary; none is displayed in the reference.

### 5.4 Payment method

Panel: x=120, y=1350, 720 × 138 px.

Heading: “4. Payment method”. At x=144, y=1416, show a 672 × 48 px dark selected-option control with 8 px corners. Center the ivory label “●  Pay on delivery”. No card-entry fields or other payment choices are visible.

## 6. Order summary

Panel: x=888, y=244, 432 × 668 px, beige background, 24 px padding. Content width 384 px. Stack immediate children with 20 px gaps. It is top-aligned with the contact panel. No sticky behavior is established by the static design.

### Heading and products

“Your Order” at x=912, y=268 in Lora 30/36.

Two product rows, each 384 × 80 px, start at y=324 and y=424. Each has a 72 × 80 px square-cornered product photo on the left and a text stack 16 px to its right. Reuse the source image assets: the first shows a golden perfume bottle on a warm cream background, and the second a pale pink perfume bottle on a blush background. Do not substitute icons or draw generic bottles when the actual assets are available. Source image layers: 89:549 and 89:555.

Product text starts at x=1000. Each text stack uses 4 px gaps:

1. “Golden Reverie” — Inter 16/24; “50 ml · Qty 1” — muted 13/20; “4 890 ₴” — Inter 16/24.
2. “Rose Veil” — Inter 16/24; “50 ml · Qty 1” — muted 13/20; “4 890 ₴” — Inter 16/24.

No quantity steppers, remove links, ratings, or product-option controls are shown.

### Totals and submission

After the second product row:

- Divider at x=912, y=524, 384 × 1 px, #D5D0C8.
- Subtotal row at y=545, 24 px high: “Subtotal” at left, “9 780 ₴” right-aligned.
- Discount row at y=589, 24 px high: “Discount” at left, displayed amount “238  ₴ ” right-aligned (the source includes extra whitespace; the visible amount is 238 ₴).
- Divider at y=633, 384 × 1 px.
- Total row at y=654, 26 px high: “Total” left and “9 780 ₴” right, both Lora Medium 22/26.
- “Taxes included” at y=700, muted Inter 13/20.
- Disabled “Place Order” button at x=912, y=740, 384 × 48 px. Radius 8 px; #D5D0C8 fill; muted Inter 16/24 label, centered. No icon.
- Explanation at y=808: “Enter your postcode to place your order.” in primary ink, Inter 13/20.
- Legal copy at y=848, width 384 px, wrapping to two 20 px lines: “By placing an order, you agree to our Terms & Conditions and Privacy Policy.” Use muted 13/20. No visible underline is present in the reference.

### Pricing inconsistency to resolve before production

The source shows a subtotal of 9 780 ₴, a discount of 238 ₴, and a total of 9 780 ₴. These do not reconcile if the discount is deducted: that would produce 9 542 ₴. For a screenshot-faithful implementation, preserve the displayed values. For a transactional implementation, obtain the intended pricing rule and calculate totals from a single authoritative source. Do not silently invent a reason or change the reference values.

## 7. Footer

The footer begins at y=1552 and is 100 px tall, with 32 px vertical and 120 px horizontal padding. Show only “AROMA” at x=120, y=1584 in dark Lora Regular 30/36. Its reference width is 108 px, less tracked than the header wordmark. Keep the ivory page background; no divider, extra links, or social icons are visible. The main content ends at y=1488, leaving 64 px before the footer.

## 8. Implementation behavior and accessibility

The static source establishes visual states, not working navigation, submission endpoints, hover/focus states, or a complete validation contract. The following are implementation recommendations, not additional visible source requirements:

- Use semantic header, navigation, main, form, fieldset/legend (or equivalently labeled sections), order-summary aside, and footer elements.
- Associate every label with its input. Use email and telephone input types and appropriate autocomplete attributes for name, address, city, postcode, and country. Apartment is explicitly optional.
- Initialize the fields to the displayed sample values. Initialize Postcode empty and invalid. Connect its error message with aria-describedby and set aria-invalid=true while invalid; do not communicate errors only through color.
- Use actual disabled semantics for Place Order in the initial state. No submission should occur while it is disabled. Validate postcode and other required checkout data using the real business rules, which are not specified by this design.
- Once all necessary information is valid, an enabled submission state is needed, but its precise appearance is not supplied. A dark control matching the existing primary palette is a reasonable proposal, not an observed design state.
- Represent delivery and payment choices with accessible selected-option semantics, rather than relying on a text bullet alone. Only one choice in each group is visible.
- Make navigation and legal destinations genuine links once their actual routes are known. Routes and backend/payment integrations are not supplied. Do not invent successful checkout behavior.
- Provide clear keyboard focus indicators and meaningful product-image alt text. Preserve reading order: introduction, form sections, summary, footer.
- Store currency amounts numerically and format them consistently with space-separated thousands and the ₴ symbol. Resolve the source discount discrepancy before connecting live payment logic.

## 9. Responsive guidance — see supplied mobile reference in Part B

A concrete 360 px mobile design is now documented in Part B and takes precedence over the earlier speculative mobile guidance. Match Part A at 1440 px and Part B at 360 px. Use a max-width 1200 px desktop container, normal document flow, fluid widths, and content-driven heights. The exact breakpoint and intermediate/tablet layouts remain implementation decisions. Do not treat either source frame’s full-page height as a fixed viewport height or clip the footer.

## 10. Acceptance checklist

- At 1440 px width, reproduce the 120 px margins, 720/432 px columns, 48 px column gap, panel coordinates, and measured type scale.
- Match all supplied labels, values, product names, supporting copy, punctuation, and currency amounts.
- Preserve the empty Postcode error state and disabled Place Order state.
- Reuse both existing product photographs; avoid new decorative assets.
- Keep panels flat and square, with 8 px rounding only on the specified controls.
- Maintain all four form sections, the complete summary, and the minimal header and footer.
- Do not add new checkout fields, payment methods, coupons, account prompts, shipping costs, or UI that is not present in the source.
- Keep recommendations and unresolved production questions separate from the screenshot-faithful visual implementation.

---

## Part B — Mobile implementation description

### B1. Source, scope, and shared styling

Implement the supplied “Checkout / Mobile” frame, 89:893, on the mobile-design page. The source is 360 × 2415 px. All mobile coordinates below are relative to this frame at 1×. This is a full scrolling page, not a 2415 px-tall fixed browser viewport. Keep content in normal document flow and do not clip the footer.

Use the same premium, warm, minimal AROMA visual language as Part A: #F8F5EE page and input interiors, #EEEADF panel surfaces, #28251E primary text and selected controls, #77736E supporting text, #D5D0C8 dividers and disabled surface, and approximately #C83217 for validation errors. No shadows, gradients, or new decorative content. Panels stay square-cornered; inputs and controls retain 8 px rounding.

The mobile reference shows the same sample customer details and missing-postcode error as desktop, with selected delivery/payment methods and a disabled Place Order button. Use the mobile-specific copy and summary rows described below rather than blindly copying every desktop string.

### B2. Mobile page layout

The whole page is a single column with 16 px outer gutters. Panels are 328 px wide. Their content is inset a further 16 px, giving 296 px-wide fields and controls at x=32. Stack every field, including First name/Last name and City/Postcode; there are no paired horizontal field columns at 360 px.

| **Region** | **X, Y** | **Width × height** |
|---|---|---|
| Header | 0, 0 | 360 × 64 px |
| Main | 0, 64 | 360 × 2251 px |
| Introduction | 16, 88 | 328 × 70 px |
| Form and summary stack | 16, 182 | 328 × 2093 px |
| Four-section form stack | 16, 182 | 328 × 1408 px |
| Contact panel | 16, 182 | 328 × 304 px |
| Delivery address panel | 16, 510 | 328 × 740 px |
| Delivery method panel | 16, 1274 | 328 × 164 px |
| Payment method panel | 16, 1462 | 328 × 128 px |
| Order summary panel | 16, 1614 | 328 × 661 px |
| Footer | 0, 2315 | 360 × 100 px |

Main padding is 24 px top, 16 px horizontally, and 40 px bottom. Introduction-to-form gap is 24 px. The four form panels have 24 px gaps; there is another 24 px gap between the payment panel and the summary. Unlike desktop, the order summary is below all form sections, not alongside them. It is fully expanded, not an accordion. There is no floating bottom submission bar in the supplied design.

### B3. Mobile typography

Keep body/UI font sizes readable rather than scaling the desktop page down as an image.

| **Element** | **Mobile type specification** |
|---|---|
| Header wordmark | Lora Regular 400, 30 px / 36 px, 16% letter spacing (about 4.8 px) |
| Checkout title | Lora Regular 400, 32 px, 120% line height; reference box 38 px tall |
| Four section headings | Lora Medium 500, 20 px / 24 px |
| Your Order heading | Lora Regular 400, 26 px, 120% line height; reference box 31 px tall |
| Total label and value | Lora Medium 500, 20 px / 24 px |
| Labels, field values, option text, product titles/prices, ordinary totals, button | Inter Regular 400, 16 px / 24 px |
| Breadcrumb, helper copy, metadata, taxes, legal text | Inter Regular 400, 13 px, 150% line height; reference uses approximately 20 px line boxes |
| Footer wordmark | Lora Regular 400, 30 px / 36 px, no added letter spacing |

### B4. Header and introduction

The 64 px header has 14 px vertical and 16 px horizontal padding. Place “AROMA” at x=16, y=14, with a 127 × 36 px text box. Replace the five visible desktop navigation links with a menu icon at x=320, y=20, in a 24 × 24 px box. Its visible hamburger artwork is approximately 16 × 14 px, inset at x=324, y=25. Keep the icon dark against the ivory page. No cart badge or other header controls are shown.

The source only supplies the closed-menu appearance. The expanded menu layout, animation, and routes are not specified. For a working implementation, use a real button with an accessible name such as “Open menu”; any enlarged invisible touch area must not change the visible layout. Do not invent the open-menu appearance as if it were part of this reference.

Introduction starts 24 px below the header: “Checkout” at x=16, y=88, width 328 px, using mobile title typography. After 12 px, place “Cart / Delivery & payment / Confirmation” at x=16, y=138, in muted 13 px text. The breadcrumb fits on one line in the supplied 360 px frame. The first panel starts at y=182, 24 px after the introduction.

### B5. Shared mobile field and panel rules

The four form panels have 20 px top/bottom padding and 16 px side padding. Their immediate children use 16 px gaps. Each ordinary field group is 296 × 76 px: 24 px label, 8 px gap, 44 px input. Input fill is ivory, border 1 px primary ink, corner radius 8 px, horizontal inner padding 16 px, and text Inter 16/24. Text begins visually around x=49 after the border and inset. Do not add arrows to Country, asterisks to labels, or extra leading icons.

Postcode is a 108 px-high group because it includes an extra error row. The alert message is in normal flow and must push subsequent content down rather than overlap it.

### B6. Contact information

Panel: x=16, y=182, 328 × 304 px. Heading “1. Contact information” at x=32, y=202, 296 × 24 px.

| **Item** | **Position / size** | **Exact content** |
|---|---|---|
| Email field group | x=32, y=242, 296 × 76 px | Label “Email address”; value “emily.carter@email.com” |
| Email input | x=32, y=274, 296 × 44 px | Value text top y=284 |
| Phone field group | x=32, y=334, 296 × 76 px | Label “Phone number”; value “+380 67 123 45 67” |
| Phone input | x=32, y=366, 296 × 44 px | Value text top y=376 |
| Supporting copy | x=32, y=426, 296 × 40 px | “Your receipt and order updates will arrive by email.” |

The supporting copy wraps to two lines on mobile; do not force it onto one line or truncate it. The panel ends at y=486, followed by a 24 px gap.

### B7. Delivery address

Panel: x=16, y=510, 328 × 740 px. Heading “2. Delivery address” at x=32, y=530. All seven fields stack full-width at x=32 and width 296 px, with 16 px gaps.

| **Label** | **Group top Y** | **Input top Y** | **Displayed content** |
|---|---|---|---|
| First name | 570 | 602 | Emily |
| Last name | 662 | 694 | Carter |
| Street address | 754 | 786 | 18 Khreshchatyk Street |
| Apartment (optional) | 846 | 878 | Apartment 12 |
| City | 938 | 970 | Kyiv |
| Postcode | 1030 | 1062 | Empty; placeholder “Enter postcode” |
| Country | 1154 | 1186 | Ukraine |

Postcode input is 296 × 44 px and uses the error-colored 1 px border. Its placeholder uses muted ink. At x=32, y=1114, after an 8 px gap below the input, show a 24 px circular alert icon and the error text “Required” at x=64, y=1114, both in the error color. Icon-to-text gap is 8 px. The postcode group ends at y=1138; Country begins 16 px later. Country input ends at y=1230, followed by 20 px panel bottom padding. No field is hidden on mobile.

### B8. Delivery method

Panel: x=16, y=1274, 328 × 164 px. Heading “3. Delivery method” at x=32, y=1294. At x=32, y=1334, show a 296 × 48 px dark control with 8 px corners and centered ivory text exactly “●  Simple delivery · Free”. This differs from the desktop label, which says “Complimentary”. Preserve each reference’s wording for visual reproduction; both convey zero-cost delivery.

At x=32, y=1398, show “Nova Poshta courier · 2–3 working days” in muted Inter 13 px. It occupies one approximately 20 px line in the supplied frame. The delivery option is selected. No additional choices or shipping instructions are shown.

### B9. Payment method

Panel: x=16, y=1462, 328 × 128 px. Heading “4. Payment method” at x=32, y=1482. At x=32, y=1522, show a 296 × 48 px dark selected-option control with 8 px corners and the centered ivory label “●  Pay on delivery”. There are no card fields or other payment methods.

### B10. Mobile order summary

Panel: x=16, y=1614, 328 × 661 px. Unlike the four form panels, use 24 px top/bottom padding and 16 px horizontal padding. Stack immediate children with 20 px gaps. Content width is 296 px.

Heading “Your Order” at x=32, y=1638, using Lora Regular 26 px in a 31 px-high text box.

#### Product rows

Two product rows start at x=32, y=1689 and x=32, y=1789. Each row is 296 × 80 px. Keep the photos 72 × 80 px rather than shrinking them. Use the existing Golden Reverie and Rose Veil photographs from mobile layers 89:938 and 89:944. They show the same warm gold and blush-pink perfume imagery as desktop. No rounded image corners or extra borders are shown.

The text starts 16 px after each image, at x=120, in a 208 px-wide stack with 4 px gaps:

- First row: “Golden Reverie” at y=1689; “50 ml · Qty 1” at y=1717; “4 890 ₴” at y=1741.
- Second row: “Rose Veil” at y=1789; “50 ml · Qty 1” at y=1817; “4 890 ₴” at y=1841.

Use Inter 16/24 for titles and prices, and muted Inter 13/20 for size and quantity. Do not add edit, remove, or quantity controls.

#### Totals and disabled submission

| **Item** | **Position / size** | **Content and style** |
|---|---|---|
| First divider | x=32, y=1889, 296 × 1 px | #D5D0C8 |
| Subtotal row | x=32, y=1910, 296 × 24 px | “Subtotal” left; “9 780 ₴” right; Inter 16/24 |
| Delivery row | x=32, y=1954, 296 × 24 px | “Delivery” left; “Free” right; Inter 16/24 |
| Second divider | x=32, y=1998, 296 × 1 px | #D5D0C8 |
| Total row | x=32, y=2019, 296 × 24 px | “Total” left; “9 780 ₴” right; Lora Medium 20/24 |
| Tax note | x=32, y=2063, 296 × 20 px | “Taxes included”; muted Inter 13/20 |
| Disabled submit button | x=32, y=2103, 296 × 48 px | “Place Order”; #D5D0C8 fill, muted centered Inter 16/24, 8 px radius |
| Disabled-state explanation | x=32, y=2171, 296 × 20 px | “Enter your postcode to place your order.”; primary ink, Inter 13/20 |
| Legal copy | x=32, y=2211, 296 × 40 px | “By placing an order, you agree to our Terms & Conditions and Privacy Policy.”; muted Inter 13/20, two lines |

Right-align all amounts to x=328. The button is part of the summary in document flow, not fixed to the viewport. Preserve its disabled state while postcode is empty. Keep the complete legal text and no visible underlines, matching the source.

#### Important desktop/mobile content difference

The mobile reference has “Delivery — Free” and no Discount row. The desktop reference instead shows “Discount — 238 ₴” and no delivery row, while retaining the same total. Do not copy the desktop discount row into the mobile reproduction, and do not silently remove it from the desktop reproduction. For a real responsive checkout, pricing data should not change merely because viewport width changes. Treat this as a cross-design inconsistency requiring a product/pricing decision before production, in addition to the desktop arithmetic issue documented in Part A. Mobile’s displayed subtotal plus free delivery does reconcile with its total of 9 780 ₴.

### B11. Footer

Summary ends at y=2275. Keep 40 px main bottom padding before the footer starts at y=2315. Footer height is 100 px with 32 px vertical and 16 px horizontal padding. Show only “AROMA” at x=16, y=2347, in Lora Regular 30/36 with no added tracking, text box 108 × 36 px. Keep the ivory background; no footer rule, legal navigation, or social icons are shown.

### B12. Responsive implementation contract

The supplied references now establish two concrete targets: desktop at 1440 × 1652 and mobile at 360 × 2415. This mobile section supersedes Part A’s earlier speculative narrow-screen guidance wherever a mobile design is now available. Reuse one semantic checkout data model and shared components; apply responsive layout/type/padding changes rather than maintaining unrelated checkout behavior.

Observed changes from desktop to mobile:

- Header height 92 → 64 px; horizontal gutters 120 → 16 px; desktop navigation becomes a menu icon.
- Main top padding 40 → 24 px and bottom padding 64 → 40 px.
- Title 40 → 32 px; section headings and totals 22 → 20 px; summary heading 30 → 26 px. Body/UI text stays 16 px, and supporting copy stays 13 px.
- Two checkout columns become one; summary moves below payment with a 24 px gap.
- Panels become 328 px wide; four form panels use 20 px vertical / 16 px horizontal padding. Summary uses 24 px vertical / 16 px horizontal padding.
- All fields become 296 px wide. Previously paired fields stack with 16 px gaps. Input height stays 44 px and option/button height stays 48 px.
- Product photos remain 72 × 80 px with 16 px text gaps. Helper and legal text wrap naturally.
- Mobile uses “Simple delivery · Free” and “Delivery — Free”; desktop’s distinct strings and pricing mismatch remain documented rather than silently normalized.

No exact breakpoint, tablet layout, expanded-menu design, sticky behavior, or enabled-submission appearance is supplied. Choose a breakpoint based on available content width, avoiding overflow; identify that choice as an implementation decision. At 360 px, use the measured mobile values. At 1440 px, use Part A. Between targets, allow fluid widths and content-driven heights. Do not shrink text or scale the entire frame to fit. Keep 16 px mobile outer gutters and let panel/content widths follow the available width on nearby phone sizes. Do not hard-code page/panel heights if that would clip larger text, localization, or dynamic error messages.

Accessibility and validation recommendations in Part A apply to mobile too: associated labels, meaningful autocomplete, correct email/tel inputs, accessible error associations, selected-option semantics, true disabled submission, visible keyboard focus, and product-image alternative text. Use an appropriate postcode keyboard/input mode only after confirming actual supported postal formats. Menu and legal destinations and checkout/backend behavior still require real routes and business rules; the static design does not establish them.

### B13. Mobile acceptance checklist

- At 360 px width, match 16 px page gutters, 328 px panels, 296 px inner controls, and the measured single-column order.
- Include all four numbered sections, every field, both products, complete summary, and minimal header/footer.
- Use the supplied mobile typography without reducing the 16 px UI/body text.
- Preserve all sample customer values, the empty Postcode error with “Required”, selected methods, and disabled Place Order button.
- Preserve the mobile “Free” delivery wording and Delivery row, not the desktop Discount row.
- Keep both product photographs at 72 × 80 px and all action controls at 48 px high.
- Allow the contact helper and legal copy to wrap; no clipping, overlaps, hidden content, or horizontal overflow.
- Keep the summary expanded below payment and the submit button in normal flow.
- Validate both reference widths independently and resolve the documented cross-design pricing inconsistency before production.
