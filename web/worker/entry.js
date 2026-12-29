import nextHandler from "@cloudflare/next-on-pages/fetch-handler";
// Last-known /api/config snapshot (refreshed by deploy-web.yml before every
// build). Used by this wrapper and lib/adConfig.js when the worker is
// unreachable (D1 outage) so ads and the HTML cache hash stay stable.
import adConfigSeed from "../data/ad-config-seed.json";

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
 *  - The key also contains a hash of the ad-config snapshot (15s primary +
 *    long-lived fallback + build-time seed — the same chain lib/adConfig.js
 *    uses). When an admin flips any ad switch the snapshot changes, so stale
 *    HTML with the old AdSense script / placements is never served. If every
 *    copy is missing we fall back to a stable "nocfg" variant (ads off)
 *    instead of bypassing the cache.
 *  - Only clean, public GET document URLs are cached. RSC/prefetch requests,
 *    cookies/auth, reloads, /search, /api and private pages bypass the cache.
 *  - Non-200 responses (404/500/503) and responses with Set-Cookie are never
 *    stored.
 */
const CACHE_BASE = "https://html-cache.mediswitch.internal";
// Long-lived per-build copy of every clean HTML page. The primary cache key
// expires with its TTL; this copy is only read when Next.js SSR fails, so a
// transient D1/5xx error serves the last good render instead of an error page.
const FALLBACK_CACHE_BASE = "https://html-fallback.mediswitch.internal";
// Cross-build last resort: keyed WITHOUT the commit SHA, read only when the
// per-build fallback misses (e.g. right after a deploy while D1 is over
// quota). Old HTML may reference hashed chunks that no longer exist, but for
// crawlers and stranded visitors it beats a 503.
const GLOBAL_FALLBACK_CACHE_BASE = "https://html-global-fallback.mediswitch.internal";
// Must match CACHE_KEY / FALLBACK_CACHE_KEY in lib/adConfig.js.
const AD_CONFIG_CACHE_KEY = "https://mediswitch-web.internal/ad-config";
const AD_CONFIG_FALLBACK_CACHE_KEY = "https://mediswitch-web.internal/ad-config-fallback";

// Load shedding for the Free-plan Pages Function: Next.js SSR of large pages
// under a crawler burst pushes the isolate past its CPU/memory limits
// (exceededResources -> 503/504). Static data (lib/data.js) made renders cheap,
// but when this many renders are already running in this isolate we serve the
// last good cached copy (or 503 + Retry-After) instead of queueing more work.
const MAX_INFLIGHT_RENDERS = 12;
let inflightRenders = 0;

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

/**
 * The same ad-config snapshot the root layout reads (lib/adConfig.js): the 15s
 * primary copy, its long-lived fallback copy, then the build-time seed. Returns
 * "" when nothing is available (ads render off, stable "nocfg" cache variant).
 */
async function readConfigSnapshot(cache) {
  for (const key of [AD_CONFIG_CACHE_KEY, AD_CONFIG_FALLBACK_CACHE_KEY]) {
    try {
      const cfg = await cache.match(new Request(key));
      if (cfg) return await cfg.text();
    } catch {}
  }
  try {
    if (adConfigSeed && typeof adConfigSeed === "object" && Object.keys(adConfigSeed).length) {
      return JSON.stringify(adConfigSeed);
    }
  } catch {}
  return "";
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

    // Respect admin ad switches: hash the same config snapshot the layout
    // uses (15s primary + long-lived fallback copy in lib/adConfig.js). The
    // fallback keeps the hash STABLE across D1 outages, so cached pages stay
    // hits instead of forcing a cold re-render; a real config change still
    // produces a new hash. When both copies are missing we use a stable
    // "nocfg" variant (ads render off) instead of bypassing the cache.
    const configSnapshot = await readConfigSnapshot(cache);

    const buildId =
      (env && (env.CF_PAGES_COMMIT_SHA || env.CF_PAGES_VERIFICATION_ID)) || "dev";
    const configHash = configSnapshot ? hashString(configSnapshot) : "nocfg";
    const cacheKey = new Request(
      `${CACHE_BASE}/${buildId}/${configHash}${plan.key}`,
      { method: "GET" },
    );
    const fallbackKey = new Request(`${FALLBACK_CACHE_BASE}/${buildId}${plan.key}`, {
      method: "GET",
    });
    const globalFallbackKey = new Request(`${GLOBAL_FALLBACK_CACHE_BASE}${plan.key}`, {
      method: "GET",
    });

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

    // Serve the last good render when SSR fails (transient D1 errors, 5xx).
    // Per-build copy first (same HTML/chunk generation), then the cross-build
    // copy (older HTML, but real content). Never used on the happy path.
    const serveStale = async () => {
      for (const key of [fallbackKey, globalFallbackKey]) {
        try {
          const stale = await cache.match(key);
          if (stale) {
            const headers = new Headers(stale.headers);
            headers.set("X-Edge-Cache", "STALE");
            headers.set("Cache-Control", "private, no-cache, max-age=0, must-revalidate");
            return new Response(stale.body, {
              status: 200,
              statusText: stale.statusText,
              headers,
            });
          }
        } catch {}
      }
      return null;
    };

    const tooBusy = () =>
      new Response(
        `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><meta name="robots" content="noindex"/><title>الخدمة مشغولة مؤقتاً | MediSwitch</title></head><body style="font-family:system-ui,sans-serif;padding:48px 24px;text-align:center"><h1 style="font-size:20px">الخدمة مشغولة مؤقتاً</h1><p style="color:#555">يتم تحديث البيانات الآن، جرّب تحديث الصفحة بعد لحظات.</p></body></html>`,
        {
          status: 503,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Retry-After": "5",
            "Cache-Control": "no-store",
          },
        },
      );

    // Shed load before queueing another React render (see MAX_INFLIGHT_RENDERS).
    if (inflightRenders >= MAX_INFLIGHT_RENDERS) {
      const stale = await serveStale();
      if (stale) return stale;
      return tooBusy();
    }

    let res;
    inflightRenders += 1;
    try {
      res = await nextHandler.fetch(request, env, ctx);
    } catch {
      const stale = await serveStale();
      if (stale) return stale;
      return tooBusy();
    } finally {
      inflightRenders -= 1;
    }

    try {
      const contentType = res.headers.get("content-type") || "";
      if (
        res.status === 200 &&
        contentType.includes("text/html") &&
        !res.headers.get("set-cookie")
      ) {
        const html = await res.text();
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

        const fallbackHeaders = new Headers(storedHeaders);
        fallbackHeaders.set("Cache-Control", "public, max-age=31536000");
        fallbackHeaders.set("X-Edge-Cache", "MISS");

        if (ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(
            (async () => {
              try {
                await cache.put(
                  cacheKey,
                  new Response(html, { status: 200, headers: storedHeaders }),
                );
                await cache.put(
                  fallbackKey,
                  new Response(html, { status: 200, headers: fallbackHeaders }),
                );
                await cache.put(
                  globalFallbackKey,
                  new Response(html, { status: 200, headers: fallbackHeaders }),
                );
              } catch {}
            })(),
          );
        }

        const liveHeaders = new Headers(res.headers);
        liveHeaders.set("X-Edge-Cache", "MISS");
        return new Response(html, {
          status: 200,
          statusText: res.statusText,
          headers: liveHeaders,
        });
      }
      if (res.status >= 500) {
        try {
          await res.arrayBuffer();
        } catch {}
        const stale = await serveStale();
        if (stale) return stale;
        return tooBusy();
      }
    } catch {}
    return res;
  },
};
