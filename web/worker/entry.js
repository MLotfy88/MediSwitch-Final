import nextHandler from "@cloudflare/next-on-pages/fetch-handler";

/**
 * Edge HTML cache wrapper for the next-on-pages worker.
 *
 * The site is server-rendered by Next.js on Cloudflare Pages Functions. Under
 * crawler bursts (tens of thousands of drug pages) every request re-renders
 * React, which pushes the Free-plan worker past its CPU/memory limits and
 * produces 1102 / truncated responses. Caching finished HTML documents in the
 * Cloudflare Cache API means retries, repeated crawler hits and normal repeat
 * visits are served without invoking React at all.
 *
 * Correctness notes:
 *  - The cache key contains the deployment commit SHA, so a new deployment
 *    never serves HTML that references old hashed JS chunks.
 *  - The key also contains a hash of the cached ad-config snapshot (the same
 *    15s Cache API entry the root layout reads). When an admin flips any ad
 *    switch the snapshot changes, so stale HTML with the old AdSense script /
 *    placements is never served. If the snapshot is missing we bypass the
 *    HTML cache and let Next.js refresh it.
 *  - Only clean, public GET document URLs are cached. RSC/prefetch requests,
 *    cookies/auth, reloads, /search, /api and private pages bypass the cache.
 *  - Non-200 responses (404/500/503) and responses with Set-Cookie are never
 *    stored.
 */
const CACHE_BASE = "https://html-cache.mediswitch.internal";
// Must match CACHE_KEY in lib/adConfig.js.
const AD_CONFIG_CACHE_KEY = "https://mediswitch-web.internal/ad-config";

const STATIC_PATHS = new Set([
  "/about",
  "/contact",
  "/privacy",
  "/calculator",
  "/interactions",
]);

const CONTENT_PATHS = new Set(["/blog", "/faq"]);

function baseTtl(pathname) {
  if (pathname === "/") return 300;
  if (pathname === "/drugs" || pathname.startsWith("/drugs/")) return 3600;
  if (/^\/drug\/\d+$/.test(pathname)) return 1800;
  if (pathname === "/blog" || pathname.startsWith("/blog/")) return 21600;
  if (pathname === "/faq" || pathname.startsWith("/faq/")) return 21600;
  if (STATIC_PATHS.has(pathname)) return 43200;
  return 0;
}

function cachePlan(request, url) {
  if (request.method !== "GET") return null;
  if (
    request.headers.get("RSC") ||
    request.headers.get("Next-Router-Prefetch") ||
    request.headers.get("Next-Router-State-Tree") ||
    request.headers.get("Upgrade")
  ) {
    return null;
  }
  if (request.headers.get("Cookie")) return null;
  const cc = (request.headers.get("Cache-Control") || "").toLowerCase();
  if (cc.includes("no-cache") || cc.includes("no-store") || cc.includes("max-age=0")) {
    return null;
  }
  const ttl = baseTtl(url.pathname);
  if (!ttl) return null;
  if (url.search) {
    // Blog/FAQ category + pagination pages are public, crawlable listing pages.
    if (!CONTENT_PATHS.has(url.pathname)) return null;
    for (const key of url.searchParams.keys()) {
      if (key !== "page" && key !== "category") return null;
    }
    return { ttl, key: `${url.pathname}${url.search}` };
  }
  return { ttl, key: url.pathname };
}

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

async function getCache() {
  try {
    if (typeof caches !== "undefined" && caches.default) return caches.default;
  } catch {}
  return null;
}

export default {
  async fetch(request, env, ctx) {
    let url;
    let plan;
    try {
      url = new URL(request.url);
      plan = cachePlan(request, url);
    } catch {
      return nextHandler.fetch(request, env, ctx);
    }
    if (!plan) return nextHandler.fetch(request, env, ctx);

    const cache = await getCache();
    if (!cache) return nextHandler.fetch(request, env, ctx);

    // Respect admin ad switches: hash the same 15s config snapshot the layout
    // uses. A missing/expired snapshot bypasses HTML caching for this request.
    let configSnapshot = "";
    try {
      const cfg = await cache.match(new Request(AD_CONFIG_CACHE_KEY));
      if (!cfg) return nextHandler.fetch(request, env, ctx);
      configSnapshot = await cfg.text();
    } catch {
      return nextHandler.fetch(request, env, ctx);
    }

    const buildId =
      (env && (env.CF_PAGES_COMMIT_SHA || env.CF_PAGES_VERIFICATION_ID)) || "dev";
    const cacheKey = new Request(
      `${CACHE_BASE}/${buildId}/${hashString(configSnapshot)}${plan.key}`,
      { method: "GET" },
    );

    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const headers = new Headers(hit.headers);
        headers.set("X-Edge-Cache", "HIT");
        headers.set("Cache-Control", "private, no-cache, max-age=0, must-revalidate");
        return new Response(hit.body, {
          status: hit.status,
          statusText: hit.statusText,
          headers,
        });
      }
    } catch {}

    const res = await nextHandler.fetch(request, env, ctx);
    try {
      const contentType = res.headers.get("content-type") || "";
      if (
        res.status === 200 &&
        contentType.includes("text/html") &&
        !res.headers.get("set-cookie")
      ) {
        const storedHeaders = new Headers(res.headers);
        storedHeaders.set(
          "Cache-Control",
          `public, max-age=${plan.ttl}, s-maxage=${plan.ttl}`,
        );
        storedHeaders.delete("Set-Cookie");
        // The cache key already scopes the variant (path + query + build +
        // ad-config snapshot), so Vary must not block/alter Cache API matches.
        storedHeaders.delete("Vary");
        storedHeaders.set("X-Edge-Cache", "MISS");
        const stored = new Response(res.clone().body, {
          status: 200,
          statusText: res.statusText,
          headers: storedHeaders,
        });
        if (ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(cache.put(cacheKey, stored).catch(() => {}));
        }
        const liveHeaders = new Headers(res.headers);
        liveHeaders.set("X-Edge-Cache", "MISS");
        return new Response(res.body, {
          status: 200,
          statusText: res.statusText,
          headers: liveHeaders,
        });
      }
    } catch {}
    return res;
  },
};
