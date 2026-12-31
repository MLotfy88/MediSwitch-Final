import { API_BASE } from "./site";
import { ADSENSE_CLIENT } from "./adsense";
// Last-known public ad snapshot (refreshed by deploy-web.yml before every
// build from GET /api/ads/public?surface=web). Also tolerates the legacy flat
// app_config shape so an older seed never breaks the site.
import adConfigSeed from "../data/ad-config-seed.json";

/**
 * Server-side reader for the multi-provider ad control plane.
 *
 * Source of truth: worker `GET /api/ads/public?surface=web` (D1 tables
 * ad_settings / ad_providers / ad_placements). The payload contains only
 * enabled providers (no secrets) and every web placement with its schedule,
 * targeting, frequency caps and display options. All ad decisions happen in
 * the browser (AutoAds component); the pre-rendered HTML carries nothing but
 * empty `[data-ad-slot]` markers, so turning ads on/off never needs a rebuild.
 *
 * Caching:
 *   - 15 s primary edge cache (dashboard changes go live within ~15-30 s)
 *   - 24 h last-known-good fallback (worker / D1 outage keeps current state)
 *   - build-time seed (cold edge + worker down)
 *   - nothing at all -> ads OFF (never show ads the dashboard may have disabled)
 */
const CACHE_KEY = "https://mediswitch-web.internal/ad-config-v2";
const FALLBACK_CACHE_KEY = "https://mediswitch-web.internal/ad-config-fallback-v2";
const CACHE_TTL_SECONDS = 15;
const FALLBACK_TTL_SECONDS = 86400;
const FETCH_TIMEOUT_MS = 5000;

function toBool(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  return String(value).trim().toLowerCase() === "true";
}

function emptyConfig() {
  return { surface: "web", enabled: false, testMode: false, version: 0, providers: [], placements: [] };
}

async function readCachedJson(cache, key) {
  if (!cache) return null;
  try {
    const hit = await cache.match(new Request(key));
    if (!hit) return null;
    const value = await hit.json();
    return value && typeof value === "object" ? value : null;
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
    const res = await fetch(`${API_BASE}/api/ads/public?surface=web`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const raw = await res.json();
    return normalizePublicConfig(raw);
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

  // Fresh primary snapshot (15 s TTL) — dashboard changes stay live.
  const primary = await readCachedJson(cache, CACHE_KEY);
  if (primary) return primary;

  // Primary expired: ask the worker first so admin changes propagate quickly.
  const live = await fetchLiveConfig();
  if (live) {
    await writeConfigCache(cache, live);
    return live;
  }

  // Worker unreachable / D1 outage: keep the last-known-good snapshot.
  const fallbackSnapshot = await readCachedJson(cache, FALLBACK_CACHE_KEY);
  if (fallbackSnapshot) return fallbackSnapshot;

  // Cold edge + worker down: fall back to the build-time seed, then ads-off.
  return normalizePublicConfig(adConfigSeed) || emptyConfig();
}

function normalizeUnit(unit) {
  if (!unit || typeof unit !== "object") return { android: "", ios: "", web: "" };
  return {
    android: String(unit.android || ""),
    ios: String(unit.ios || ""),
    web: String(unit.web || ""),
  };
}

/**
 * Validate / slim a raw config into the public web config shape. Accepts both
 * the new `/api/ads/public?surface=web` payload and the legacy flat
 * app_config payload (old seed / pre-migration snapshot).
 */
export function normalizePublicConfig(raw) {
  if (!raw || typeof raw !== "object") return null;

  if (raw.surface === "web" && Array.isArray(raw.providers) && Array.isArray(raw.placements)) {
    return {
      surface: "web",
      enabled: toBool(raw.enabled, false),
      testMode: toBool(raw.testMode, false),
      version: Number(raw.version) || 0,
      providers: raw.providers
        .filter((p) => p && typeof p === "object" && p.slug && p.public && typeof p.public === "object")
        .map((p) => ({
          id: p.id,
          slug: String(p.slug),
          name: String(p.name || p.slug),
          priority: Number(p.priority) || 0,
          testMode: Boolean(p.testMode),
          public: p.public,
        })),
      placements: raw.placements
        .filter((p) => p && typeof p === "object" && p.key)
        .map((p) => ({
          id: p.id,
          key: String(p.key),
          name: String(p.name || p.key),
          format: String(p.format || "banner"),
          provider: p.provider ? String(p.provider) : null,
          active: Boolean(p.active),
          inactiveReason: typeof p.inactiveReason === "string" ? p.inactiveReason : "",
          enabled: Boolean(p.enabled),
          testMode: Boolean(p.testMode),
          unit: normalizeUnit(p.unit),
          deviceTargeting: ["all", "mobile", "desktop"].includes(p.deviceTargeting)
            ? p.deviceTargeting
            : "all",
          pageScope: typeof p.pageScope === "string" ? p.pageScope : "",
          schedule: p.schedule && typeof p.schedule === "object" ? p.schedule : {},
          frequency: p.frequency && typeof p.frequency === "object" ? p.frequency : {},
          options: p.options && typeof p.options === "object" ? p.options : {},
          priority: Number(p.priority) || 0,
        })),
    };
  }

  // Legacy flat app_config snapshot: ads_master_enabled + banner_enabled ran
  // the AdSense Auto ads script on the web.
  if (typeof raw.ads_master_enabled !== "undefined" || typeof raw.banner_enabled !== "undefined") {
    const enabled = toBool(raw.ads_master_enabled, false) && toBool(raw.banner_enabled, true);
    return {
      surface: "web",
      enabled,
      testMode: false,
      version: 0,
      providers: enabled
        ? [
            {
              id: 0,
              slug: "adsense",
              name: "Google AdSense",
              priority: 10,
              testMode: false,
              public: { client_id: ADSENSE_CLIENT },
            },
          ]
        : [],
      placements: [
        {
          id: 0,
          key: "web_auto_ads",
          name: "Website Auto ads",
          format: "auto",
          provider: "adsense",
          active: enabled,
          inactiveReason: enabled ? "" : "disabled",
          enabled,
          testMode: false,
          unit: { android: "", ios: "", web: "" },
          deviceTargeting: "all",
          pageScope: "",
          schedule: {},
          frequency: {},
          options: { deferSeconds: 0 },
          priority: 0,
        },
      ],
    };
  }

  return null;
}
