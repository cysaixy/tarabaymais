import { initializeApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  RecaptchaVerifier,
} from "firebase/auth";

// Build the configuration object pulling from Vite's secure env layer
export const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    "AIzaSyDemoFallbackKeyForLocalDevelopment123",
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    "tarabay-mais-demo.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "tarabay-mais-demo",
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    "tarabay-mais-demo.appspot.com",
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "123456789012",
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    "1:123456789012:web:abcdef1234567890",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

/**
 * Firebase Auth instance with explicit multi-layer local persistence.
 *
 * Persistence hierarchy:
 * 1. indexedDBLocalPersistence: Survives full browser restart, phone reboot,
 *    and service-worker cache purges.
 * 2. browserLocalPersistence (localStorage): Reliable fallback if IndexedDB is
 *    blocked by private browsing restrictions.
 *
 * Configured at initialization time so no asynchronous session migration occurs.
 */
let authInstance: ReturnType<typeof getAuth>;
try {
  authInstance = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  });
} catch {
  authInstance = getAuth(app);
}

/**
 * Demo only: a build made with `vite build --mode demo` (the Docker demo) and
 * VITE_FIREBASE_AUTH_EMULATOR_URL set signs in through the local Firebase Auth
 * emulator, which sends no SMS (the code is in the emulator's log). Any other
 * build, such as Vercel's `vite build` (mode "production"), drops this code,
 * so it can't be switched on there by accident.
 */
const authEmulatorUrl =
  import.meta.env.MODE === "demo"
    ? import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL
    : undefined;
if (authEmulatorUrl) {
  // The SDK's own warning is a bar fixed over the bottom navigation.
  connectAuthEmulator(authInstance, authEmulatorUrl, { disableWarnings: true });
  console.warn(`[Auth] Demo mode: sign-in uses the Firebase Auth emulator at ${authEmulatorUrl}.`);
}

export const auth = authInstance;

/**
 * Creates (or reuses) an invisible reCAPTCHA verifier bound to a DOM element.
 *
 * Firebase Phone Auth requires a `RecaptchaVerifier` even for test/synthetic
 * numbers — the SDK short-circuits the actual challenge for whitelisted test
 * numbers, but the verifier object must still be passed to
 * `signInWithPhoneNumber`.
 *
 * The verifier is cached on `window` so repeated sends (e.g. "Resend code")
 * do not stack multiple widgets, which Firebase rejects.
 *
 * @param containerId The id of an (empty) DOM element to anchor the widget.
 */
export const getRecaptchaVerifier = (
  containerId = "recaptcha-container",
): RecaptchaVerifier => {
  const w = window as typeof window & {
    __tarabayRecaptcha?: RecaptchaVerifier;
  };

  if (w.__tarabayRecaptcha) {
    return w.__tarabayRecaptcha;
  }

  const el = document.getElementById(containerId);
  if (el) {
    el.innerHTML = "";
  }

  w.__tarabayRecaptcha = new RecaptchaVerifier(auth, containerId, {
    size: "invisible",
  });

  return w.__tarabayRecaptcha;
};

/**
 * Tears down the cached reCAPTCHA verifier and empties the DOM anchor.
 * Call this after a successful confirmation, on error retry, or on unmount
 * so the next auth attempt starts clean without widget collisions.
 */
export const clearRecaptchaVerifier = (
  containerId = "recaptcha-container",
): void => {
  const w = window as typeof window & {
    __tarabayRecaptcha?: RecaptchaVerifier;
  };
  if (w.__tarabayRecaptcha) {
    try {
      w.__tarabayRecaptcha.clear();
    } catch {
      /* ignore */
    }
    w.__tarabayRecaptcha = undefined;
  }
  const el = document.getElementById(containerId);
  if (el) {
    el.innerHTML = "";
  }
};
