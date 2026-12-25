import Script from "next/script";
import { SparklesIcon } from "./Icons";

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
 * AdSense unit IDs come from env (one per placement). Until they are set (or
 * while NEXT_PUBLIC_ADSENSE_TEST_MODE !== "0"), a clearly visible test banner
 * is rendered so every placement can be reviewed on the live site.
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

const PLACEMENT_LABEL_AR = {
  homeTop: "أعلى الصفحة الرئيسية",
  homeMid: "منتصف الصفحة الرئيسية",
  homeBottom: "أسفل الصفحة الرئيسية",
  searchTop: "أعلى نتائج البحث",
  searchBottom: "أسفل نتائج البحث",
  betweenSearchResults: "بين نتائج البحث",
  drugDetailsTop: "أعلى صفحة الدواء",
  drugDetailsBottom: "أسفل صفحة الدواء",
  betweenAlternatives: "بين البدائل",
  blogListTop: "أعلى قائمة المقالات",
  blogListBottom: "أسفل قائمة المقالات",
  articleTop: "أعلى المقال",
  articleBottom: "أسفل المقال",
  faqTop: "أعلى الأسئلة الشائعة",
  faqBottom: "أسفل الأسئلة الشائعة",
  toolTop: "أعلى الأداة",
  toolBottom: "أسفل الأداة",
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
  // Test mode: while AdSense is not configured (or explicitly enabled via
  // NEXT_PUBLIC_ADSENSE_TEST_MODE=1), render a visible test banner so every
  // placement can be reviewed on the live site. Set the env to "0" to hide
  // the test banners completely.
  const testMode = process.env.NEXT_PUBLIC_ADSENSE_TEST_MODE !== "0";
  const placementLabel = PLACEMENT_LABEL_AR[placement] || placement;

  if (!client || !slot) {
    if (!showFallback && !testMode) return null;
    return (
      <div
        className="ad-slot ads-fallback"
        data-placement={placement}
        data-ad-test="true"
        role="complementary"
        aria-label={`مساحة إعلانية تجريبية: ${placementLabel}`}
      >
        <div className="ad-test-banner">
          <div className="ad-test-top">
            <span className="ad-test-badge">
              <SparklesIcon size={12} />
              إعلان تجريبي · TEST AD
            </span>
            <span className="ad-test-placement" dir="ltr">
              {placement}
            </span>
          </div>
          <div className="ad-test-main">
            <span className="ad-test-icon" aria-hidden="true">
              <SparklesIcon size={22} />
            </span>
            <span className="ad-test-copy">
              <strong>{placementLabel}</strong>
              <span>
                مساحة مخصصة لإعلانات Google AdSense — ستظهر هنا إعلانات حقيقية بعد ربط الحساب
              </span>
            </span>
          </div>
        </div>
      </div>
    );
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
