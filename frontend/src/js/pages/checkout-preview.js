import { apiSettings } from "../api/http.js";
import { createMockCheckoutSummary } from "./checkout-mock-summary.js";
import { renderChangedCheckoutQuote } from "./checkout-quote-changed-preview.js";
import { renderCheckoutQuote } from "./checkout-quote-preview.js";

const preview = document.querySelector("[data-checkout-preview]");
const requiredMessage = preview.querySelector("[data-checkout-required-message]");
const status = preview.querySelector(".checkout-page__validation-status");

function validateRequired(input) {
  const invalid = input.value.trim() === "";
  const wasInvalid = input.getAttribute("aria-invalid") === "true";
  if (invalid === wasInvalid) {
    return;
  }

  const errorId = `${input.id}-error`;
  if (invalid) {
    const message = requiredMessage.content.firstElementChild.cloneNode(true);
    message.id = errorId;
    input.after(message);
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", errorId);
    status.textContent = `${input.labels[0].textContent}: ${message.textContent.trim()}`;
  } else {
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-describedby");
    preview.querySelector(`#${errorId}`).remove();
    status.textContent = "";
  }
}

for (const input of preview.querySelectorAll("input[required]")) {
  const isPostcode = input.id === "checkout-postcode";
  input.addEventListener("blur", () => validateRequired(input));
  input.addEventListener("input", () => {
    if (isPostcode || input.hasAttribute("aria-invalid")) {
      validateRequired(input);
    }
  });
}

const reference = preview.querySelector("[data-checkout-reference-summary]");
const referenceDelivery = preview.querySelector("[data-checkout-reference-delivery]");
const mockSummary = preview.querySelector("#checkout-mock-summary");
const quoteSummary = preview.querySelector("#checkout-quote-summary");
const mockToggle = document.querySelector("[data-checkout-summary-switch]");
const quoteToggle = document.querySelector("[data-checkout-quote-switch]");
const changeSummary = preview.querySelector("#checkout-changed-quote");
const changeToggle = document.querySelector("[data-checkout-change-switch]");

function showSummary(summary) {
  reference.hidden = summary !== reference;
  referenceDelivery.hidden = reference.hidden;
  mockSummary.hidden = summary !== mockSummary;
  quoteSummary.hidden = summary !== quoteSummary;
  mockToggle.setAttribute("aria-pressed", String(!mockSummary.hidden));
  quoteToggle.setAttribute("aria-pressed", String(!quoteSummary.hidden));
  changeSummary.hidden = summary !== changeSummary;
  changeToggle.setAttribute("aria-pressed", String(!changeSummary.hidden));
}

quoteToggle.addEventListener("click", () => {
  showSummary(quoteSummary.hidden ? quoteSummary : reference);
  if (!quoteSummary.hidden) {
    renderCheckoutQuote(quoteSummary);
  }
});

changeToggle.addEventListener("click", () => {
  showSummary(changeSummary.hidden ? changeSummary : reference);
  if (!changeSummary.hidden) {
    renderChangedCheckoutQuote(changeSummary);
    changeSummary.querySelector("h2").focus();
  }
});

if (import.meta.env.DEV && apiSettings.mode === "mock") {
  const loadMockSummary = createMockCheckoutSummary(mockSummary);
  mockToggle.hidden = false;
  mockToggle.addEventListener("click", () => {
    showSummary(mockSummary.hidden ? mockSummary : reference);
    if (!mockSummary.hidden) {
      void loadMockSummary();
    }
  });
}
