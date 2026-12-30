import nextHandler from "@cloudflare/next-on-pages/fetch-handler";
import { isRscRequest, servePrerender } from "./prerender.js";

/**
 * Cloudflare Pages Functions entrypoint.
 *
 * 1) RSC/prefetch requests from next/link: answer with a tiny 204 instead of
 *    invoking React. Next.js intentionally treats a non-flight response as
 *    "MPA navigation" and does a normal full-page load, which is served from
 *    the pre-rendered archive below. This keeps link prefetching and client
 *    navigation from re-introducing cold SSR CPU load.
 *
 * 2) Clean public pages: served from the build-time pre-rendered gzip archive
 *    in worker/prerender.js through the Pages ASSETS binding + Cache API. This
 *    is the normal path for browsers, Googlebot, Ahrefs, etc.
 *
 * 3) Everything else (search results, unknown paths, redirects, /api/*):
 *    the existing edge HTML cache + Next.js SSR handler, with last-known-good
 *    fallback and the busy page as the final safety net.
 */

const CACHE_BASE = "https://html-cache.mediswitch.internal";
// Long-lived per-build copy of every clean HTML page. The primary cache key
// expires with its TTL; this copy is only read when Next.js SSR fails, so a
// transient error serves the last good render instead of an error page.
const FALLBACK_CACHE_BASE = "https://html-fallback.mediswitch.internal";
// Cross-build last resort: keyed WITHOUT the commit SHA, read only when the
// per-build fallback misses (e.g. right after a deploy while D1 is over quota).
const GLOBAL_FALLBACK_CACHE_BASE = "https://html-global-fallback.mediswitch.internal";

// NOTE: do NOT add an in-memory "max concurrent renders" gate here. When the
// Workers runtime kills an over-limit render (exceededResources -> 503), the
// pending promise never settles, so a module-level counter can never be
// decremented and the isolate stays poisoned, returning 503 for every later
// cold-cache render.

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

async function getCache() {
  try {
    if (typeof caches !== "undefined" && caches.default) return caches.default;
  } catch {}
  return null;
}

async function legacyFetch(request, env, ctx, url) {
  const plan = cachePlan(request, url);
  if (!plan) return nextHandler.fetch(request, env, ctx);

  const cache = await getCache();
  if (!cache) return nextHandler.fetch(request, env, ctx);

  const buildId =
    (env && (env.CF_PAGES_COMMIT_SHA || env.CF_PAGES_VERIFICATION_ID)) || "dev";
  const cacheKey = new Request(`${CACHE_BASE}/${buildId}${plan.key}`, {
    method: "GET",
  });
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

  // Serve the last good render when SSR fails (transient errors, 5xx).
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

  let res;
  try {
    res = await nextHandler.fetch(request, env, ctx);
  } catch {
    const stale = await serveStale();
    if (stale) return stale;
    return tooBusy();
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
      // The cache key already scopes the variant (path + query + build), so
      // Vary must not block/alter Cache API matches.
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
}

export default {
  async fetch(request, env, ctx) {
    let url = null;
    try {
      url = new URL(request.url);
    } catch {
      return nextHandler.fetch(request, env, ctx);
    }

    if (
      (request.method === "GET" || request.method === "HEAD") &&
      !url.pathname.startsWith("/api/") &&
      isRscRequest(request, url)
    ) {
      return new Response(null, {
        status: 204,
        headers: {
          "Cache-Control": "no-store",
          "X-Edge-Cache": "RSC-BYPASS",
        },
      });
    }

    try {
      const prerendered = await servePrerender(request, env, ctx, url);
      if (prerendered) return prerendered;
    } catch {
      // Archive unavailable/corrupt: fall back to the existing SSR path.
    }

    return legacyFetch(request, env, ctx, url);
  },
};
