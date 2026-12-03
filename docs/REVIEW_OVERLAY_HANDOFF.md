# Review overlays — desktop, mobile, and interaction handoff

## How to use this document

This is a self-contained handoff for the existing desktop and mobile fragrance-product review overlays. It is intended to be copied into ChatGPT when ChatGPT cannot inspect the Figma design. It records the visible design, measured layout, reusable components, color variables, and inspected prototype behavior, then separately defines the required functional implementation: clickable buttons and genuinely editable form fields on both desktop and mobile. Sections 1–6 describe the desktop reference unless otherwise stated; section 7 documents the existing mobile reference; section 8 defines implementation requirements, not features already present in Figma. Measurements are Figma design units, normally interpreted as CSS pixels at 1×. Coordinates in component tables are relative to the top-left corner of the relevant overlay unless explicitly stated otherwise.

**Important distinction:** the two selected top-level objects are ordinary Figma frames, not main components or component variants. They contain reusable Input and Button instances. Calling them “components” informally is understandable, but their actual top-level node type is FRAME.

**Desktop sources — 03 Desktop:** [Write a review / Overlay](https://www.figma.com/design/wo6ogK27ePFFfCHFu2IDba?node-id=235-477) and [Review submitted / Overlay](https://www.figma.com/design/wo6ogK27ePFFfCHFu2IDba?node-id=235-528).

**Mobile sources — 04 Mobile:** [Write a review / Overlay / Mobile](https://www.figma.com/design/wo6ogK27ePFFfCHFu2IDba?node-id=343-951) and [Review submitted / Overlay / Mobile](https://www.figma.com/design/wo6ogK27ePFFfCHFu2IDba?node-id=343-946). The surrounding [Perfume Details / Mobile](https://www.figma.com/design/wo6ogK27ePFFfCHFu2IDba?node-id=89-689) frame is 360 px wide; its opening trigger was not audited for this handoff. This description concerns the four overlays and their descendants. Implementation requirements below must not be mistaken for proof of an existing production application.

## 1. Overall purpose and visual character

These two overlays form a small product-review flow for a perfume called **Golden Reverie**, identified as **Eau de parfum**. The first overlay collects a one-to-five-star rating, display name, short review title, and longer written review. The second is a success/thank-you state with a single return button.

The design is quiet, warm, minimal, and editorial. It uses a pale ivory surface, slightly darker beige control surfaces, deep brown-black text and primary buttons, muted warm-gray secondary copy, and antique-gold rating labels. Large serif headings contrast with simple sans-serif form text. The visual hierarchy comes from font family, size, whitespace, and the dark primary action, rather than illustrations or decorative effects.

Neither selected frame contains an image, product thumbnail, close-X icon, success checkmark, shadow, or outer border. A dimmed background/scrim is not part of either frame. Do not add one merely to reproduce these two isolated frames. Their positioning over another screen and outside-click dismissal cannot be determined from these frames alone.

## 2. Shared design tokens

The following hexadecimal colors are derived from the inspected RGB values. All listed fills are opaque.

| **Role / Figma variable** | **Hex** | **Actual use** |
|---|---|---|
| color/surface | #F8F5EE | Both overlay backgrounds; single-line input interiors; secondary button background |
| color/surface-alt | #EEEADF | Rating option backgrounds; single-line input-instance backing; multiline review area |
| color/text-primary | #28251E | Headings, most labels, confirmation copy, input outlines, secondary button text/outline |
| color/text-muted | #77736E | Product subtitle, introductory instruction, rating helper, textarea placeholder/outline, review helper |
| color/accent | #A47B45 | Number-plus-star text in all five rating options |
| text/primary | #28251F | Labels inside the two reusable Input instances; this is slightly different from #28251E |
| text/muted | #AAA59D | Placeholder text in the two reusable Input instances; lighter than #77736E |
| color/button-primary | #28251E | Submit review and Back to perfume button backgrounds |
| color/text-inverse | #F8F5EE | Text on the two primary buttons |

### Typography

| **Style** | **Family / weight** | **Size / line height** | **Use** |
|---|---|---|---|
| text/desktop/h2 | Lora Regular, 400 | 30 px / 120%, approximately 36 px | Both overlay headings |
| text/body | Inter Regular, 400 | 16 px / 150%, 24 px | Product subtitle, field labels, placeholders, rating options, buttons, success paragraph |
| text/caption | Inter Regular, 400 | 13 px / 150%, nominally 19.5 px; measured text boxes are 20 px high | Intro instruction and helper text |

All inspected text has 0% letter spacing. All text is left aligned except the rating-option labels, which are centered. Buttons center the label layer using horizontal auto layout; their underlying text alignment property is left. There is no bold text in either overlay.

### Shared container treatment

Both desktop overlay roots use vertical auto layout, fixed width, content-hugging height, top/left content alignment, **40 px padding on every side**, **24 px gap between direct children**, **8 px corner radius**, and clipping enabled. The mobile counterparts use 24 px padding; see section 7. Both have no stroke and no effects. Their measured heights are consequences of content plus spacing, not evidence of a separate fixed-height responsive rule.

## 3. Overlay A — Write a review

### Container

- Exact frame name: **Write a review / Overlay**.
- Node ID: **235:477**.
- Current size: **640 × 776 px**.
- Current canvas position: x = 5920, y = 2407. This is authoring placement, not a runtime overlay coordinate.
- Inner content width: **560 px** (640 minus two 40 px side paddings).
- Root layout: vertical, 24 px gap, 40 px padding, width fixed, height Hug contents.
- Initial appearance: empty form with all placeholders visible and no selected rating indicated. All five rating tiles have the same appearance.

### Direct-child layout map

| **Section** | **x** | **y** | **Width** | **Height** |
|---|---|---|---|---|
| Review form introduction | 40 | 40 | 560 | 96 |
| Fragrance rating | 40 | 160 | 560 | 100 |
| Display name Input instance | 40 | 284 | 560 | 76 |
| Review title Input instance | 40 | 384 | 560 | 76 |
| Your review field | 40 | 484 | 560 | 180 |
| Review form actions | 40 | 688 | 560 | 48 |

The final action row ends at y = 736, leaving 40 px bottom padding. Each direct section is separated from the next by exactly 24 px.

### A1. Introduction

The introduction is a transparent vertical auto-layout frame with no padding and **8 px internal gaps**. It contains these three text layers:

1. **“Write a review”** — x = 40, y = 40, 560 × 36 px; Lora Regular 30/36; primary dark text.
2. **“Golden Reverie · Eau de parfum”** — x = 40, y = 84, 560 × 24 px; Inter Regular 16/24; muted text. Preserve the middle-dot separator and its surrounding spaces.
3. **“Share your fragrance experience. All fields are required.”** — x = 40, y = 116, 560 × 20 px; Inter Regular 13/19.5; muted text.

The subtitle and instruction are each a single line at the measured width. There is no close control beside the title and no horizontal divider beneath the introduction.

### A2. Rating selector

The rating section is a transparent 560 × 100 px vertical stack with 8 px gaps and no padding. Its contents are:

- Label **“Your rating”** at x = 40, y = 160, 560 × 24 px, Inter 16/24, primary text.
- A horizontal options row at x = 40, y = 192, 560 × 40 px.
- Dynamic helper label, initially **“Select a rating”**, at x = 40, y = 240, 560 × 20 px, Inter 13/19.5, muted text.

The row contains five separate rectangular frames. Each is **80 × 40 px**, with **12 px horizontal spacing**, no outline, no rounded corners, and a #EEEADF fill. Their overlay-relative x positions are **40, 132, 224, 316, and 408**, all at y = 192. The five tiles occupy 448 px in total; the 560 px row therefore has **112 px unused space on the right**. Do not stretch these tiles evenly across the full row when matching the current design.

The labels are exactly **“1 ★”**, **“2 ★”**, **“3 ★”**, **“4 ★”**, and **“5 ★”**. Each tile contains one centered 80 × 24 px text layer, positioned 8 px from its top. Labels use Inter Regular 16/24 in #A47B45. The star is a text character, not a separate vector icon. This is a row of five number-plus-star choices, **not** a conventional row of five individually filling star icons.

### A3. Display name field

- Whole Input instance: x = 40, y = 284, **560 × 76 px**.
- Label: **“Display name”**, x = 40, y = 284; 24 px high; Inter 16/24; #28251F.
- Label-to-control gap: **8 px**.
- Input box: x = 40, y = 316, **560 × 44 px**.
- Placeholder: **“How your name will appear”**.
- Control fill: #F8F5EE; **1 px inside stroke #28251E**; **8 px radius**.
- Control is a horizontal auto-layout frame, vertically centered, with configured padding 12 px top/bottom and 16 px left/right. The actual placeholder bounds are offset **17 px from the control’s left and 10 px from its top**, reflecting the inspected layout and inside border.
- Placeholder typography: Inter Regular 16/24, #AAA59D.
- The outer Input instance itself has a #EEEADF fill. This produces a pale beige backing behind the label/gap area, while the rounded input interior returns to the ivory surface color. Preserve this visible distinction for an exact match.
- State is Default State and the reusable component’s helper is hidden.

### A4. Review title field

This repeats the same Input construction and styling as the Display name field, but begins **100 px lower**.

- Whole instance: x = 40, y = 384, **560 × 76 px**.
- Label: **“Review title”**, x = 40, y = 384, 24 px high.
- Input control: x = 40, y = 416, **560 × 44 px**.
- Placeholder: **“Sum up your experience”**.
- Same 8 px label gap, 8 px control radius, 1 px primary-dark inside border, ivory control fill, pale-beige outer backing, Inter 16/24 text, and lighter #AAA59D placeholder.
- State is Default State; helper is hidden.

### A5. Multiline review field

The whole section is a transparent vertical stack at x = 40, y = 484, **560 × 180 px**, with 8 px gaps and no padding.

1. Label **“Your review”** at x = 40, y = 484, **560 × 24 px**, Inter 16/24, #28251E.
2. Textarea-like frame at x = 40, y = 516, **560 × 120 px**, with **8 px radius**, **1 px inside stroke #77736E**, and #EEEADF fill. It uses vertical auto layout with 16 px configured padding on all sides and top-left alignment. Unlike the single-line inputs, its interior is beige and its outline is muted rather than primary-dark.
3. Placeholder text: **“What did you love about the scent, its lasting power or how it made you feel?”** It uses Inter 16/24 in #77736E. Its measured bounds are x = 57, y = 533, **526 × 48 px** (17 px inset from the textarea edges, including the border). At this width, it wraps into two lines, with “you feel?” on the second line.
4. Helper: **“Please share your honest experience with this fragrance.”** at x = 40, y = 644, **560 × 20 px**, Inter 13/19.5, #77736E.

There is no character counter, resize grip, scrollbar, error message, or required asterisk shown in this section. Unlike the single-line fields, this review area is an ordinary frame construction, not an Input instance.

### A6. Form actions

The action-row frame is x = 40, y = 688, **560 × 48 px**. It uses horizontal auto layout, no padding, **16 px gap**, and **right alignment**. There is **118 px empty space at the row’s left**.

| **Button** | **Overlay-relative bounds** | **Appearance** |
|---|---|---|
| Cancel | x = 158, y = 688, 213 × 48 px | Secondary: ivory fill, 1 px inside #28251E outline, #28251E label |
| Submit review | x = 387, y = 688, 213 × 48 px | Primary: #28251E fill, no outline, #F8F5EE label |

Both buttons have 8 px radius, center their content horizontally and vertically, and use Inter Regular 16/24. Their configured padding is 12 px vertically and 20 px horizontally; their width is fixed at 213 px, not content-hugging. The Cancel label is 53 px wide and Submit review label is 108 px wide. Both are Normal-state local Button instances, not disabled-state buttons.

## 4. Overlay B — Review submitted

### Container and layout

- Exact frame name: **Review submitted / Overlay**.
- Node ID: **235:528**.
- Current size: **560 × 260 px**.
- Current canvas position: x = 6600, y = 2407. It is top-aligned beside the first overlay with a 40 px canvas gap; this is documentation/authoring placement only.
- Inner content width: **480 px**.
- Vertical auto layout; fixed width and Hug contents height; 40 px padding on every side; 24 px gaps; left/top alignment.
- Same #F8F5EE background and 8 px outer radius as the form; no stroke, shadow, image, or icon.

### Content, in order

| **Element** | **Bounds relative to this overlay** | **Typography / appearance** |
|---|---|---|
| Heading: “Thank you for your review” | x = 40, y = 40, 480 × 36 px | Lora Regular 30/36, #28251E, one line |
| Paragraph: “Your fragrance experience helps others discover their next signature scent.” | x = 40, y = 100, 480 × 48 px | Inter Regular 16/24, #28251E, two lines |
| Button: “Back to perfume” | x = 40, y = 172, 213 × 48 px | Normal Primary Button; #28251E fill; #F8F5EE text; 8 px radius; no border |

The paragraph wraps as “Your fragrance experience helps others discover their next” on the first line and “signature scent.” on the second. The button is **left aligned**, not centered and not full-width. It ends at y = 220, leaving the required 40 px bottom padding. Its label is 126 × 24 px and is centered inside the 213 × 48 px button. This overlay does not repeat the product name, rating, reviewer name, title, or submitted review text.

## 5. Reusable component structure

The two single-line fields are instances of the local **Input** component set (component-set ID 43:17), using main component **State=Default State** (66:160). For each instance, **State = Default State**, **Show Helper = false**, and the placeholder is supplied through the text property **PlaceholderText**. The labels themselves read Display name and Review title. The current instances are 560 px wide.

All three action buttons are instances of the local **Button** component set (39:21). Cancel uses **State=Normal, Type=Secondary** (main component 41:17). Submit review and Back to perfume use **State=Normal, Type=Primary** (main component 39:20). Their visible text is supplied through **Label**. All three instances are 213 × 48 px.

The introduction, rating controls, multiline review area, action-row wrapper, and both overlay roots are ordinary frames/text. No claim is made here about unselected variants available elsewhere in either component set.

## 6. Defined prototype behavior

The following behavior is explicitly present in the inspected overlay descendants, not merely inferred from button labels.

### Rating

Each rating tile has an On click action that sets the string variable **Selected rating label** (VariableID:235:536). The helper text beneath the rating row is bound through its characters property to this variable. Its default value is **“Select a rating”**.

| **Clicked option** | **Exact string written to the variable** |
|---|---|
| 1 ★ | ★☆☆☆☆ · 1 / 5 |
| 2 ★ | ★★☆☆☆ · 2 / 5 |
| 3 ★ | ★★★☆☆ · 3 / 5 |
| 4 ★ | ★★★★☆ · 4 / 5 |
| 5 ★ | ★★★★★ · 5 / 5 |

Consequently, the defined selection feedback is a text update below the row. No selected-tile color change, tile border, or tile-variant swap is defined by these click actions. The stored value observed here is a **formatted string**, not a numeric rating variable. No reset action on Cancel, Submit review, or Back to perfume is present in the inspected button interactions; do not assume a fresh value is restored every time the form opens.

### Buttons

- **Cancel:** On click → Close overlay.
- **Submit review:** On click → Swap overlay to Review submitted / Overlay (235:528). The transition is **Dissolve, Ease out, 200 ms**.
- **Back to perfume:** On click → Close overlay. It is not an explicit navigation action to a separately identified perfume frame; its intended return effect depends on what is underneath the overlay.

The Submit review interaction is a direct overlay swap. **There is no conditional validation action in this inspected interaction**, even though the visible form instruction says every field is required. There is no evidence here of an API request, database persistence, moderation, email confirmation, or actual review submission to a backend. The success state is a prototype destination, not proof of a completed production transaction.

## 7. Existing mobile version — 04 Mobile

The mobile design already exists. Use it as the small-screen reference rather than shrinking the desktop overlays or inventing a new mobile arrangement. Both mobile overlays are **328 px wide**, with **24 px padding**, **280 px inner content width**, **24 px major gaps**, **8 px radius**, the same warm palette, and the same copy as desktop. On the 360 px mobile reference, 328 px leaves 16 px on each side when centered; this is a width relationship, not an inspected opening-position setting.

### Mobile A — Write a review

- Frame: **Write a review / Overlay / Mobile**, node **343:951**, **328 × 871 px**.
- Heading: Lora Regular **26 px / 120%** (measured 31 px text box), rather than desktop 30 px. Body and helpers remain Inter 16/24 and 13/19.5 respectively.
- Introduction: x 24, y 24, **280 × 111 px**, 8 px internal gaps. Heading at y 24; product subtitle at y 63; instruction at y 95, wrapping to two lines.

| **Section** | **x** | **y** | **Width** | **Height** |
|---|---|---|---|---|
| Introduction | 24 | 24 | 280 | 111 |
| Fragrance rating | 24 | 159 | 280 | 108 |
| Display name Input | 24 | 291 | 280 | 76 |
| Review title Input | 24 | 391 | 280 | 76 |
| Your review field | 24 | 491 | 280 | 224 |
| Form actions | 24 | 739 | 280 | 108 |

- Rating row: x 24, y 191, **280 × 48 px**. All five choices fill the row equally: approximately **49.6 × 48 px each**, with **8 px gaps**. Unlike desktop, there is no unused right-hand space. Labels remain “1 ★” through “5 ★”. The helper is at x 24, y 247, 280 × 20 px.
- The two single-line fields retain their desktop styling and local Input construction, but are **280 px wide**. Controls are **280 × 44 px**, at y 323 and y 423. Labels and placeholders are unchanged.
- Your review label is at x 24, y 491. The textarea is x 24, y 523, **280 × 144 px**, with the same beige fill, muted outline, 8 px radius, and 16 px configured padding. Placeholder bounds are 246 × 72 px, beginning 17 px inside the top-left edge, and wrap to three lines. The helper is x 24, y 675, **280 × 40 px**, wrapping to two lines.
- Buttons stack vertically, **Cancel first**, then **Submit review**, with **12 px gap**. Each is **280 × 48 px**, at x 24, y 739 and y 799. Preserve secondary/primary styling. Do not apply desktop's fixed 213 px widths or horizontal action row to mobile.

### Mobile B — Review submitted

Frame: **Review submitted / Overlay / Mobile**, node **343:946**, **328 × 278 px**.

| **Element** | **Mobile bounds** | **Treatment** |
|---|---|---|
| “Thank you for your review” | x 24, y 24, 280 × 62 | Lora Regular 26 px / 120%; two lines |
| Confirmation paragraph | x 24, y 110, 280 × 72 | Inter 16/24; three lines; same copy as desktop |
| “Back to perfume” | x 24, y 206, 280 × 48 | Full inner width; primary Button |

### Inspected mobile prototype behavior

- Five rating choices have On click actions setting the same **Selected rating label** string variable (VariableID:235:536) to the corresponding formatted value listed in section 6. The mobile helper is bound to that variable. Desktop and mobile therefore reference shared prototype rating state; no isolation or reset should be assumed.
- **Cancel** has On click → Close overlay.
- **Back to perfume** has On click → Close overlay.
- **Submit review (343:979) has no interaction returned by the mobile subtree inspection.** The desktop submit swap must not be described as already wired on mobile. The required implementation below must connect mobile submission to the mobile confirmation state, not the desktop overlay.
- No actual typing behavior is evidenced by the inspected mobile fields. Placeholder text and editable Figma component properties are not runtime text entry.

## 8. Required functional behavior — desktop and mobile

These are explicit implementation requirements requested for the finished experience, separate from the current Figma wiring. Do not deliver a static picture with decorative buttons or placeholder-only fields.

### Editable fields and messages

- **Display name** and **Review title** must be genuine single-line text inputs. **Your review** must be a genuine multiline text area. Each must accept typing, selection, replacement, deletion, and paste, including normal mobile keyboard input.
- Use the exact design copy as placeholders, not prefilled values. Placeholders disappear when values are entered and return when empty. Entered text uses the primary text color; labels stay visible and programmatically associated with their controls.
- Keep field values and rating in form state while the dialog remains open, when focus changes, and when the viewport changes. Ordinary typing or resizing must not reset the form.
- Labels, instructions, rating feedback, helper text, validation feedback, and the success paragraph are informational text, not user-editable inputs. Validation messages should update dynamically as appropriate; they must not replace or erase what the user typed.

### Clickable buttons and rating controls

| **Control** | **Required behavior** |
|---|---|
| Rating choices 1–5 | Click/tap selects exactly one integer rating, updates the formatted helper text, and exposes the selected state accessibly. Use numeric state for logic; format the helper for display. |
| Cancel | Closes the review dialog and returns to the underlying perfume detail context without submitting. Discard the canceled draft; reopening starts a fresh form. |
| Submit review | Validates rating, display name, review title, and review body; whitespace-only text is invalid. On invalid input, remain in the form, show concise field-specific feedback, and focus the first invalid control. On valid input, continue to the matching desktop or mobile confirmation state. |
| Back to perfume | Closes the confirmation and restores the underlying perfume detail context and focus to its originating control. |

- Use semantic, keyboard-focusable controls. Buttons must respond to pointer/touch and keyboard activation; rating controls should behave as a labeled single-choice group with keyboard selection. Provide visible focus and adequate touch targets without changing the reference's visual character.
- Suggested new validation copy: “Select a rating.”, “Enter your display name.”, “Enter a review title.”, and “Write your review.” These are implementation copy, not existing Figma error states. Show errors near the relevant controls and associate them accessibly.
- Do not open success on an empty form. For a local demonstration, successful validation may show a clearly identified simulated confirmation. For a real service, show success only after the submission succeeds; prevent duplicate sends while pending, preserve entered text on failure, and offer retry. No backend, endpoint, storage, or real persistence is supplied by this design.
- Initialize a fresh rating and empty fields when beginning a new review after cancellation or completed submission. Do not use the shared prototype string variable as the production data model.

### Responsive and mobile behavior

- Match the existing 640 px desktop form / 560 px desktop confirmation and the 328 px mobile references at their intended widths. Mobile uses 24 px padding, 26 px headings, equally distributed rating tiles, full-width stacked form buttons, and a full-width confirmation button.
- A breakpoint is not supplied by the design. Choose an implementation breakpoint where the desktop dialog no longer fits comfortably and switch to the mobile arrangement; do not present that chosen breakpoint as an inspected token.
- Keep at least a small viewport gutter on narrower devices, allow content height to grow, and prevent horizontal overflow. The mobile form is **871 px tall before a keyboard appears**, so provide a vertically scrollable dialog/content area constrained to the available viewport. All fields, errors, and actions must remain reachable with the mobile keyboard open. Do not shrink the entire design to fit vertically or clip the bottom buttons.
- Desktop and mobile must offer the same form behavior and validation. Changing viewport size should preserve the in-progress values rather than recreating an empty form.

## 9. What remains unspecified by the inspected designs

Keep these unknowns separate from the exact reproduction requirements:

- Existing mobile layouts are supplied in section 7. A breakpoint, minimum/maximum runtime width, and small-viewport scrolling implementation are not encoded by the measured frame sizes alone; section 8 defines the required responsive outcome.
- No opening trigger, overlay screen alignment, dimming amount, or click-outside/escape-key dismissal policy was established by inspecting these descendants.
- Real typing, field value binding, validation, pending/failure handling, and fresh-form initialization are requirements in section 8, not capabilities proven by the inspected interactions. Exact text limits, detailed error-state styling, and a post-submit review-list update are not supplied.
- No focus styling, keyboard star selection, tab-order behavior, dialog accessibility attributes, screen-reader announcements, or focus restoration is evidenced by these frames. These are implementation concerns to define, not features to claim already exist.
- No selected rating-tile visual state is shown; only the helper-variable update is explicitly wired.

## 10. Compact instructions for ChatGPT

Build both desktop and mobile versions from their existing references, not desktop alone. Preserve the exact supplied copy, middle dot, star glyphs, palette, and distinction between ivory single-line inputs and the beige textarea. Follow sections 2–6 for desktop measurements and section 7 for mobile measurements: mobile is not a scaled-down desktop dialog. Implement section 8 so every action is clickable/tappable and keyboard accessible, all three text fields accept real user input, rating is selectable, required-field validation works, and valid submission reaches the matching confirmation. Keep the 871 px mobile form usable through scrolling and keyboard-safe access to all controls. Treat implementation requirements and selected responsive rules as new behavior, not as proof of existing Figma wiring. In particular, mobile Submit review is not currently wired in the inspected source. Do not invent illustrations, close/success icons, shadows, backend persistence, or production submission claims. Acceptance check: on desktop and mobile, type and edit all fields, select/change a rating, test empty-form errors, submit valid values, return to perfume, cancel/reopen a fresh form, and verify a small viewport with the mobile keyboard does not hide unreachable controls.
