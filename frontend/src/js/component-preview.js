import "./components/site-shell.js";

const email = document.querySelector("#helper-input");
const feedback = document.querySelector("#helper-message");
const icon = feedback.querySelector("img");
const message = feedback.lastElementChild;

email.addEventListener("change", () => {
  const state = email.validity.valid ? "success" : "error";
  email.setAttribute("aria-invalid", String(!email.validity.valid));
  feedback.className = "field-message field-message--" + state;
  icon.src = import.meta.env.BASE_URL + "aroma/" + state + ".svg";
  message.textContent = email.validity.valid ? "Email address is valid." : email.validationMessage;
});
