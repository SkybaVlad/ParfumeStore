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
  status.textContent = "Could not read saved profile details.";
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const profile = Object.fromEntries(fields.map((field) => [field.id, field.value.trim()]));
  if (fields.some((field) => field.required && !profile[field.id])) {
    status.textContent = "Fill in all required fields.";
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(profile));
    status.textContent = "Profile saved in this browser.";
  } catch {
    status.textContent = "Could not save profile details.";
  }
});
