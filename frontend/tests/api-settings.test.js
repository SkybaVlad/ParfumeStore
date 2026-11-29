import assert from "node:assert/strict";
import test from "node:test";
import { resolveApiSettings } from "../src/js/api/http.js";

test("defaults to mock and supports public API overrides", async () => {
  assert.deepEqual(resolveApiSettings(), { mode: "mock", baseURL: "http://localhost:5174" });
  assert.deepEqual(resolveApiSettings({ VITE_API_BASE_URL: "http://localhost:9000" }), {
    mode: "mock", baseURL: "http://localhost:9000",
  });
  assert.deepEqual(resolveApiSettings({
    VITE_API_MODE: "fastapi", VITE_API_BASE_URL: "http://localhost:8000",
  }), { mode: "fastapi", baseURL: "http://localhost:8000" });
  assert.throws(() => resolveApiSettings({ VITE_API_MODE: "unknown" }), /VITE_API_MODE/);
});
