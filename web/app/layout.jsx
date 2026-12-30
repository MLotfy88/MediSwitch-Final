import "./globals.css";
import BottomNav from "../components/BottomNav";
import JsonLd from "../components/JsonLd";
import AutoAds from "../components/AutoAds";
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

export default function RootLayout({ children }) {
  // Ads are Auto ads only: the AdSense script is injected client-side after
  // checking the same admin switches (/api/ad-config: ads_master_enabled +
  // banner_enabled). The HTML therefore contains no ad markup or per-request
  // ad decision, which lets every public page be pre-rendered once at build
  // time and served as a static archive.
  return (
    <html lang="ar" dir="ltr" className="dark" suppressHydrationWarning>
      <head>
        {/* Fonts are self-hosted variable fonts (see globals.css @font-face);
            preloading the three subsets removes the render-blocking
            fonts.googleapis.com stylesheet round trip. */}
        <link rel="preload" href="/fonts/cairo-arabic.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/cairo-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://pagead2.googlesyndication.com" />
        <link rel="preconnect" href="https://analytics.ahrefs.com" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* Ahrefs Web Analytics */}
        <script async src="https://analytics.ahrefs.com/analytics.js" data-key="uXzg/M1tYtX7eEN8XuCHtw" />
      </head>
      <body>
        <JsonLd data={SITE_JSONLD} />
        <AutoAds />
        <div className="app-shell">
          <div className="app-body">{children}</div>
          <BottomNav />
        </div>
      </body>
    </html>
  );
}
