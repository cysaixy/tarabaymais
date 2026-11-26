import { env } from "../config/env";

/**
 * SMS via Semaphore (https://semaphore.co), common for PH LGU apps.
 * Disabled unless SEMAPHORE_API_KEY is set; then send() returns false.
 */
export class SmsService {
  static isEnabled(): boolean {
    return Boolean(env.SEMAPHORE_API_KEY);
  }

  static async send(phone: string, message: string): Promise<boolean> {
    if (!env.SEMAPHORE_API_KEY) return false;
    try {
      const body = new URLSearchParams({
        apikey: env.SEMAPHORE_API_KEY,
        number: phone,
        message: message.slice(0, 450),
        ...(env.SEMAPHORE_SENDER_NAME && { sendername: env.SEMAPHORE_SENDER_NAME }),
      });
      const res = await fetch("https://api.semaphore.co/api/v4/messages", {
        method: "POST",
        body,
      });
      if (!res.ok) {
        console.error(`[SMS] Semaphore responded ${res.status}`);
        return false;
      }
      return true;
    } catch (error) {
      console.error("[SMS] Send failed:", error);
      return false;
    }
  }
}
