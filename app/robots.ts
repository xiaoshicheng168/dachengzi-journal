import type { MetadataRoute } from "next";
import { siteUrl } from "./content/site";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  if (process.env.CANDIDATE_URL) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
