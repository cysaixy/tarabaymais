import type { ChatLanguage } from "../services/ai.service";

/** Names are shown in their own language. */
export const CHAT_LANGUAGE_OPTIONS: { value: ChatLanguage; label: string }[] = [
  { value: "filipino", label: "Tagalog" },
  { value: "english", label: "English" },
  { value: "ilocano", label: "Ilocano" },
];

const STORAGE_KEY = "tarabay_chat_language";

/** The farmer's last choice on this phone, else their profile's, else Tagalog. */
export function initialChatLanguage(profileLanguage?: string | null): ChatLanguage {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    /* storage blocked */
  }
  const pick = (v: unknown) => CHAT_LANGUAGE_OPTIONS.find((o) => o.value === v)?.value;
  return pick(saved) ?? pick(profileLanguage) ?? "filipino";
}

export function rememberChatLanguage(language: ChatLanguage): void {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    /* private mode: the choice still applies until the page closes */
  }
}
