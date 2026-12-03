import { apiSettings } from "../api/http.js";
import { loadedProduct } from "./details.js";

if (import.meta.env.DEV && apiSettings.mode === "mock") {
  loadedProduct.then(async (product) => {
    if (!product) {
      return;
    }

    const { enableDetailsReviewPreview } = await import("../review-rating-preview.js");
    enableDetailsReviewPreview(document.getElementById("perfume-name").textContent, product.concentration);
  }).catch(() => {
    document.querySelector("[data-details-reviews-unavailable]").textContent =
      "Could not load the development review simulation.";
  });
}
