import { t } from "../core/i18n.js";
const status = document.getElementById("signin-status");
const form = status.closest("form");
const { email, password } = form.elements;
const unavailableMessage = status.textContent;

status.textContent = "";
status.setAttribute("role", "status");

const fields = [
  { input: email, requiredMessage: t("signin.enterYourEmailAddress") },
  { input: password, requiredMessage: t("signin.enterYourPassword") },
].map(({ input, requiredMessage }) => {
  const error = document.createElement("p");
  error.id = `${input.id}-error`;
  error.setAttribute("aria-live", "polite");
  error.className = "field-message field-message--error field-message--empty";
  input.after(error);
  const descriptions = [input.getAttribute("aria-describedby"), error.id].filter(Boolean);
  input.setAttribute("aria-describedby", descriptions.join(" "));

  function validate() {
    let message = "";
    if (input.validity.valueMissing) {
      message = requiredMessage;
    } else if (input.validity.typeMismatch) {
      message = t("validation.email");
    }

    if (error.textContent !== message) {
      error.textContent = message;
      error.classList.toggle("field-message--empty", !message);
    }
    if (message) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
    return !message;
  }

  input.addEventListener("blur", validate);
  input.addEventListener("input", () => {
    status.textContent = "";
    if (input.hasAttribute("aria-invalid")) {
      validate();
    }
  });
  return { input, validate };
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const invalid = fields.filter(({ validate }) => !validate());
  if (invalid.length) {
    status.textContent = "";
    invalid[0].input.focus();
    return;
  }
  status.textContent = unavailableMessage;
});

form.noValidate = true;
form.querySelector('button[type="submit"]').disabled = false;
