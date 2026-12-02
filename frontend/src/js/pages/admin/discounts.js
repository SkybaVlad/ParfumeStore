const validValue = {
  rate: (value) => /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) && Number(value) <= 100,
  threshold: (value) => /^(?:(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:\.\d{1,2})?|\.\d{1,2})$/.test(value),
};

function initEditor(dialog) {
  const form = dialog.querySelector("form");
  const fields = [...form.querySelectorAll("input")];
  const errors = fields.map((field) => form.querySelector("#" + field.id + "-error"));

  function showError(field, error, invalid) {
    if (invalid) {
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", error.id);
    } else {
      field.removeAttribute("aria-invalid");
      field.removeAttribute("aria-describedby");
    }
    const message = invalid ? error.dataset.errorMessage : "";
    if (error.textContent !== message) {
      error.textContent = message;
    }
  }

  fields.forEach((field, index) => {
    field.inputMode = "decimal";
    field.addEventListener("input", () => {
      showError(field, errors[index], !validValue[field.name](field.value.trim()));
    });
  });
  form.addEventListener("submit", (event) => event.preventDefault());
  form.querySelector(".discount-edit__cancel").addEventListener("click", () => dialog.close());

  return () => {
    form.reset();
    fields.forEach((field, index) => showError(field, errors[index], false));
  };
}

export function initDiscounts(root) {
  const resetEditors = new Map(
    [...root.querySelectorAll(".discount-edit")].map((dialog) => [dialog, initEditor(dialog)]),
  );
  for (const control of root.querySelectorAll("[data-discount-edit]")) {
    const button = control.querySelector("button");
    const dialog = root.querySelector("#discount-" + control.dataset.discountEdit);
    button.setAttribute("aria-label", control.dataset.editLabel);
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => {
      resetEditors.get(dialog)();
      dialog.showModal();
      dialog.addEventListener("close", () => {
        const visibleButton = [...root.querySelectorAll("[data-discount-edit]")]
          .filter((candidate) => candidate.dataset.discountEdit === control.dataset.discountEdit)
          .map((candidate) => candidate.querySelector("button"))
          .find((candidate) => candidate.getClientRects().length);
        visibleButton?.focus();
      }, { once: true });
    });
  }
}

const root = globalThis.document?.querySelector("[data-admin-discounts]");
if (root) {
  initDiscounts(root);
}
