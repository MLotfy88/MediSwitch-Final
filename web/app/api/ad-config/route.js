import { getAdConfig } from "../../../lib/adConfig";

export const runtime = "edge";
export const dynamic = "force-dynamic";

/**
 * Same-origin public ad config endpoint used by the client-side ad runtime
 * (components/AutoAds.jsx).
 *
 * Reads the worker's public web config (`/api/ads/public?surface=web`) through
 * lib/adConfig's 15 s edge cache + 24 h fallback snapshot + build-time seed.
 * The browser receives only public identifiers (publisher IDs, unit IDs,
 * portal snippets) — never admin credentials. `adsEnabled` is kept for
 * backwards compatibility with older clients.
 */
export async function GET() {
  let config = null;
  try {
    config = await getAdConfig();
  } catch {
    config = null;
  }
  const payload = config
    ? { ...config, adsEnabled: Boolean(config.enabled) }
    : { surface: "web", enabled: false, adsEnabled: false, testMode: false, version: 0, providers: [], placements: [] };

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=15, s-maxage=15",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
