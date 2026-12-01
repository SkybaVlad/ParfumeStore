const form = document.querySelector("[data-profile-preview-form]");
const fields = [...form.querySelectorAll("input")];
const nameFields = fields.filter((field) => field.type === "text");
const errorTemplate = form.querySelector("[data-profile-error-template]");
const status = form.querySelector("[data-profile-validation-status]");
const checkedNames = new Set();
const errors = new Map();
const fullNameError = "First and last name together must be 120 characters or fewer.";

function updateDirtyState() {
  let formDirty = false;
  for (const field of fields) {
    const dirty = field.value !== field.defaultValue;
    field.dataset.profileDirty = String(dirty);
    formDirty ||= dirty;
  }
  form.dataset.profileDirty = String(formDirty);
}

function showError(field, message) {
  const current = errors.get(field);
  if (current?.textContent === message || (!current && !message)) {
    return;
  }

  const errorId = `${field.id}-error`;
  const descriptions = (field.getAttribute("aria-describedby") ?? "").split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (message) {
    const error = current ?? errorTemplate.content.firstElementChild.cloneNode(true);
    error.id = errorId;
    error.textContent = message;
    if (!current) {
      field.after(error);
      errors.set(field, error);
    }
    descriptions.push(errorId);
    field.setAttribute("aria-invalid", "true");
  } else {
    current.remove();
    errors.delete(field);
    field.removeAttribute("aria-invalid");
  }

  if (descriptions.length) {
    field.setAttribute("aria-describedby", descriptions.join(" "));
  } else {
    field.removeAttribute("aria-describedby");
  }
}

function validate(field) {
  const previous = new Set([...errors.values()].map((error) => error.textContent));
  if (nameFields.includes(field)) {
    checkedNames.add(field);
    const names = nameFields.map((name) => name.value.trim());
    const tooLong = names.every(Boolean) && [...names.join(" ")].length > 120;
    nameFields.forEach((name, index) => {
      let message = tooLong ? fullNameError : "";
      if (!names[index] && checkedNames.has(name)) {
        message = index === 0 ? "Enter your first name." : "Enter your last name.";
      }
      showError(name, message);
    });
  } else if (field.type === "email") {
    let message = "";
    if (field.validity.valueMissing) {
      message = "Enter your email address.";
    } else if ([...field.value].length > 254) {
      message = "Email address must be 254 characters or fewer.";
    } else if (field.validity.typeMismatch) {
      message = "Enter a valid email address.";
    }
    showError(field, message);
  } else {
    showError(field, [...field.value].length > 32 ? "Phone number must be 32 characters or fewer." : "");
  }

  const current = new Set([...errors.values()].map((error) => error.textContent));
  const newMessages = [...current].filter((message) => !previous.has(message));
  if (newMessages.length) {
    status.textContent = newMessages.join(" ");
  } else if ([...previous].some((message) => !current.has(message))) {
    status.textContent = "";
  }
}

for (const field of fields) {
  field.addEventListener("blur", () => {
    if (field.value !== field.defaultValue) {
      validate(field);
    }
  });
  field.addEventListener("input", () => {
    if (errors.has(field)) {
      validate(field);
    }
  });
  field.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
    }
  });
}

form.addEventListener("input", updateDirtyState);
form.addEventListener("change", updateDirtyState);
form.addEventListener("submit", (event) => event.preventDefault());
updateDirtyState();

const orderExample = document.querySelector("[data-profile-order-example]");
const exampleToggle = document.querySelector("[data-profile-order-example-toggle]");
const exampleCards = [...orderExample.content.children];
const referenceCards = [...orderExample.parentElement.querySelectorAll(".profile-order")];

const disclosures = new Map();
let expandedOrderId = null;

function setExpanded(orderId, expanded) {
  const { button, panel } = disclosures.get(orderId);
  button.setAttribute("aria-expanded", String(expanded));
  panel.hidden = !expanded;
}

for (const card of exampleCards) {
  const button = card.querySelector("[data-profile-order-disclosure]");
  if (!button) {
    continue;
  }
  const orderId = button.dataset.profileOrderDisclosure;
  const panel = card.querySelector("#" + button.getAttribute("aria-controls"));
  disclosures.set(orderId, { button, panel });
  button.addEventListener("click", () => {
    const show = expandedOrderId !== orderId;
    if (expandedOrderId !== null) {
      setExpanded(expandedOrderId, false);
    }
    expandedOrderId = show ? orderId : null;
    if (show) {
      setExpanded(orderId, true);
    }
  });
}

exampleToggle.addEventListener("click", () => {
  const showExample = exampleToggle.getAttribute("aria-pressed") === "false";
  if (showExample) {
    referenceCards.forEach((card) => card.remove());
    orderExample.after(...exampleCards);
  } else {
    orderExample.content.append(...exampleCards);
    orderExample.after(...referenceCards);
  }
  exampleToggle.setAttribute("aria-pressed", String(showExample));
});
