const opener = document.querySelector(".review-preview-trigger");
const overlay = document.querySelector('[aria-labelledby="write-review-heading"]');
const confirmation = document.querySelector(".review-overlay--submitted");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const ratingGroup = overlay.querySelector('[role="radiogroup"]');
const ratingHint = overlay.querySelector("#review-rating-hint");
const ratingControls = [...ratingGroup.querySelectorAll('input[type="radio"]')];
const initialRatingHint = ratingHint.textContent;
let selectedRating = null;
let validationRequested = false;
let finishDissolve = null;

const ratingField = {
  controls: ratingControls,
  error: overlay.querySelector("#review-rating-error"),
  isValid: () => Number.isInteger(selectedRating) && selectedRating >= 1 && selectedRating <= 5,
};

const textFields = ["review-display-name", "review-title", "review-body"].map((id) => {
  const control = overlay.querySelector("#" + id);
  return {
    controls: [control],
    error: overlay.querySelector("#" + id + "-error"),
    isValid: () => control.value.trim().length > 0,
  };
});

const fields = [ratingField, ...textFields];

function showFieldError({ controls, error }, invalid) {
  error.hidden = !invalid;

  for (const control of controls) {
    if (!invalid) {
      control.removeAttribute("aria-invalid");
    } else {
      control.setAttribute("aria-invalid", "true");
    }

    const descriptions = (control.getAttribute("aria-describedby") ?? "").split(/\s+/)
      .filter((id) => id && id !== error.id);
    if (invalid) {
      descriptions.push(error.id);
    }
    if (descriptions.length) {
      control.setAttribute("aria-describedby", descriptions.join(" "));
    } else {
      control.removeAttribute("aria-describedby");
    }
  }
}

function validateField(field) {
  const valid = field.isValid();
  showFieldError(field, !valid);
  return valid;
}

function closeAndResetForm() {
  overlay.close();
  overlay.inert = false;
  selectedRating = null;
  validationRequested = false;
  ratingHint.textContent = initialRatingHint;
  for (const radio of ratingControls) {
    radio.checked = false;
  }
  for (const field of textFields) {
    field.controls[0].value = "";
  }
  for (const field of fields) {
    showFieldError(field, false);
  }
}

function discardAndClose() {
  closeAndResetForm();
  opener.focus();
}

function closeConfirmation() {
  finishDissolve?.();
  confirmation.close();
  opener.focus();
}

function showConfirmation() {
  confirmation.showModal();
  if (reducedMotion.matches) {
    closeAndResetForm();
    return;
  }

  overlay.inert = true;
  const timing = { duration: 200, easing: "ease-out", fill: "both" };
  const outgoing = overlay.animate({ opacity: [1, 0] }, timing);
  const incoming = confirmation.animate({ opacity: [0, 1] }, timing);

  const finish = () => {
    if (finishDissolve !== finish) {
      return;
    }
    finishDissolve = null;
    closeAndResetForm();
    outgoing.cancel();
    incoming.cancel();
  };
  finishDissolve = finish;
  outgoing.onfinish = finish;
}

export function enableDetailsReviewPreview(name, concentration) {
  const fragranceType = typeof concentration === "string" ? concentration.trim() : "";
  overlay.querySelector(".review-overlay__subtitle").textContent =
    fragranceType ? name + " · " + fragranceType : name;
  document.querySelector("[data-details-reviews-unavailable]").hidden = true;
  document.querySelector("#review-preview-notice").hidden = false;
  opener.disabled = false;
}

opener.addEventListener("click", () => {
  overlay.showModal();
  overlay.scrollTop = 0;
});
overlay.querySelector(".review-overlay__cancel").addEventListener("click", discardAndClose);
overlay.addEventListener("cancel", (event) => {
  event.preventDefault();
  discardAndClose();
});

confirmation.querySelector(".review-overlay__back").addEventListener("click", closeConfirmation);
confirmation.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeConfirmation();
});
reducedMotion.addEventListener("change", (event) => {
  if (event.matches) {
    finishDissolve?.();
  }
});

ratingGroup.addEventListener("change", (event) => {
  selectedRating = Number(event.target.value);
  const stars = "★".repeat(selectedRating) + "☆".repeat(5 - selectedRating);
  ratingHint.textContent = `${stars} · ${selectedRating} / 5`;
  if (validationRequested) {
    validateField(ratingField);
  }
});

for (const field of textFields) {
  field.controls[0].addEventListener("input", () => {
    if (validationRequested) {
      validateField(field);
    }
  });
}

overlay.querySelector(".review-overlay__validate").addEventListener("click", () => {
  validationRequested = true;
  const invalidFields = fields.filter((field) => !validateField(field));
  if (invalidFields.length) {
    invalidFields[0].controls[0].focus();
    return;
  }
  showConfirmation();
});
