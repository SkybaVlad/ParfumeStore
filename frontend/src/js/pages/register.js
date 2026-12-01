const form = document.querySelector(".auth-page--register .auth-page__form");
const { name: fullName, email, password, confirmPassword } = form.elements;
const fields = [fullName, email, password, confirmPassword];
const requiredMessages = [
  "Enter your full name.",
  "Enter your email address.",
  "Enter your password.",
  "Re-enter your password.",
];
const status = document.getElementById("register-status");
const unavailableMessage = status.textContent;

fullName.pattern = ".*\\S.*";
status.textContent = "";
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
  field.addEventListener("blur", () => validate(field, index));
  field.addEventListener("input", () => {
    status.textContent = "";
    if (field.hasAttribute("aria-invalid")) {
      validate(field, index);
    }
    if (field === password && confirmPassword.value) {
      validate(confirmPassword, fields.indexOf(confirmPassword));
    }
  });
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const results = fields.map(validate);
  const firstInvalid = results.indexOf(false);
  if (firstInvalid !== -1) {
    status.textContent = "";
    fields[firstInvalid].focus();
    return;
  }
  status.textContent = unavailableMessage;
});

// Use native validity states with inline feedback in place of browser popups.
form.noValidate = true;
form.querySelector('button[type="submit"]').disabled = false;
