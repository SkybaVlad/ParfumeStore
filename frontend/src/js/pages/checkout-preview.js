import { t } from "../core/i18n.js";
import { createMockCheckoutSummary } from "./checkout-mock-summary.js";

const preview = document.querySelector("[data-checkout-preview]");
const requiredMessage = preview.querySelector("[data-checkout-required-message]");
const form = preview.querySelector("form");
const status = preview.querySelector(".checkout-page__validation-status");

function validateRequired(input) {
  input.setCustomValidity(input.value.trim() ? "" : t("checkout.enterAValue"));
  const invalid = !input.validity.valid;
  const wasInvalid = input.getAttribute("aria-invalid") === "true";
  if (invalid && wasInvalid) {
    const message = preview.querySelector("#" + input.id + "-error");
    message.textContent = input.validity.typeMismatch ? t("validation.email") : t("validation.required");
    return;
  }
  if (invalid === wasInvalid) {
    return;
  }

  const errorId = `${input.id}-error`;
  if (invalid) {
    const message = requiredMessage.content.firstElementChild.cloneNode(true);
    message.id = errorId;
    message.textContent = input.validity.typeMismatch ? t("validation.email") : t("validation.required");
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
  input.addEventListener("invalid", () => validateRequired(input));
  input.addEventListener("blur", () => validateRequired(input));
  input.addEventListener("input", () => {
    validateRequired(input);
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  for (const input of form.querySelectorAll("input[required]")) {
    validateRequired(input);
  }
  if (form.reportValidity()) {
    status.textContent = t("checkout.deliveryDetailsAreValidThis");
  }
});

void createMockCheckoutSummary(document.querySelector("#checkout-mock-summary"))();
