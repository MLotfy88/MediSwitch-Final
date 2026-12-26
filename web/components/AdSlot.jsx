"use client";

import { useEffect } from "react";
import { useAdConfig } from "./AdConfigProvider";

/**
 * Real AdSense ad unit — the site never draws its own placeholder/card.
 * Google renders the ad creative (real or test) inside the <ins> element.
 *
 * Slots match the app's AdConfigProvider placements:
 *   homeTop | homeMid | homeBottom
 *   searchTop | betweenSearchResults | searchBottom
 *   drugDetailsTop | betweenAlternatives | drugDetailsBottom
 *   blogListTop | blogListBottom
 *   articleTop | articleBottom
 *   faqTop | faqBottom
 *   toolTop | toolBottom
 *
 * A unit only renders when:
 *   1. The admin dashboard has ads on (`ads_master_enabled` + `banner_enabled`)
 *      — the AdSense script itself is also only loaded under the same switches.
 *   2. The placement's dashboard switch (`ad_placement_*`) is on, for the
 *      placements the app also has.
 *   3. A real AdSense slot ID (NEXT_PUBLIC_ADSENSE_SLOT_*) is configured.
 *
 * Without slot IDs the page relies on AdSense Auto ads / Google's AdSense
 * preview, which need no markup from us. When the dashboard's test mode
 * (`banner_test_mode`) is on, manual units request Google test ads via
 * `data-adtest="on"` — real ad panels labelled as tests by Google.
 */

// Direct process.env.NEXT_PUBLIC_* references so Next can inline them in the
// client bundle.
const PLACEMENT_SLOT = {
  homeTop: process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME_TOP,
  homeMid: process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME_MID,
  homeBottom: process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME,
  searchTop: process.env.NEXT_PUBLIC_ADSENSE_SLOT_SEARCH_TOP,
  searchBottom: process.env.NEXT_PUBLIC_ADSENSE_SLOT_SEARCH,
  betweenSearchResults: process.env.NEXT_PUBLIC_ADSENSE_SLOT_BETWEEN_RESULTS,
  drugDetailsTop: process.env.NEXT_PUBLIC_ADSENSE_SLOT_DETAILS_TOP,
  drugDetailsBottom: process.env.NEXT_PUBLIC_ADSENSE_SLOT_DETAILS,
  betweenAlternatives: process.env.NEXT_PUBLIC_ADSENSE_SLOT_BETWEEN_ALTERNATIVES,
  blogListTop: process.env.NEXT_PUBLIC_ADSENSE_SLOT_BLOG_LIST_TOP,
  blogListBottom: process.env.NEXT_PUBLIC_ADSENSE_SLOT_BLOG_LIST_BOTTOM,
  articleTop: process.env.NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_TOP,
  articleBottom: process.env.NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_BOTTOM,
  faqTop: process.env.NEXT_PUBLIC_ADSENSE_SLOT_FAQ_TOP,
  faqBottom: process.env.NEXT_PUBLIC_ADSENSE_SLOT_FAQ_BOTTOM,
  toolTop: process.env.NEXT_PUBLIC_ADSENSE_SLOT_TOOL_TOP,
  toolBottom: process.env.NEXT_PUBLIC_ADSENSE_SLOT_TOOL_BOTTOM,
};

// Same placement mapping as the Flutter app (both search banners share
// search_bottom; web tools mirror other_bottom).
const PLACEMENT_FLAG = {
  homeTop: "home_top",
  homeMid: "home_mid",
  homeBottom: "home_bottom",
  searchTop: "search_bottom",
  searchBottom: "search_bottom",
  drugDetailsTop: "drug_details_top",
  drugDetailsBottom: "drug_details_bottom",
  betweenSearchResults: "between_search_results",
  betweenAlternatives: "between_alternatives",
  toolTop: "other_bottom",
  toolBottom: "other_bottom",
};

const ADSENSE_CLIENT =
  process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "ca-pub-9205645408617227";

function placementAllowed(config, placement) {
  if (!config || !config.adsEnabled) return false;
  const flag = PLACEMENT_FLAG[placement];
  if (!flag) return true; // web-only placements (blog / FAQ / article)
  return config.placements ? config.placements[flag] !== false : true;
}

export default function AdSlot({
  placement,
  format = "auto",
  label = "Advertisement",
}) {
  const config = useAdConfig();
  const slot = PLACEMENT_SLOT[placement];
  const show = Boolean(
    ADSENSE_CLIENT && slot && placementAllowed(config, placement),
  );

  useEffect(() => {
    if (!show) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {}
  }, [show, placement]);

  if (!show) return null;

  return (
    <div className="ad-slot">
      <div className="ad-label">{label}</div>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive="true"
        data-adtest={config.testMode ? "on" : undefined}
      />
    </div>
  );
}
