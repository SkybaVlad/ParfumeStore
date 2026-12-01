const status = document.getElementById("signin-status");
const form = status.closest("form");
const { email, password } = form.elements;
const unavailableMessage = status.textContent;

status.textContent = "";
status.setAttribute("role", "status");

const fields = [
  { input: email, requiredMessage: "Enter your email address." },
  { input: password, requiredMessage: "Enter your password." },
].map(({ input, requiredMessage }) => {
  const error = document.createElement("p");
  error.id = `${input.id}-error`;
  error.setAttribute("aria-live", "polite");
  error.style.display = "contents";
  input.after(error);
  const descriptions = [input.getAttribute("aria-describedby"), error.id].filter(Boolean);
  input.setAttribute("aria-describedby", descriptions.join(" "));

  function validate() {
    let message = "";
    if (input.validity.valueMissing) {
      message = requiredMessage;
    } else if (input.validity.typeMismatch) {
      message = "Enter a valid email address.";
    }

    if (error.textContent !== message) {
      error.textContent = message;
      error.className = message ? "field-message field-message--error" : "";
      error.style.display = message ? "" : "contents";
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
