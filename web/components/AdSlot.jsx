import Script from "next/script";

/**
 * Ad slots matching the app's AdConfigProvider placements:
 * homeBottom | searchBottom | drugDetailsBottom | betweenSearchResults | betweenAlternatives
 *
 * AdSense unit IDs come from env (one per placement). Nothing renders until
 * NEXT_PUBLIC_ADSENSE_CLIENT is configured in Cloudflare Pages.
 */

const PLACEMENT_SLOT_ENV = {
  homeBottom: "NEXT_PUBLIC_ADSENSE_SLOT_HOME",
  searchBottom: "NEXT_PUBLIC_ADSENSE_SLOT_SEARCH",
  drugDetailsBottom: "NEXT_PUBLIC_ADSENSE_SLOT_DETAILS",
  betweenSearchResults: "NEXT_PUBLIC_ADSENSE_SLOT_BETWEEN_RESULTS",
  betweenAlternatives: "NEXT_PUBLIC_ADSENSE_SLOT_BETWEEN_ALTERNATIVES",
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
