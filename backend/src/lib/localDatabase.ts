/**
 * Guard for dev scripts that write to the database (demo seed, setup), so
 * they never run against a shared or hosted database by accident. A local
 * `.env` often points at the team's hosted database.
 */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1", "host.docker.internal"]);

/** The host in a Postgres URL, or null when it is missing or unreadable. */
export function databaseHost(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

/**
 * True for this machine, or a Docker Compose service such as `db`: a name
 * with no dot (and not an IPv6 address) can't be an internet host.
 */
export function isLocalDatabaseUrl(url: string | undefined): boolean {
  const host = databaseHost(url);
  if (!host) return false;
  if (LOCAL_HOSTS.has(host) || host.endsWith(".localhost")) return true;
  return !host.includes(".") && !host.includes(":") && !host.includes("[");
}

/**
 * Exits unless DATABASE_URL is local. Set ALLOW_REMOTE_DB=true to run on
 * purpose against another database. `allowInProduction` lets a setup step
 * run when deploying (NODE_ENV=production).
 */
export function assertLocalDatabase(
  scriptName: string,
  options: { allowInProduction?: boolean } = {},
): void {
  const url = process.env.DATABASE_URL;
  if (isLocalDatabaseUrl(url)) return;
  if (process.env.ALLOW_REMOTE_DB === "true") {
    console.warn(`⚠️ ${scriptName}: ALLOW_REMOTE_DB=true, running against ${databaseHost(url)}.`);
    return;
  }
  if (options.allowInProduction && process.env.NODE_ENV === "production") return;

  console.error(
    `Refusing to run ${scriptName}: DATABASE_URL points at ` +
      `"${databaseHost(url) ?? "(not set or unreadable)"}", not a local database.\n` +
      "Point DATABASE_URL at a local or disposable database, or set " +
      "ALLOW_REMOTE_DB=true if you really mean to change that database.",
  );
  process.exit(1);
}
