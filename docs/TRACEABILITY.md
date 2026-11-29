# Feature / evidence traceability

| Feature | Source | Current rule |
|---|---|---|
| Catalog/filter/card | Figma nodes `61:44`,`110:640`; Web Lab 4 | search/sort/filter/page + UI states |
| Perfume variants | Owner decision #1; details frame | separate size/price/stock |
| Reviews | Owner decision #2; review overlay `235:477` | purchaser-only, editable |
| Checkout/pay at receipt | Owner decision; coursework variant; checkout `89:216`,`89:893` | login required, no card |
| Discounts | Owner follow-up: VIP 10%, large 5% at 15000; Figma admin discounts | sequential both eligible, only 2 config rows |
| Out of stock | Owner follow-up | reject with message and 409, transactional |
| Cancellation | Owner decision #4 | owner may cancel processing |
| Compare | Owner decision #5; `62:133`,`110:667` | 2 distinct perfumes |
| Admin RBAC/concurrency | Owner decisions #6/#7; admin desktop/mobile nodes | shared role, versioned updates, store switch |
| Testing | `ТСПС_лаб4.pdf` | Aroma-adapted testing, not warehouse sample |
| Frontend lab tooling | `ЛР2`,`ЛР3`,`ЛР4` | HTML, SCSS, axios/json-server demo |
