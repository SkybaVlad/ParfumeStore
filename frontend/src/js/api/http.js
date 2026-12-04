import axios from "axios";

const configuredUrl = import.meta.env.VITE_API_BASE_URL;
const localPreview = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
const baseURL = configuredUrl || (localPreview ? "http://localhost:5174" : "");

export const api = axios.create({ baseURL, timeout: 8000 });

if (!baseURL) {
  const message = "This is the static preview. Product data and saved changes require the local Web Lab 4 json-server demo.";
  const notice = document.createElement("p");
  notice.className = "container";
  notice.setAttribute("data-static-api-notice", "");
  notice.textContent = message;
  document.querySelector("main").prepend(notice);

  api.defaults.adapter = async () => {
    throw new Error(message);
  };
}
