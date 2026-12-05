import { t } from "../core/i18n.js";
import { RegistrationService } from "../services/registration-service.js";
import messages from "../../i18n/en.json";

const form = document.querySelector(".auth-page--register .auth-page__form");
const { name: fullName, email } = form.elements;
const password = document.getElementById("register-password");
const confirmPassword = document.getElementById("register-confirm-password");
const fields = [fullName, email, password, confirmPassword];
const requiredMessages = [
  t("auth.register.enterYourFullName"),
  t("signin.enterYourEmailAddress"),
  t("signin.enterYourPassword"),
  t("auth.register.confirmPasswordRequired"),
];
const status = document.getElementById("register-status");
const submitButton = form.querySelector('button[type="submit"]');
const registration = new RegistrationService();
let saving = false;

fullName.pattern = ".*\\S.*";
status.textContent = "";
status.setAttribute("role", "status");

const feedback = fields.map((field) => {
  const error = document.createElement("p");
  error.id = `${field.id}-error`;
  error.setAttribute("aria-live", "polite");
  error.className = "field-message field-message--error field-message--empty";
  field.after(error);

  const descriptions = [field.getAttribute("aria-describedby"), error.id]
    .filter(Boolean);
  field.setAttribute("aria-describedby", descriptions.join(" "));
  return error;
});

function validate(field, index) {
  let message = "";
  if (field.validity.valueMissing || field.validity.patternMismatch) {
    message = requiredMessages[index];
  } else if (field.validity.typeMismatch) {
    message = t("validation.email");
  } else if (field.minLength >= 0 && field.value.length < field.minLength) {
    message = t("auth.minimumLength", { length: field.minLength });
  } else if (field.maxLength >= 0 && field.value.length > field.maxLength) {
    message = t("auth.maximumLength", { length: field.maxLength });
  } else if (field === confirmPassword && field.value !== password.value) {
    message = t("register.passwordsDoNotMatch");
  }

  const error = feedback[index];
  if (error.textContent !== message) {
    error.textContent = message;
    error.classList.toggle("field-message--empty", !message);
  }
  if (message) {
    field.setAttribute("aria-invalid", "true");
  } else {
    field.removeAttribute("aria-invalid");
  }
  return !message;
}

fields.forEach((field, index) => {
  field.addEventListener("blur", () => {
    if (!saving) {
      validate(field, index);
    }
  });
  field.addEventListener("input", () => {
    if (saving) {
      return;
    }
    status.textContent = "";
    if (field.hasAttribute("aria-invalid")) {
      validate(field, index);
    }
    if (field === password && confirmPassword.value) {
      validate(confirmPassword, fields.indexOf(confirmPassword));
    }
  });
});

function setSaving(pending) {
  saving = pending;
  submitButton.disabled = pending;
  for (const field of fields) {
    field.readOnly = pending;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (saving) {
    return;
  }
  const results = fields.map(validate);
  const firstInvalid = results.indexOf(false);
  if (firstInvalid !== -1) {
    status.textContent = "";
    fields[firstInvalid].focus();
    return;
  }
  setSaving(true);
  status.textContent = messages["auth.register.saving"];
  try {
    await registration.saveRequest(fullName.value.trim(), email.value);
    form.reset();
    status.textContent = messages["auth.register.saved"];
  } catch {
    status.textContent = messages["auth.register.saveError"];
  } finally {
    setSaving(false);
  }
});

// Use native validity states with inline feedback in place of browser popups.
form.noValidate = true;
submitButton.disabled = false;
