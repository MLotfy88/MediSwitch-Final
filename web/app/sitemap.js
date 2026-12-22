import { api, SITE_URL } from "../lib/site";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export default async function sitemap() {
  const staticPages = [
    { url: SITE_URL, changeFrequency: "daily", priority: 1.0 },
    { url: `${SITE_URL}/blog`, changeFrequency: "weekly", priority: 0.6 },
  ].map((page) => ({ ...page, lastModified: new Date() }));

  const postPages = (await import("../lib/posts")).posts.map((post) => ({
    url: `${SITE_URL}/blog/${post.slug}`,
    lastModified: new Date(post.date),
    changeFrequency: "monthly",
    priority: 0.5,
  }));

  let drugPages = [];
  try {
    const ids = await api("/api/web/sitemap-ids", 21600);
    drugPages = ids.map((row) => ({
      url: `${SITE_URL}/drug/${row.id}`,
      lastModified: row.last_price_update ? new Date(row.last_price_update) : new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    }));
  } catch (e) {
    console.error("sitemap ids failed:", e);
  }

  return [...staticPages, ...postPages, ...drugPages];
}
