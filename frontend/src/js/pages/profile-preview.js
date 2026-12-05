import { t } from "../core/i18n.js";
const form = document.querySelector("[data-profile-preview-form]");
const fields = [...form.querySelectorAll("input")];
const status = form.querySelector("[data-profile-validation-status]");
const key = "aroma:profile";

try {
  const saved = JSON.parse(localStorage.getItem(key) || "{}");
  for (const field of fields) {
    if (typeof saved[field.id] === "string") {
      field.value = saved[field.id];
    }
  }
} catch {
  status.textContent = t("profile.couldNotReadSavedProfile");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const profile = Object.fromEntries(fields.map((field) => [field.id, field.value.trim()]));
  if (fields.some((field) => field.required && !profile[field.id])) {
    status.textContent = t("profile.fillInAllRequiredFields");
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(profile));
    status.textContent = t("profile.profileSavedInThisBrowser");
  } catch {
    status.textContent = t("profile.couldNotSaveProfileDetails");
  }
});
