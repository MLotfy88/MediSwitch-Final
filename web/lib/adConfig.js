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
 *   banner_test_mode    Google test ads for manual units (data-adtest="on")
 *   ad_placement_*      per-placement switches
 *
 * Cached at the Cloudflare edge for 15s so dashboard changes reach the site
 * quickly without hitting the worker on every page view, plus a long-lived
 * fallback copy (read by this module and by worker/entry.js when computing the
 * HTML cache key). The fallback keeps ads AND the cache hash stable across D1
 * outages; if nothing can be read we treat ads as off — never show ads the
 * dashboard may have turned off.
 */
const PLACEMENT_KEYS = [
  "home_top",
  "home_mid",
  "home_bottom",
  "search_bottom",
  "drug_details_top",
  "drug_details_bottom",
  "between_search_results",
  "between_alternatives",
  "other_bottom",
];

const CACHE_KEY = "https://mediswitch-web.internal/ad-config";
// Must match AD_CONFIG_FALLBACK_CACHE_KEY in worker/entry.js.
const FALLBACK_CACHE_KEY = "https://mediswitch-web.internal/ad-config-fallback";
const CACHE_TTL_SECONDS = 15;
const FALLBACK_TTL_SECONDS = 86400;

function toBool(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  return String(value).trim().toLowerCase() === "true";
}

export async function getAdConfig() {
  try {
    if (typeof caches !== "undefined" && caches.default) {
      const cached = await caches.default.match(new Request(CACHE_KEY));
      if (cached) return await cached.json();
      // Primary expired and the worker may be unreachable (D1 outage): try the
      // long-lived fallback copy, then the live worker, then the build seed.
      const fallbackSnapshot = await caches.default.match(new Request(FALLBACK_CACHE_KEY));
      if (fallbackSnapshot) return await fallbackSnapshot.json();
    }
  } catch {}

  try {
    const res = await fetch(`${API_BASE}/api/config`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return mapConfig(null);
    const config = mapConfig(await res.json());

    try {
      if (typeof caches !== "undefined" && caches.default) {
        const snapshot = JSON.stringify(config);
        const primaryHeaders = {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}`,
        };
        await caches.default.put(
          new Request(CACHE_KEY),
          new Response(snapshot, { headers: primaryHeaders }),
        );
        await caches.default.put(
          new Request(FALLBACK_CACHE_KEY),
          new Response(snapshot, {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": `public, max-age=${FALLBACK_TTL_SECONDS}, s-maxage=${FALLBACK_TTL_SECONDS}`,
            },
          }),
        );
      }
    } catch {}

    return config;
  } catch {
    return mapConfig(null);
  }
}

/**
 * Map the raw dashboard config to the switches the layout uses. `raw` null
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

  const placements = {};
  for (const key of PLACEMENT_KEYS) {
    placements[key] = toBool(source[`ad_placement_${key}`], true);
  }

  return {
    adsEnabled:
      toBool(source.ads_master_enabled, false) &&
      toBool(source.banner_enabled, true),
    testMode: toBool(source.banner_test_mode, false),
    placements,
  };
}
