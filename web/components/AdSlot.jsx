import Script from "next/script";

/**
 * Ad slots matching the app's AdConfigProvider placements (dense layout — the
 * data is offered for free, so generous ad coverage is intentional):
 *
 * homeTop | homeMid | homeBottom
 * searchTop | betweenSearchResults | searchBottom
 * drugDetailsTop | betweenAlternatives | drugDetailsBottom
 * blogListTop | blogListBottom
 * articleTop | articleBottom
 * faqTop | faqBottom
 * toolTop | toolBottom
 *
 * AdSense unit IDs come from env (one per placement). Nothing renders until
 * NEXT_PUBLIC_ADSENSE_CLIENT is configured in Cloudflare Pages.
 */

const PLACEMENT_SLOT_ENV = {
  homeTop: "NEXT_PUBLIC_ADSENSE_SLOT_HOME_TOP",
  homeMid: "NEXT_PUBLIC_ADSENSE_SLOT_HOME_MID",
  homeBottom: "NEXT_PUBLIC_ADSENSE_SLOT_HOME",
  searchTop: "NEXT_PUBLIC_ADSENSE_SLOT_SEARCH_TOP",
  searchBottom: "NEXT_PUBLIC_ADSENSE_SLOT_SEARCH",
  betweenSearchResults: "NEXT_PUBLIC_ADSENSE_SLOT_BETWEEN_RESULTS",
  drugDetailsTop: "NEXT_PUBLIC_ADSENSE_SLOT_DETAILS_TOP",
  drugDetailsBottom: "NEXT_PUBLIC_ADSENSE_SLOT_DETAILS",
  betweenAlternatives: "NEXT_PUBLIC_ADSENSE_SLOT_BETWEEN_ALTERNATIVES",
  blogListTop: "NEXT_PUBLIC_ADSENSE_SLOT_BLOG_LIST_TOP",
  blogListBottom: "NEXT_PUBLIC_ADSENSE_SLOT_BLOG_LIST_BOTTOM",
  articleTop: "NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_TOP",
  articleBottom: "NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_BOTTOM",
  faqTop: "NEXT_PUBLIC_ADSENSE_SLOT_FAQ_TOP",
  faqBottom: "NEXT_PUBLIC_ADSENSE_SLOT_FAQ_BOTTOM",
  toolTop: "NEXT_PUBLIC_ADSENSE_SLOT_TOOL_TOP",
  toolBottom: "NEXT_PUBLIC_ADSENSE_SLOT_TOOL_BOTTOM",
};

export function AdSenseLoader() {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
  if (!client) return null;
  return (
    <Script
      async
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`}
      crossOrigin="anonymous"
      strategy="afterInteractive"
    />
  );
}

export default function AdSlot({ placement, format = "auto", label = "Advertisement", showFallback = false }) {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
  const slotEnv = PLACEMENT_SLOT_ENV[placement];
  const slot = slotEnv ? process.env[slotEnv] : null;
  if (!client || !slot) {
    return showFallback ? (
      <div className="ad-slot ads-fallback">مساحة إعلانية — {placement}</div>
    ) : null;
  }
  return (
    <div className="ad-slot">
      <div className="ad-label">{label}</div>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
      <Script id={`ad-${placement}`} strategy="afterInteractive">
        {`(adsbygoogle = window.adsbygoogle || []).push({});`}
      </Script>
    </div>
  );
}
