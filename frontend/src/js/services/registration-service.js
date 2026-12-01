import { api, apiSettings } from "../api/http.js";

export class RegistrationService {
  async saveRequest(fullName, email) {
    if (apiSettings.mode !== "mock") {
      throw new Error("Registration requests are available only in mock API mode.");
    }

    await api.post("/registration_requests", { full_name: fullName, email });
  }
}
