/** @file Which database this deployment connects to; previews never fall back to production's. */
type Env = Record<string, string | undefined>;

/**
 * Connection string for the current environment. Vercel previews read only
 * `PREVIEW_DATABASE_URL` and throw without it, so a missing setting stops the preview instead of
 * exposing production data. Everywhere else it is `DATABASE_URL`.
 */
export function getDatabaseUrl(env: Env = process.env): string | undefined {
  if (env.VERCEL_ENV !== "preview") return env.DATABASE_URL;
  if (!env.PREVIEW_DATABASE_URL) {
    throw new Error(
      "PREVIEW_DATABASE_URL is not set. Preview deployments need their own database: add it in " +
        "Vercel → Environment Variables, for Preview only."
    );
  }
  return env.PREVIEW_DATABASE_URL;
}
