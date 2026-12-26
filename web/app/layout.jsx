import "./globals.css";
import BottomNav from "../components/BottomNav";
import { AdConfigProvider } from "../components/AdConfigProvider";
import { getAdConfig } from "../lib/adConfig";
import { ADSENSE_CLIENT } from "../lib/adsense";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://mediswitch-web.pages.dev";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "MediSwitch | أسعار الأدوية في مصر — قاعدة بيانات تتجدد يوميًا",
    template: "%s | MediSwitch",
  },
  description:
    "ابحث عن سعر أي دواء في مصر، البدائل الأرخص، المادة الفعالة، حاسبة الجرعات، والتفاعلات الدوائية. قاعدة بيانات تتجدد يوميًا بأكثر من 32,000 دواء.",
  applicationName: "MediSwitch",
  openGraph: {
    type: "website",
    locale: "ar_EG",
    siteName: "MediSwitch",
    title: "MediSwitch | أسعار الأدوية في مصر",
    description:
      "أسعار الأدوية في مصر، البدائل الأرخص، حاسبة الجرعات، وفاحص التفاعلات الدوائية.",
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
    <html lang="en" dir="ltr" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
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
      </head>
      <body>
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
