import "./globals.css";
import BottomNav from "../components/BottomNav";
import JsonLd from "../components/JsonLd";
import { AdConfigProvider } from "../components/AdConfigProvider";
import { getAdConfig } from "../lib/adConfig";
import { ADSENSE_CLIENT } from "../lib/adsense";
import { OG_IMAGE, SITE_JSONLD, pageOpenGraph, pageTwitter } from "../lib/seo";
import { SITE_URL } from "../lib/site";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const DEFAULT_TITLE =
  "أسعار الأدوية في مصر 2026 — دليل الأدوية المصرية وبدائل الدواء";
const DEFAULT_DESCRIPTION =
  "اعرف سعر الدواء في مصر اليوم من قاعدة بيانات تضم أكثر من 27,000 دواء: أسعار الأدوية المصرية وبدائل الدواء الأرخص بنفس المادة الفعالة، حاسبة الجرعات، وفاحص التفاعلات الدوائية.";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "أسعار الأدوية في مصر 2026 — دليل الأدوية المصرية وبدائل الدواء | MediSwitch",
    template: "%s | MediSwitch",
  },
  description: DEFAULT_DESCRIPTION,
  keywords: [
    "أسعار الأدوية في مصر",
    "سعر الدواء في مصر",
    "سعر الدواء اليوم",
    "سعر دواء في مصر",
    "اسعار الادوية اليوم في مصر",
    "دليل الأدوية المصرية",
    "قاعدة بيانات الأدوية المصرية",
    "هيئة الدواء المصرية",
    "بدائل الدواء",
    "بديل الدواء",
    "بدائل الأدوية",
    "بديل الدواء الأرخص",
    "معرفة سعر الدواء",
    "أسعار الأدوية المصرية 2026",
    "MediSwitch",
  ],
  applicationName: "MediSwitch",
  authors: [{ name: "MediSwitch", url: SITE_URL }],
  creator: "MediSwitch",
  publisher: "MediSwitch",
  category: "health",
  openGraph: pageOpenGraph({
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    path: "/",
  }),
  twitter: pageTwitter({
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  }),
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: "/icon-512.png",
    apple: "/icon-192.png",
  },
  other: {
    "google-adsense-account": ADSENSE_CLIENT,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f131b",
};

const themeInitScript = `
try {
  var t = localStorage.getItem('mediswitch_theme');
  if (t === 'light') {
    document.documentElement.classList.remove('dark');
  } else {
    document.documentElement.classList.add('dark');
  }
} catch (e) {}
`;

export default async function RootLayout({ children }) {
  // Same switches the Flutter app reads from the admin dashboard: the AdSense
  // script (Auto ads + manual units) only loads when ads and banners are on.
  const adConfig = await getAdConfig();
  const adsOn = Boolean(adConfig && adConfig.adsEnabled);

  return (
    <html lang="ar" dir="ltr" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {adsOn ? <link rel="preconnect" href="https://pagead2.googlesyndication.com" /> : null}
        <link rel="preconnect" href="https://analytics.ahrefs.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {adsOn ? (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
            crossOrigin="anonymous"
          />
        ) : null}
        {/* Ahrefs Web Analytics */}
        <script async src="https://analytics.ahrefs.com/analytics.js" data-key="uXzg/M1tYtX7eEN8XuCHtw" />
      </head>
      <body>
        <JsonLd data={SITE_JSONLD} />
        <AdConfigProvider config={adConfig}>
          <div className="app-shell">
            <div className="app-body">{children}</div>
            <BottomNav />
          </div>
        </AdConfigProvider>
      </body>
    </html>
  );
}
