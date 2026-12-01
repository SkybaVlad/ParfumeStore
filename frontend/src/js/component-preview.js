import "./components/site-shell.js";
import { api, apiSettings } from "./api/http.js";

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

async function initLabRating() {
  const endpoint = "/aroma_lab_ratings/1";
  const demo = document.querySelector("#lab-rating-demo");
  const select = document.querySelector("#lab-rating");
  const score = document.querySelector("#lab-rating-score");
  const error = document.querySelector("#lab-rating-error");
  let confirmedRating;

  function showRating(rating) {
    select.value = String(rating);
    score.textContent = `Demo rating: ${rating} out of 5`;
  }

  demo.hidden = false;
  try {
    const { data } = await api.get(endpoint);
    confirmedRating = data.rating;
    showRating(confirmedRating);
  } catch {
    score.textContent = "";
    error.textContent = "Could not load the demo rating. Reload to try again.";
    return;
  }

  select.querySelector('option[value=""]').disabled = true;
  select.disabled = false;
  select.addEventListener("change", async () => {
    const rating = Number(select.value);
    select.disabled = true;
    error.textContent = "";
    showRating(rating);

    try {
      const { data } = await api.patch(endpoint, { rating });
      confirmedRating = data.rating;
      showRating(confirmedRating);
    } catch {
      showRating(confirmedRating);
      error.textContent = "Could not save the demo rating. The previous rating was restored.";
    } finally {
      select.disabled = false;
    }
  });
}

if (apiSettings.mode === "mock") {
  initLabRating();
}
