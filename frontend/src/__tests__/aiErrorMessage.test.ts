import { describe, expect, it } from "vitest";
import { ApiError } from "../lib/api";
import { aiErrorMessage } from "../services/ai.service";

// The message a farmer sees in Maisy's chat when a request fails.
describe("aiErrorMessage", () => {
  const notConfigured =
    "Hindi pa naka-set up ang AI sa server na ito (walang GEMINI_API_KEY). Gumagana pa rin ang ibang bahagi ng app.";

  it("shows the server's reason when the server has no Gemini key", () => {
    // Without this, the Docker demo said "Maraming gumagamit kay Maisy ngayon"
    // (busy, try again later), which retrying never fixes.
    const err = new ApiError(notConfigured, 503, { details: { code: "AI_NOT_CONFIGURED" } });
    expect(aiErrorMessage(err)).toBe(notConfigured);
  });

  it("keeps the server's own message for the AI codes it already passed through", () => {
    for (const code of ["AI_BUSY", "AI_ERROR", "AI_DAILY_LIMIT"]) {
      const err = new ApiError(`mensahe para sa ${code}`, 503, { details: { code } });
      expect(aiErrorMessage(err)).toBe(`mensahe para sa ${code}`);
    }
  });

  it("still says Maisy is busy for a 503 or 429 without a known code", () => {
    const busy = "Maraming gumagamit kay Maisy ngayon. Pakisubukan muli pagkalipas ng ilang minuto.";
    expect(aiErrorMessage(new ApiError("Service Unavailable", 503))).toBe(busy);
    expect(aiErrorMessage(new ApiError("Too Many Requests", 429))).toBe(busy);
  });

  it("never shows raw text for anything else", () => {
    const generic = "Paumanhin, may problema sa pagkuha ng sagot. Pakisubukan muli.";
    expect(aiErrorMessage(new ApiError('{"raw":"provider error"}', 500))).toBe(generic);
    expect(aiErrorMessage(new Error("boom"))).toBe(generic);
  });
});
