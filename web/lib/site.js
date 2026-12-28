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
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

  // Crawler bursts hit D1 with dozens of parallel unique lookups and D1
  // occasionally answers 500/429 / drops the connection. These errors are
  // transient — exponential backoff retries turn a failing SSR response
  // into a 200 instead of an error page.
  const backoff = (attempt) =>
    Math.min(900, 120 * 2 ** attempt) + Math.floor(Math.random() * 80);
  let lastError = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let res;
    try {
      res = await fetch(url, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        cf: { cacheEverything: false },
      });
    } catch (e) {
      lastError = e;
      await sleep(backoff(attempt));
      continue;
    }
    if (res.status === 404) return null;
    if (res.status >= 500 || res.status === 429) {
      lastError = new Error(`API ${path} failed: ${res.status}`);
      try {
        await res.arrayBuffer();
      } catch {}
      await sleep(backoff(attempt));
      continue;
    }
    if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);

    try {
      if (typeof caches !== "undefined" && caches.default) {
        await caches.default.put(new Request(url), res.clone());
      }
    } catch {}

    const payload = await res.json();
    return payload.data;
  }
  throw lastError || new Error(`API ${path} failed`);
}
