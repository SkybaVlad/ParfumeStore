import messages from "../../i18n/en.json";

const form = document.querySelector(".auth-page--register .auth-page__form");
const { name: fullName, email } = form.elements;
const password = document.getElementById("register-password");
const confirmPassword = document.getElementById("register-confirm-password");
const fields = [fullName, email, password, confirmPassword];
const requiredMessages = [
  "Enter your full name.",
  "Enter your email address.",
  "Enter your password.",
  "Re-enter your password.",
];
const status = document.getElementById("register-status");
const submitButton = form.querySelector('button[type="submit"]');
let registration = null;
if (import.meta.env.DEV) {
  const { apiSettings } = await import("../api/http.js");
  if (apiSettings.mode === "mock") {
    const { RegistrationService } = await import("../services/registration-service.js");
    registration = new RegistrationService();
  }
}
let saving = false;

fullName.pattern = ".*\\S.*";
if (registration) {
  status.textContent = "";
}
status.setAttribute("role", "status");

const feedback = fields.map((field) => {
  const error = document.createElement("p");
  error.id = `${field.id}-error`;
  error.setAttribute("aria-live", "polite");
  // Keep the live region mounted without adding an empty row to the field grid.
  error.style.display = "contents";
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
    message = "Enter a valid email address.";
  } else if (field.minLength >= 0 && field.value.length < field.minLength) {
    message = `Enter at least ${field.minLength} characters.`;
  } else if (field.maxLength >= 0 && field.value.length > field.maxLength) {
    message = `Enter no more than ${field.maxLength} characters.`;
  } else if (field === confirmPassword && field.value !== password.value) {
    message = "Passwords do not match.";
  }

  const error = feedback[index];
  if (error.textContent !== message) {
    error.textContent = message;
    error.className = message ? "field-message field-message--error" : "";
    error.style.display = message ? "" : "contents";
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
    if (registration) {
      status.textContent = "";
    }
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
    if (registration) {
      status.textContent = "";
    }
    fields[firstInvalid].focus();
    return;
  }
  if (!registration) {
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
