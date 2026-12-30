import { API_BASE } from "./site";
// Last-known /api/config snapshot (refreshed by deploy-web.yml before every
// build; must stay in sync with worker/entry.js). Used when the worker is
// unreachable so ads keep their last-known switches instead of turning off.
import adConfigSeed from "../data/ad-config-seed.json";

/**
 * Server-side reader for the admin dashboard's ad switches.
 *
 * The dashboard writes the same `app_config` row the Flutter app reads from
 * `/api/config`:
 *   ads_master_enabled  master kill switch
 *   banner_enabled      banner ads (Auto ads on the web)
 *   banner_test_mode    Google test ads (manual units — not used by web)
 *   ad_placement_*      per-placement switches (manual units — not used by web)
 *
 * Used by /api/ad-config for the client-side Auto ads loader. The primary
 * snapshot is cached at the Cloudflare edge for 15s so dashboard changes reach
 * the site quickly. A long-lived fallback copy plus the build-time seed keep
 * the last-known switches when the worker/D1 is unreachable; if nothing can be
 * read we treat ads as off — never show ads the dashboard may have turned off.
 */
const CACHE_KEY = "https://mediswitch-web.internal/ad-config";
// Kept in sync with the cache snapshot written here; no longer part of any HTML
// cache key because HTML is pre-rendered without per-request ad decisions.
const FALLBACK_CACHE_KEY = "https://mediswitch-web.internal/ad-config-fallback";
const CACHE_TTL_SECONDS = 15;
const FALLBACK_TTL_SECONDS = 86400;
const FETCH_TIMEOUT_MS = 5000;

function toBool(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  return String(value).trim().toLowerCase() === "true";
}

async function readCachedJson(cache, key) {
  if (!cache) return null;
  try {
    const hit = await cache.match(new Request(key));
    if (!hit) return null;
    return await hit.json();
  } catch {
    return null;
  }
}

async function writeConfigCache(cache, config) {
  if (!cache || !config) return;
  try {
    const snapshot = JSON.stringify(config);
    await cache.put(
      new Request(CACHE_KEY),
      new Response(snapshot, {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}`,
        },
      }),
    );
    await cache.put(
      new Request(FALLBACK_CACHE_KEY),
      new Response(snapshot, {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${FALLBACK_TTL_SECONDS}, s-maxage=${FALLBACK_TTL_SECONDS}`,
        },
      }),
    );
  } catch {}
}

async function fetchLiveConfig() {
  let timer = null;
  try {
    const controller = new AbortController();
    timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(`${API_BASE}/api/config`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const raw = await res.json();
    if (!raw || typeof raw !== "object" || !Object.keys(raw).length) return null;
    return mapConfig(raw) || null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function getAdConfig() {
  const cache =
    typeof caches !== "undefined" && caches && caches.default
      ? caches.default
      : null;

  // Fresh primary snapshot (15s TTL) — dashboard switches stay live.
  const primary = await readCachedJson(cache, CACHE_KEY);
  if (primary) return primary;

  // Primary expired: try the live worker first so toggling ads in the admin
  // dashboard takes effect within one 15s window.
  const live = await fetchLiveConfig();
  if (live) {
    await writeConfigCache(cache, live);
    return live;
  }

  // Worker unreachable / D1 outage: keep the last-known switches.
  const fallbackSnapshot = await readCachedJson(cache, FALLBACK_CACHE_KEY);
  if (fallbackSnapshot) return fallbackSnapshot;

  // Cold edge + worker down: fall back to the build-time seed, then ads-off.
  return mapConfig(null);
}

/**
 * Map the raw dashboard config to the switch the web layout uses. `raw` null
 * (worker unreachable) falls back to the build-time seed, then to ads-off —
 * never show ads the dashboard may have turned off.
 */
function mapConfig(raw) {
  const source =
    raw && typeof raw === "object" && Object.keys(raw).length
      ? raw
      : adConfigSeed && typeof adConfigSeed === "object" && Object.keys(adConfigSeed).length
        ? adConfigSeed
        : null;
  if (!source) return null;

  return {
    adsEnabled:
      toBool(source.ads_master_enabled, false) &&
      toBool(source.banner_enabled, true),
  };
}
