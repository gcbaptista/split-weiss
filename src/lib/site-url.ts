/**
 * Canonical public origin of the app, e.g. "https://split-weiss.vercel.app".
 * Prefers an explicit NEXT_PUBLIC_SITE_URL, then the production domain Vercel
 * injects automatically. Never derived from the request's Host header, which
 * the client controls.
 */
export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}
