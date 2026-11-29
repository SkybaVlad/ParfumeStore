import axios from "axios";

export function resolveApiSettings(env = {}) {
  const mode = env.VITE_API_MODE?.trim() || "mock";
  if (mode !== "mock" && mode !== "fastapi") {
    throw new Error("VITE_API_MODE must be mock or fastapi.");
  }

  return {
    mode,
    baseURL: env.VITE_API_BASE_URL?.trim() || (mode === "mock" ? "http://localhost:5174" : "/"),
  };
}

export const apiSettings = resolveApiSettings(import.meta.env);

export const api = axios.create({
  baseURL: apiSettings.baseURL,
  timeout: 8000,
});
