import { API_BASE } from "./site";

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
 * quickly without hitting the worker on every page view. If the config can't
 * be read we treat ads as off — never show ads the dashboard may have turned
 * off.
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
const CACHE_TTL_SECONDS = 15;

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
    }
  } catch {}

  try {
    const res = await fetch(`${API_BASE}/api/config`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const raw = await res.json();

    const placements = {};
    for (const key of PLACEMENT_KEYS) {
      placements[key] = toBool(raw[`ad_placement_${key}`], true);
    }

    const config = {
      adsEnabled:
        toBool(raw.ads_master_enabled, false) &&
        toBool(raw.banner_enabled, true),
      testMode: toBool(raw.banner_test_mode, false),
      placements,
    };

    try {
      if (typeof caches !== "undefined" && caches.default) {
        await caches.default.put(
          new Request(CACHE_KEY),
          new Response(JSON.stringify(config), {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}`,
            },
          }),
        );
      }
    } catch {}

    return config;
  } catch {
    return null;
  }
}
