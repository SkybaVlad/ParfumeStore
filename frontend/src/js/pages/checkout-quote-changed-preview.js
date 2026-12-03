import { CheckoutQuoteDisplayAdapter } from "../services/checkout-quote-display-adapter.js";
import { exampleQuote, renderCheckoutQuote } from "./checkout-quote-preview.js";

// Development fixture matching the 409 example in docs/API_CONTRACTS.md.
const changedQuoteResponse = {
  error: {
    code: "QUOTE_CHANGED",
    message: "Your order amounts changed. Review the updated quote before placing your order.",
    details: {
      quote: {
        ...exampleQuote,
        quoted_at: "2026-12-01T10:02:00Z",
        quote_revision: "qr_2pK",
        items: [{ ...exampleQuote.items[0], unit_price: "11000.00", line_subtotal: "22000.00" }],
        merchandise_subtotal: "22000.00",
        discounts: [
          { strategy: "vip_customer", rate: "10.00", base: "22000.00", amount: "2200.00" },
          { strategy: "large_order", rate: "5.00", base: "19800.00", amount: "990.00" },
        ],
        final_total: "18810.00",
      },
    },
  },
};

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getRefreshedQuote(response) {
  const error = response?.error;
  if (!isRecord(response) || !isRecord(error) || error.code !== "QUOTE_CHANGED" ||
      typeof error.message !== "string" || !error.message.trim() || !isRecord(error.details)) {
    return null;
  }
  return error.details.quote ?? null;
}

export function renderChangedCheckoutQuote(summary, response = changedQuoteResponse) {
  const acknowledge = summary.querySelector("[data-checkout-quote-ack]");
  const status = summary.querySelector("[data-checkout-ack-status]");
  const amounts = summary.querySelector("[data-checkout-change-amounts]");
  const previous = CheckoutQuoteDisplayAdapter.fromApi(exampleQuote);
  acknowledge.checked = false;
  acknowledge.disabled = true;
  acknowledge.onchange = null;

  const refreshed = renderCheckoutQuote(summary, getRefreshedQuote(response));
  amounts.hidden = false;
  amounts.querySelector("[data-checkout-previous-total]").textContent = previous.display.final_total;
  amounts.querySelector("[data-checkout-updated-total]").textContent = refreshed?.display.final_total ?? "Unavailable";

  if (!refreshed?.orderable) {
    status.textContent = "An updated payable total is unavailable. Acknowledgement is disabled.";
    return refreshed;
  }

  acknowledge.disabled = false;
  const reviewMessage = "Review the updated total and acknowledge it to complete this example.";
  status.textContent = reviewMessage;
  acknowledge.onchange = () => {
    status.textContent = acknowledge.checked
      ? `Updated total of ${refreshed.display.final_total} acknowledged in this fixture. No order was placed and no stock was reserved.`
      : reviewMessage;
  };
  return refreshed;
}
