import { t } from "../core/i18n.js";
import { loadedProduct } from "./details.js";

loadedProduct.then(async (product) => {
  if (!product) {
    return;
  }

  const { enableDetailsReviewPreview } = await import("../review-rating-preview.js");
  enableDetailsReviewPreview(document.getElementById("perfume-name").textContent, product.concentration);
}).catch(() => {
  document.querySelector("[data-details-reviews-unavailable]").textContent =
    t("details.couldNotLoadTheReview");
});
