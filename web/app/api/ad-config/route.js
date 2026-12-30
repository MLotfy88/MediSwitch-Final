import { getAdConfig } from "../../../lib/adConfig";

export const runtime = "edge";
export const dynamic = "force-dynamic";

/**
 * Same-origin ad switch endpoint for the Auto ads client loader.
 *
 * Reads the admin dashboard's ads_master_enabled + banner_enabled switches
 * with the existing 15s edge cache and 24h fallback snapshot in lib/adConfig,
 * so the thin endpoint stays cheap and keeps working if D1 is over quota.
 */
export async function GET() {
  let adsEnabled = false;
  try {
    const config = await getAdConfig();
    adsEnabled = Boolean(config && config.adsEnabled);
  } catch {
    adsEnabled = false;
  }
  return new Response(JSON.stringify({ adsEnabled }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=15, s-maxage=15",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
