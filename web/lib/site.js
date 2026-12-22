export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "https://mediswitch-api.m-m-lotfy-88.workers.dev";
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://mediswitch-web.pages.dev";
export const SITE_NAME = "MediSwitch";

export { formatPrice, formatEGP, formatCount, formatUpdateDate, formatShortDate, priceChange } from "./format";

/**
 * Fetch from the worker API. Returns parsed `data` or null on 404.
 * No `next.revalidate` option: plain fetch (the API already sends
 * Cache-Control headers, and edge fetch options have been flaky).
 */
export async function api(path) {
  const url = `${API_BASE}${path}`;

  // Edge cache (Cloudflare Pages runtime): shields D1 from repeated and
  // crawler traffic. The API sets per-endpoint Cache-Control headers, which
  // the Cache API honors. Silently skipped in local dev.
  try {
    if (typeof caches !== "undefined" && caches.default) {
      const key = new Request(url);
      const cached = await caches.default.match(key);
      if (cached) {
        const payload = await cached.json();
        return payload.data;
      }
    }
  } catch {}

  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    cf: { cacheEverything: false },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);

  try {
    if (typeof caches !== "undefined" && caches.default) {
      await caches.default.put(new Request(url), res.clone());
    }
  } catch {}

  const payload = await res.json();
  return payload.data;
}
