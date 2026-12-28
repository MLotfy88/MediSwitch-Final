import { SITE_URL } from "../lib/site";

export const runtime = "edge";

export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/search", "/favorites", "/history", "/profile"],
        // Ahrefs/Semrush honor Crawl-delay; it keeps their parallel crawls
        // from bursting D1 and turning SSR pages into 5xx errors.
        crawlDelay: 2,
      },
    ],
    host: SITE_URL,
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
