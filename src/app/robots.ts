import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/lib/site-url";

/** Only the landing page is public; group pages are private links. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/groups"] },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
