import { api } from "../api/http.js";

export class RegistrationService {
  async saveRequest(fullName, email) {
    await api.post("/registration_requests", { full_name: fullName, email });
  }
}
