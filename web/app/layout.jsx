import "./globals.css";

export const runtime = "edge";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://mediswitch-web.pages.dev";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "MediSwitch | أسعار الأدوية في مصر - قاعدة بيانات تتجدد يوميًا",
    template: "%s | MediSwitch",
  },
  description:
    "ابحث عن سعر أي دواء في مصر، البدائل الأرخص، المادة الفعالة، والشركة المنتجة. قاعدة بيانات تتجدد يوميًا بأكثر من 29,000 دواء.",
  openGraph: {
    type: "website",
    locale: "ar_EG",
    siteName: "MediSwitch",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
