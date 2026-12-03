# AROMA Profile — Desktop and Mobile Implementation Description

## Part A — Desktop implementation description

### Purpose and source

Implement the supplied AROMA customer-profile page as a responsive UI. This document is separate from checkout and intended for ChatGPT or another implementer. Part A describes desktop frame 89:230 at 1440 × 1870 px. Part B describes mobile frame 89:1015 at 360 × 2594 px. Both versions are included here.

Source: “Profile / Desktop”, frame 89:230. Reference size: 1440 × 1870 px. Measurements are CSS-pixel equivalents at 1×, relative to the frame’s top-left. Use flex/grid and normal document flow; coordinates describe the visual target, not a requirement for absolute positioning.

Initial state: signed in as Emily Carter. Profile is active in global navigation. Personal Details is selected in the sidebar. The editable Personal Information form and Order History are visible together. Exactly four orders appear, newest first: Processing, Shipped, Delivered, Cancelled. The first order is already expanded inline. Do not hide history just because Personal Details is selected.

## 1. Visual direction and tokens

A restrained, warm, premium fragrance-store aesthetic: ivory page, beige panels, dark brown-black text, elegant serif headings, clean sans-serif UI text, and generous whitespace. No avatars, product photographs, illustrations, shadows, gradients, or card outlines are visible. Do not add them.

| **Role** | **Color** | **Usage** |
|---|---|---|
| Page / control surface | #F8F5EE | Page, inputs, outlined buttons, status badges |
| Panel surface | #EEEADF | Sidebar, personal-information panel, order cards |
| Primary ink | #28251E | Most text, borders, primary-button fills |
| Muted ink | #77736E | Welcome, membership, helper, product summaries, shipping/payment details |
| Accent gold | #A47B45 | Active global Profile link, Processing status |
| Cancellation red | #C83217 | Cancelled status text |

Panels and status badges have square corners, no border, and no shadow. Inputs and buttons use 8 px rounding. Do not introduce pill badges or green delivered statuses.

### Typography

Load Lora and Inter explicitly.

| **Element** | **Font** | **Size / line height** |
|---|---|---|
| Header wordmark | Lora Regular 400 | 30 / 36 px, 16% tracking (about 4.8 px) |
| My Profile title | Lora Regular 400 | 40 / 48 px |
| Personal Information / Order History | Lora Regular 400 | 30 / 36 px |
| Customer name / Order Details | Lora Medium 500 | 22 px / 120%; reference box about 26 px |
| Navigation, form, buttons, welcome, order metadata/prices | Inter Regular 400 | 16 / 24 px |
| Membership, helper, status, shipping/payment, preparation note | Inter Regular 400 | 13 px / 150%; reference line box about 20 px |
| Footer wordmark | Lora Regular 400 | 30 / 36 px, no added tracking |

## 2. Overall desktop geometry

The 1440 px-wide page has a centered 1200 px content area and 120 px outer margins. Header, main, and footer stack without gaps.

| **Region** | **X, Y** | **Width × height** |
|---|---|---|
| Header | 0, 0 | 1440 × 92 px |
| Main | 0, 92 | 1440 × 1678 px |
| Introduction | 120, 132 | 1200 × 84 px |
| Account row | 120, 248 | 1200 × 1458 px |
| Sidebar | 120, 248 | 240 × 366 px |
| Main content column | 408, 248 | 912 × 1458 px |
| Personal Information panel | 408, 248 | 912 × 384 px |
| Order History region | 408, 664 | 912 × 1042 px |
| Footer | 0, 1770 | 1440 × 100 px |

Main padding: 40 px top, 120 px horizontally, 64 px bottom. Introduction-to-account-row gap: 32 px. Sidebar-to-content gap: 48 px. Top-align sidebar and form. The sidebar must not stretch to the order-history height. Main content has 32 px between the form panel and Order History. Last card ends at y=1706, leaving 64 px before the footer.

## 3. Header

Header height 92 px; padding 28 px vertically and 120 px horizontally. Transparent over the ivory page. “AROMA” is at x=120, y=28, in a 127 × 36 px box using tracked Lora 30/36.

Right-side navigation starts at x=921, y=34, width 399 px, height 24 px. Labels: Home, Catalog, Compare, Cart, Profile. Use Inter 16/24 and 36 px gaps. Profile is #A47B45; all other links are primary ink. No bold active state or underline. No cart badge, avatar, menu icon, or other header controls.

## 4. Introduction

“My Profile” is at x=120, y=132, Lora 40/48. After 12 px, show “Welcome back, Emily. Your fragrance story continues.” at x=120, y=192, muted Inter 16/24. No breadcrumb or page-level action is shown. Account content starts at y=248, 32 px below the introduction.

## 5. Sidebar

Beige block at x=120, y=248, 240 × 366 px. Padding 24 px on all sides, inner width 192 px, immediate-child gap 12 px.

- “Emily Carter”: x=144, y=272, 192 × 26 px, Lora Medium 22 px.
- “Member since September 2026”: x=144, y=310, 192 × 40 px, muted Inter 13/20. Wrap to two lines.
- Four 192 × 48 px controls at x=144, centered labels in Inter 16/24. Control content padding: 12 px vertical / 20 px horizontal.

| **Control** | **Top Y** | **Appearance** |
|---|---|---|
| Personal Details | 362 | Selected dark fill, ivory text, 8 px radius |
| Order History | 422 | Transparent, no border, dark text |
| Addresses | 482 | Transparent, no border, dark text |
| Sign Out | 542 | Transparent, no border, dark text; not red |

No icons or dividers. Keep Personal Details selected while history is visible. Other entries’ navigation, scrolling, or switching behavior is not established by the static source.

## 6. Personal Information panel

At x=408, y=248, size 912 × 384 px, beige fill, square corners, no stroke/shadow. Padding 24 px; inner width 864 px. Immediate-child gap 20 px.

“Personal Information”: x=432, y=272, 864 × 36 px, Lora Regular 30/36.

### Field grid

Two columns, each 420 px wide, separated by 24 px. Left x=432; right x=876. Two rows of 76 px-high field groups at y=328 and y=424, separated by 20 px.

| **Label** | **Group X, Y** | **Initial value** | **Input top Y** |
|---|---|---|---|
| First name | 432, 328 | Emily | 360 |
| Last name | 876, 328 | Carter | 360 |
| Email address | 432, 424 | emily.carter@email.com | 456 |
| Phone number | 876, 424 | +380 67 123 45 67 | 456 |

Each group has a 24 px label, 8 px gap, and 420 × 44 px input. Inputs: ivory fill, 1 px primary-ink border, 8 px radius, 16 px horizontal inset. Label and value use Inter 16/24. Values are vertically centered, with visible text starting around x=449 or x=893 and y=370 or y=466. All fields are filled and normal, with no error, placeholder, asterisk, icon, validation checkmark, or password field.

### Helper and save button

Helper at x=432, y=520, 864 × 20 px: “We use these details for order updates and delivery.” Use muted Inter 13/20.

Save Changes button: x=432, y=560, 213 × 48 px. Dark fill, ivory centered Inter 16/24 label, 8 px corners, no icon/border. Label box starts around x=484, y=572. It appears enabled; no disabled, loading, success, or error state is shown. Keep it left-aligned and not full-width. Panel ends at y=632 after 24 px bottom padding.

## 7. Order History structure and shared card styling

Region starts at x=408, y=664, width 912 px. Heading “Order History” uses Lora Regular 30/36. Below it, after 20 px, stack four beige cards with 20 px gaps. No filters, tabs, search, pagination, or empty state.

| **Order** | **Card X, Y** | **Size** | **State** |
|---|---|---|---|
| #AR1048 | 408, 720 | 912 × 362 px | Processing, expanded inline |
| #AR1034 | 408, 1102 | 912 × 188 px | Shipped, Track Order action |
| #AR1021 | 408, 1310 | 912 × 188 px | Delivered, View Order action |
| #AR1006 | 408, 1518 | 912 × 188 px | Cancelled, View Details action |

All cards: 24 px padding, 864 px inner width at x=432, 16 px gaps between immediate children, square corners, no border/shadow.

First row: 864 × 36 px, order number/date at left in primary Inter 16/24; status badge at right. Keep 24 px between flexible metadata and badge. Metadata aligns to the top of the row. Badge is 130 × 36 px at x=1166, ivory fill, square corners, no border, 8 px padding. Status text is left-aligned at x=1174, Inter 13/20, in a 114 px-wide text box. Processing text is gold; Shipped/Delivered dark; Cancelled red. Do not center the text or make pill badges.

Second row: 864 × 24 px. Product summary left in muted Inter 16/24; amount right in dark Inter 16/24, with 24 px minimum gap. Amounts right-align to x=1296. Format thousands with spaces and use ₴.

Collapsed-card action buttons: 180 × 48 px at x=432, ivory fill, 1 px dark border, 8 px radius, centered dark Inter 16/24, no icons.

## 8. Expanded order #AR1048 — Processing

Card: x=408, y=720, 912 × 362 px. Render these children with 16 px gaps:

1. Header at y=744, height 36 px: “#AR1048 · 9 November 2026”. Processing badge at x=1166, y=744; text y=752.
2. Summary at y=796, height 24 px: “Golden Reverie · Rose Veil” left, “9 780 ₴” right.
3. “Order Details” at x=432, y=836, width 864 px, height about 26 px, Lora Medium 22 px.
4. Item details at x=432, y=878, 864 × 48 px, Inter 16/24. Render exactly two adjacent lines (not spaced paragraphs):

| **Line** | **Exact text** |
|---|---|
| 1 | Golden Reverie · 50 ml · Qty 1 — 4 890 ₴ |
| 2 | Rose Veil · 50 ml · Qty 1 — 4 890 ₴ |

1. Shipping/payment block at y=942, height 80 px. Two 420 px columns, 24 px gap. All text muted Inter 13/20, with four adjacent lines in each column, no extra paragraph gaps or bold labels.

| **Line** | **Left column, X=432** | **Right column, X=876** |
|---|---|---|
| 1 | Deliver to | Standard delivery · Free |
| 2 | Emily Carter | Estimated arrival: 12–13 November |
| 3 | 18 Khreshchatyk Street, Apt 12 | Visa ending 4242 · Paid |
| 4 | Kyiv, 01001, Ukraine | Total: 9 780 ₴ |

1. Preparation note at x=432, y=1038, 864 × 20 px: “Your order is being carefully prepared.” Primary Inter 13/20. Card ends y=1082 after 24 px padding.

No expand/collapse chevron, Hide Details control, tracking button, timeline, product thumbnail, or payment logo is shown in this expanded card. Do not invent one. Both item prices sum to 9 780 ₴.

## 9. Remaining orders

### #AR1034 — Shipped

Card: x=408, y=1102, 912 × 188 px.

- Header y=1126: “#AR1034 · 6 November 2026”. Badge x=1166, y=1126 says “Shipped” in dark ink; text top y=1134.
- Summary y=1178: “Santal Dusk · 50 ml” left; “5 790 ₴” right.
- Track Order outlined button: x=432, y=1218, 180 × 48 px; label y=1230.
- Card ends at y=1290; next card 20 px below.

### #AR1021 — Delivered

Card: x=408, y=1310, 912 × 188 px.

- Header y=1334: “#AR1021 · 12 October 2026”. Badge x=1166, y=1334 says “Delivered” in dark ink; text y=1342. Do not use green.
- Summary y=1386: “Golden Reverie · 50 ml” left; “4 890 ₴” right.
- View Order outlined button: x=432, y=1426, 180 × 48 px; label y=1438.
- Card ends y=1498; next card 20 px below.

### #AR1006 — Cancelled

Card: x=408, y=1518, 912 × 188 px.

- Header y=1542: “#AR1006 · 28 September 2026”. Badge x=1166, y=1542 says “Cancelled” in #C83217; text y=1550.
- Summary y=1594: “Citrus Muse · 50 ml” left; “3 950 ₴” right.
- View Details outlined button: x=432, y=1634, 180 × 48 px; label y=1646.
- Card ends y=1706.

Preserve distinct actions and statuses. Do not make all action labels identical, add cancellation controls, or invent a refund state.

## 10. Footer

At y=1770, height 100 px, padding 32 px vertically / 120 px horizontally. Show only “AROMA” at x=120, y=1802 in dark Lora Regular 30/36, no tracking, 108 × 36 px text box. Ivory background; no divider, social icons, legal links, or other footer content.

## 11. Data and cross-page consistency

Preserve all supplied customer details, dates, order numbers, products, statuses, amounts, and shipping/payment facts. Do not regenerate dates based on the current day. Keep the four orders newest first.

The expanded historical order has postcode 01001, “Standard delivery · Free”, and “Visa ending 4242 · Paid”. The checkout design elsewhere has an unfinished postcode and selected pay-on-delivery. Do not overwrite historical order facts with checkout form state or assume these are the same transaction. Store historical order details separately from editable profile data so a later account change does not rewrite past orders.

This profile order’s visible pricing reconciles: 4 890 ₴ + 4 890 ₴ = 9 780 ₴, with free delivery. There is no Discount row here; do not import checkout’s pricing inconsistency or extra summary rows.

## 12. Implementation behavior and accessibility

The static reference defines appearance and initial state, not routes, endpoints, persistence, validation rules, transitions, or hover/focus styling. The following are implementation recommendations rather than additional visible source requirements:

- Use semantic header/nav/main/footer, an account-navigation aside, a labeled profile form, and an ordered structure of order articles. Logical headings: My Profile; Personal Information and Order History; subordinate Order Details.
- Associate every label with its input. Use text/email/tel types as appropriate and autocomplete for given-name, family-name, email, and telephone. Initialize exact displayed values.
- Save Changes should validate and persist through the real account service once defined. Loading, success, error messaging, and validation rules require decisions; do not invent them as supplied design states.
- The initial Save Changes button looks enabled even before edits. Any pristine-form disabling rule is a product decision, not an observed requirement.
- Mark Profile as current globally and Personal Details as current/selected within the account navigation using appropriate semantics. History remains visible in this state.
- Confirm whether sidebar items navigate, scroll, or switch content. Addresses and sign-out destinations/flows are unspecified. Sign Out requires actual session handling, not just visual clearing.
- Track Order needs an actual tracking destination/service. View Order and View Details need defined destinations or detail behavior. No expansion trigger is shown for the already-open first order; do not assume clicking any card expands it.
- Use real links/buttons, keyboard support, visible focus, meaningful reading/tab order, and textual status labels rather than color alone. No icon-only actions require interpretation here.
- Keep order totals numeric in data and format them consistently for ₴. Use an authoritative per-order ID/date/status/item/amount record. Preserve initial reference strings while accommodating locale formatting in production.
- Protect account information and authorize access server-side. Display only masked payment details; the reference contains a card ending, not complete payment credentials.
- Empty history, loading, save failure/success, field errors, expired sessions, unavailable tracking, and alternate account sections need separate designs. Do not add them to this initial reproduction.

## 13. Responsive guidance — supplied mobile reference in Part B

The actual mobile profile is now documented in Part B and supersedes earlier provisional guidance. Match Part A at 1440 px and Part B at 360 px, sharing customer/order data while applying the measured layout differences.

Breakpoints and tablet/intermediate layouts remain implementation decisions. Use fluid widths, content-driven heights, readable type, and no overflow. Do not scale down the desktop or fix the viewport to either full-page source height. See Part B for actual mobile overview, form, cards, header, and controls.

## 14. Acceptance checklist

- At 1440 px, match 120 px gutters, 1200 px content, 240 px sidebar, 48 px gap, and 912 px content column.
- Match type, color, flat square panels, square status badges, normal input borders, and 8 px control rounding.
- Preserve gold active Profile and dark selected Personal Details.
- Include all four filled inputs, helper text, and left-aligned Save Changes button.
- Display Order History simultaneously, with exactly four orders and the correct dates, amounts, states, and action labels.
- Keep #AR1048 expanded with both items, address, estimate, masked paid Visa reference, total, and preparation note.
- Do not add photos, avatars, icons, shadows, extra tabs, or invented actions.
- Do not replace historical profile order facts with unfinished checkout information.
- Keep the full page readable and scrollable with complete footer, no clipping, overlaps, or missing content.
- Keep responsive proposals and unresolved behavior separate from observed visual requirements.

---

## Part B — Mobile implementation description

### B1. Source and initial state

Implement “Profile / Mobile”, frame 89:1015, at 360 × 2594 px. Measurements are CSS-pixel equivalents at 1×, relative to the mobile frame’s top-left. This is a full scrolling page, not a fixed-height viewport. Use normal flow and content-driven heights, not a scaled desktop image.

The account is signed in as Emily Carter. A customer overview appears above Personal Information, followed by the complete Order History. All four fields are filled, Save Changes looks enabled, and no form errors appear. Exactly four orders remain, newest first. Processing is expanded inline; Shipped, Delivered, and Cancelled have their distinct summary/action combinations. Customer and order facts are unchanged from desktop.

This actual mobile profile supersedes earlier speculative guidance. Do not derive it from mobile checkout when this reference supplies a different layout.

### B2. Shared visual tokens and mobile typography

Reuse Part A’s palette: #F8F5EE page/input/secondary-button/status surface; #EEEADF panels; #28251E primary ink and primary-button fill; #77736E muted text; #A47B45 Processing; #C83217 Cancelled. Panels and badges stay square and flat, with no stroke/shadow. Inputs and buttons use 8 px rounding. No avatar, product photo, illustration, timeline, gradient, or divider is visible. The header menu is a mobile-specific icon.

| **Element** | **Mobile type** |
|---|---|
| Header AROMA | Lora Regular 400, 30/36 px, 16% tracking (about 4.8 px) |
| My Profile | Lora Regular 400, 32 px / 120%; box 38 px high |
| Personal Information / Order History | Lora Regular 400, 26 px / 120%; box 31 px high |
| Emily Carter / Order Details | Lora Medium 500, 20/24 px |
| Welcome, labels/values, buttons, order metadata, product summaries/amounts | Inter Regular 400, 16/24 px |
| Membership, helper, status, shipping/payment, preparation note | Inter Regular 400, 13 px / 150%; about 20 px line boxes |
| Footer AROMA | Lora Regular 400, 30/36 px, no tracking |

Do not shrink the 16 px UI/body text to fit the screen.

### B3. Single-column geometry

Use 16 px page gutters. Panels are 328 px wide at x=16. Inner content is 296 px wide at x=32, after another 16 px inset. No account sidebar sits alongside the content.

| **Region** | **X, Y** | **Width × height** |
|---|---|---|
| Header | 0, 0 | 360 × 64 px |
| Main | 0, 64 | 360 × 2430 px |
| Introduction | 16, 88 | 328 × 98 px |
| Account/content stack | 16, 210 | 328 × 2244 px |
| Customer overview | 16, 210 | 328 × 164 px |
| Form + history stack | 16, 398 | 328 × 2056 px |
| Personal Information panel | 16, 398 | 328 × 583 px |
| Order History region | 16, 1013 | 328 × 1441 px |
| Footer | 0, 2494 | 360 × 100 px |

Main padding: 24 px top, 16 px sides, 40 px bottom. Introduction-to-overview and overview-to-form gaps: 24 px. Form-to-history gap: 32 px. History heading-to-card and card-to-card gaps: 20 px. Last card ends y=2454, then 40 px before footer. No sticky navigation, floating save bar, or fixed action is shown.

### B4. Header and introduction

Header: 64 px high, padding 14 px vertically / 16 px horizontally. “AROMA” at x=16, y=14, 127 × 36 px. Desktop global links are not visible. Instead place a dark hamburger in a 24 × 24 px box at x=320, y=20. Visible artwork: 16 × 14 px at x=324, y=25, 2 px stroke. No cart badge, avatar, or extra controls.

Only the closed menu is supplied. Expanded content, active state, animation, and routes are unspecified. For production use a real accessible menu button; any larger invisible touch target should not move the artwork. Do not invent an open-menu design as an observed requirement.

“My Profile”: x=16, y=88, 328 × 38 px, Lora 32 px. After 12 px, welcome copy at x=16, y=138, 328 × 48 px: “Welcome back, Emily. Your fragrance story continues.” Muted Inter 16/24, wrapping to two lines. Do not force one line or truncate. Overview begins 24 px later at y=210.

### B5. Customer overview — replaces desktop sidebar

Panel: x=16, y=210, 328 × 164 px, beige, square corners. Padding 24 px vertically / 16 px horizontally; immediate-child gap 12 px.

- “Emily Carter”: x=32, y=234, 296 × 24 px, Lora Medium 20/24.
- “Member since September 2026”: x=32, y=270, 296 × 20 px, muted Inter 13/20. It fits one line, unlike desktop’s two-line membership text.
- Sign Out: x=32, y=302, 296 × 48 px, transparent, no border, centered dark Inter 16/24. Label around x=148, y=314. Not red or filled.

Personal Details, Order History, and Addresses sidebar controls are not shown on mobile. Do not add tabs, chips, a dropdown, or extra buttons. Do not assume they moved into the hamburger menu; its contents are not supplied. Sign Out is the only visible account action in the overview.

### B6. Personal Information panel

Panel: x=16, y=398, 328 × 583 px, beige, square, no stroke/shadow. Padding 24 px vertically / 16 px horizontally. Heading at x=32, y=422, 296 × 31 px: “Personal Information”, Lora Regular 26 px.

All four fields stack at x=32, width 296 px. Preserve grouping: 20 px after heading; 16 px between First/Last name; 20 px between name and contact groups; 16 px between Email/Phone; 20 px before helper.

| **Label** | **Group top Y** | **Input top Y** | **Value** |
|---|---|---|---|
| First name | 473 | 505 | Emily |
| Last name | 565 | 597 | Carter |
| Email address | 661 | 693 | emily.carter@email.com |
| Phone number | 753 | 785 | +380 67 123 45 67 |

Each group: 296 × 76 px; 24 px label, 8 px gap, 44 px input. Ivory inputs, 1 px dark border, 8 px radius, 16 px horizontal inset. Labels/values use Inter 16/24; values centered vertically. Visible text around x=49, at y=515, 607, 703, 795. No asterisks, errors, placeholders, leading icons, password fields, or checks.

Helper: x=32, y=849, 296 × 40 px, muted Inter 13/20: “We use these details for order updates and delivery.” Wrap to two lines without truncation.

Save Changes: x=32, y=909, 296 × 48 px. Dark fill, ivory centered Inter 16/24, 8 px radius, no icon/border. Label top y=921. Full inner width, unlike desktop’s 213 px button. Looks enabled; no result/loading state is supplied. Button ends y=957; 24 px bottom padding gives panel end y=981.

### B7. History structure and shared card styling

“Order History”: x=16, y=1013, 328 × 31 px, Lora Regular 26 px, outside cards. First card after 20 px. No search, filters, pagination, tabs, or section actions.

| **Order** | **Card X, Y** | **Size** | **State/action** |
|---|---|---|---|
| #AR1048 | 16, 1064 | 328 × 556 px | Processing, expanded |
| #AR1034 | 16, 1640 | 328 × 258 px | Shipped / Track Order |
| #AR1021 | 16, 1918 | 328 × 258 px | Delivered / View Order |
| #AR1006 | 16, 2196 | 328 × 258 px | Cancelled / View Details |

Cards: beige, square, no border/shadow; padding 24 px vertically / 16 px horizontally; 296 px inner width; 16 px gaps between immediate children.

Header groups stack: order/date line 296 × 24 px, then 12 px gap, then 130 × 36 px left-aligned badge at x=32. Total group height 72 px. Badge ivory, square, borderless, with 8 px padding. Label at x=40, Inter 13/20, left-aligned in 114 px width. Processing gold, Shipped/Delivered dark, Cancelled red. No centered or pill badges.

Product/amount groups stack: muted Inter 16/24 product line, 8 px gap, then dark Inter 16/24 amount, total 56 px. All amounts are LEFT-aligned at x=32, not desktop’s right alignment.

Three outlined order-action buttons are full inner width 296 px and measured 50 px high (desktop: 180 × 48 px). Ivory fill, 1 px dark border, 8 px radius, centered Inter 16/24, no icons. Save Changes and Sign Out remain 48 px high; do not make every control 50 px.

### B8. Expanded #AR1048 — Processing

Card: x=16, y=1064, 328 × 556 px. Initially open inline. No chevron, Hide Details action, or tracking control.

| **Content** | **Position / size** | **Text/treatment** |
|---|---|---|
| Order/date | x=32, y=1088, 296 × 24 | #AR1048 · 9 November 2026 |
| Badge | x=32, y=1124, 130 × 36 | Processing; gold label x=40, y=1132 |
| Products | x=32, y=1176, 296 × 24 | Golden Reverie · Rose Veil; muted |
| Amount | x=32, y=1208, 296 × 24 | 9 780 ₴; dark, left-aligned |
| Detail heading | x=32, y=1248, 296 × 24 | Order Details; Lora Medium 20/24 |
| Item details | x=32, y=1288, 296 × 72 | Two records, naturally wrapping to three 24 px lines total |
| Address | x=32, y=1376, 296 × 80 | Four adjacent 20 px lines |
| Delivery/payment | x=32, y=1480, 296 × 80 | Four adjacent 20 px lines |
| Note | x=32, y=1576, 296 × 20 | Your order is being carefully prepared. |

Item text uses Inter 16/24, with an explicit newline between these records:

- Golden Reverie · 50 ml · Qty 1 — 4 890 ₴
- Rose Veil · 50 ml · Qty 1 — 4 890 ₴

Allow normal wrapping inside 296 px; the measured block is 72 px high. Do not shrink, ellipsize, force each record onto one line, or insert paragraph spacing.

Address and payment text are muted Inter 13/20. Stack the two blocks with a 24 px gap, unlike desktop’s side-by-side columns:

| **Line** | **Address block, Y=1376** | **Delivery/payment block, Y=1480** |
|---|---|---|
| 1 | Deliver to | Standard delivery · Free |
| 2 | Emily Carter | Estimated arrival: 12–13 November |
| 3 | 18 Khreshchatyk Street, Apt 12 | Visa ending 4242 · Paid |
| 4 | Kyiv, 01001, Ukraine | Total: 9 780 ₴ |

Render each descriptive-table column above as its own four-line UI text block, not as a mobile table. Preserve postcode, Visa ending, Paid status, and estimate. Preparation note is primary Inter 13/20. Card ends y=1620 after 24 px bottom padding, then a 20 px gap.

### B9. Shipped #AR1034

Card x=16, y=1640, 328 × 258 px.

- Order/date x=32, y=1664: “#AR1034 · 6 November 2026”.
- Badge x=32, y=1700, 130 × 36: “Shipped”; dark label x=40, y=1708.
- Product x=32, y=1752: “Santal Dusk · 50 ml”, muted Inter 16/24.
- Amount x=32, y=1784: “5 790 ₴”, dark, left-aligned.
- Track Order button x=32, y=1824, 296 × 50 px; label y=1837.
- Button ends y=1874; 24 px bottom padding; card ends y=1898.

### B10. Delivered #AR1021

Card x=16, y=1918, 328 × 258 px.

- Order/date x=32, y=1942: “#AR1021 · 12 October 2026”.
- Badge x=32, y=1978, 130 × 36: “Delivered”; dark label x=40, y=1986. Not green.
- Product x=32, y=2030: “Golden Reverie · 50 ml”, muted Inter 16/24.
- Amount x=32, y=2062: “4 890 ₴”, dark, left-aligned.
- View Order button x=32, y=2102, 296 × 50 px; label y=2115.
- Card ends y=2176 after 24 px bottom padding.

### B11. Cancelled #AR1006

Card x=16, y=2196, 328 × 258 px.

- Order/date x=32, y=2220: “#AR1006 · 28 September 2026”.
- Badge x=32, y=2256, 130 × 36: “Cancelled”; red label x=40, y=2264.
- Product x=32, y=2308: “Citrus Muse · 50 ml”, muted Inter 16/24.
- Amount x=32, y=2340: “3 950 ₴”, dark, left-aligned.
- View Details button x=32, y=2380, 296 × 50 px; label y=2393.
- Card ends y=2454 after 24 px bottom padding.

Keep each status/action pairing distinct. Do not add cancellation, reorder, review, refund, or expansion actions.

### B12. Footer

Leave 40 px after the final card. Footer starts y=2494, height 100 px, padding 32 px vertically / 16 px horizontally. “AROMA” at x=16, y=2526, 108 × 36 px, dark Lora Regular 30/36, no tracking. Ivory background, no separator, links, or social icons. Page ends y=2594.

### B13. Responsive implementation contract

Two concrete targets now exist: desktop 1440 × 1870 and mobile 360 × 2594. Share account/order data and behaviors; apply responsive presentation differences:

- Header 92 → 64 px; gutters 120 → 16 px; global links visually replaced by hamburger.
- Title 40 → 32 px; main section headings 30 → 26 px; customer/detail headings 22 → 20 px. Body/UI stays 16 px; supporting text 13 px.
- Welcome wraps to two lines; membership fits one line.
- Sidebar becomes top overview with only name, membership, Sign Out. No additional visible sidebar tabs.
- Form becomes one column, 16 px within-group gaps and 20 px between name/contact groups. Inputs remain 44 px high.
- Save Changes becomes full width, remaining 48 px high.
- Status stacks beneath order/date; amount beneath product and becomes left-aligned.
- Address stacks above payment with 24 px gap; item detail wraps instead of shrinking.
- Order buttons change from 180 × 48 to 296 × 50 px; their text/states remain unchanged.
- Main bottom padding 64 → 40 px; footer stays 100 px with narrower gutters.

Exact breakpoint, tablet layout, expanded menu, save-result/error/loading states, and alternate mobile account sections are unspecified. Choose intermediate layouts based on available width, not an invented source requirement. At nearby phone sizes keep 16 px gutters and fluid widths rather than fixing panels/fields to 328/296 px. Use content-driven heights for larger type and dynamic validation. Do not fix the viewport to either full-page source height.

### B14. Behavior, accessibility, and data integrity

Part A’s validation, persistence, authorization, historical-data, and action recommendations apply on mobile. Use associated labels, email/tel types, autocomplete, keyboard-accessible controls, visible focus, textual statuses, and an accessible menu button. Reading order: introduction; overview/Sign Out; form; history; footer.

Sign Out requires session handling; Save Changes real validation/persistence; tracking/detail actions and menu actual destinations or specified behavior. Static appearance does not establish results. Do not assume every card expands on click or invent a visible toggle for the open first order.

Keep historical postcode 01001, standard free delivery, Visa ending 4242, Paid status, dates, estimate, and totals identical to desktop. Editable account data must not rewrite order history. Checkout’s unfinished postcode and pay-on-delivery are not substitutions. First-order pricing reconciles: two 4 890 ₴ items total 9 780 ₴ with free delivery.

### B15. Mobile acceptance checklist

- Match 16 px gutters, 328 px panels, 296 px inner content, measured stacking and gaps at 360 px.
- Show compact overview with only name, membership, Sign Out; no imported desktop sidebar controls.
- Preserve four filled fields, complete helper text, full-width enabled-looking Save Changes.
- Include exactly four orders with unchanged facts, statuses, distinct actions, and dates/amounts.
- Keep #AR1048 expanded with complete wrapped items, address, estimate, masked paid Visa, total, and note.
- Stack badges/amounts and address/payment correctly; left-align amounts.
- Match 48 px Save/Sign Out controls and 50 px outlined order actions.
- Keep flat square panels/badges, 8 px controls, measured type, no extra decoration.
- No clipping, overlaps, truncation, horizontal overflow, or missing footer.
- Separate undefined interaction/breakpoint decisions from measured visual requirements.
