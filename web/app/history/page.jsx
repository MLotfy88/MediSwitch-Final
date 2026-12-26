import HistoryClient from "./HistoryClient";

export const runtime = "edge";

export const metadata = {
  title: "History",
  description: "سجل الأدوية التي تصفحتها على جهازك في MediSwitch.",
  robots: { index: false, follow: true },
};

export default function HistoryPage() {
  return <HistoryClient />;
}
