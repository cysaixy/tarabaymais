import { toast } from "sonner";

const TITLE = "May sagot na si Maisy! 🌽";

/** Short preview of the answer for the notification body (no markdown). */
export function previewAnswer(answer: string, max = 90): string {
  const plain = answer.replace(/\s*\[\d+\]/g, "").replace(/[*_#`>]/g, "").replace(/\s+/g, " ").trim();
  return plain.length > max ? `${plain.slice(0, max).replace(/\s+\S*$/, "")}…` : plain;
}

/**
 * Tells the farmer the AI answer is ready.
 * - App in front: a toast with a "Tingnan" (view) button.
 * - App in the background / phone screen elsewhere: a phone notification
 *   (only if notifications were already allowed; we never prompt here).
 * - A short vibration on phones that support it.
 */
export async function notifyAnswerReady(opts: {
  answer: string;
  /** true when the AI was busy and the answer came straight from the DA guide. */
  fallback?: boolean;
  onView: () => void;
}): Promise<void> {
  const body = opts.fallback
    ? `Mula sa gabay ng DA: ${previewAnswer(opts.answer)}`
    : previewAnswer(opts.answer);

  try {
    navigator.vibrate?.(200);
  } catch {
    /* not supported */
  }

  const hidden = document.visibilityState === "hidden";
  const canNotify =
    "Notification" in window && Notification.permission === "granted";

  if (hidden && canNotify) {
    const options: NotificationOptions = {
      body,
      icon: "/pwa-192x192.png",
      badge: "/pwa-192x192.png",
      tag: "maisy-answer",
      data: { url: "/farmer/chat" },
    };
    try {
      // Android Chrome only allows notifications through the service worker.
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) {
        await reg.showNotification(TITLE, options);
        return;
      }
      const n = new Notification(TITLE, options);
      n.onclick = () => {
        window.focus();
        opts.onView();
        n.close();
      };
      return;
    } catch {
      /* fall through to the in-app toast */
    }
  }

  toast.success(TITLE, {
    description: body,
    duration: 8000,
    action: { label: "Tingnan", onClick: opts.onView },
  });
}
