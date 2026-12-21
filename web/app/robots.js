import { SITE_URL } from "../lib/site";

export const runtime = "edge";

export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/search"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
