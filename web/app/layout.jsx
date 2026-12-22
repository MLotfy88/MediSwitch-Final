import "./globals.css";
import BottomNav from "../components/BottomNav";
import { AdSenseLoader } from "../components/AdSlot";

export const runtime = "edge";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://mediswitch-web.pages.dev";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "MediSwitch | أسعار الأدوية في مصر - قاعدة بيانات تتجدد يوميًا",
    template: "%s | MediSwitch",
  },
  description:
    "ابحث عن سعر أي دواء في مصر، البدائل الأرخص، المادة الفعالة، حاسبة الجرعات، والتفاعلات الدوائية. قاعدة بيانات تتجدد يوميًا بأكثر من 29,000 دواء.",
  openGraph: { type: "website", locale: "ar_EG", siteName: "MediSwitch" },
};

const themeInitScript = `
try {
  var t = localStorage.getItem('mediswitch_theme');
  if (t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark');
  }
} catch (e) {}
`;

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <AdSenseLoader />
      </head>
      <body>
        <div className="app-shell">
          <div className="app-body">{children}</div>
          <BottomNav />
        </div>
      </body>
    </html>
  );
}
