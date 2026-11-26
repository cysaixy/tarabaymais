const DEFAULT_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:5173", // Vite
  "http://localhost:4173", // PWA preview
  "http://localhost:8081", // Expo Metro
  "http://10.0.2.2:8081", // Android emulator
];

/** Only this project's Vercel deployments, not every site hosted on vercel.app. */
const DEFAULT_VERCEL_PREFIX = "tarabay";

export function buildOriginChecker(opts: {
  clientOrigins?: string | undefined;
  vercelPrefix?: string | undefined;
}):(origin: string | undefined) => boolean {
  const exact = new Set([
    ...DEFAULT_ORIGINS,
    ...(opts.clientOrigins ?? "")
      .split(",")
      .map((s) => s.trim().replace(/\/$/, ""))
      .filter(Boolean),
  ]);
  const prefix = (opts.vercelPrefix ?? DEFAULT_VERCEL_PREFIX).toLowerCase();

  return (origin) => {
    // Server-to-server and same-origin requests carry no Origin header.
    if (!origin) return true;
    if (exact.has(origin)) return true;
    try {
      const { protocol, hostname } = new URL(origin);
      return (
        protocol === "https:" &&
        prefix.length > 0 &&
        hostname.endsWith(".vercel.app") &&
        hostname.toLowerCase().startsWith(prefix)
      );
    } catch {
      return false;
    }
  };
}

let checker: ((origin: string | undefined) => boolean) | null = null;

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!checker) {
    checker = buildOriginChecker({
      clientOrigins: process.env.CLIENT_ORIGINS,
      vercelPrefix: process.env.VERCEL_PREVIEW_PREFIX,
    });
  }
  return checker(origin);
}
