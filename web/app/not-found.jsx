import Link from "next/link";
import AppHeader from "../components/AppHeader";
import { PageFooter } from "../components/chrome";
import { SearchIcon, HomeIcon, HelpCircleIcon } from "../components/Icons";

export const runtime = "edge";

export const metadata = {
  title: "الصفحة غير موجودة",
  description:
    "الرابط الذي فتحته غير صحيح أو أن الصفحة تم نقلها. ابحث عن الدواء الذي تريده لمعرفة سعره وبدائله في دليل الأدوية المصري.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <>
      <AppHeader />
      <main className="not-found-page" dir="rtl" lang="ar">
        <div className="not-found-code" aria-hidden="true">
          404
        </div>
        <h1>الصفحة غير موجودة</h1>
        <p>
          الرابط الذي فتحته غير صحيح أو أن الصفحة تم نقلها. يمكنك البحث عن الدواء
          الذي تريده لمعرفة سعره وبدائله، أو تصفح دليل الأدوية من الصفحة الرئيسية.
        </p>
        <div className="not-found-actions">
          <Link href="/" className="not-found-btn primary">
            <HomeIcon size={16} />
            الصفحة الرئيسية
          </Link>
          <Link href="/search" className="not-found-btn">
            <SearchIcon size={16} />
            ابحث عن دواء
          </Link>
          <Link href="/faq" className="not-found-btn">
            <HelpCircleIcon size={16} />
            الأسئلة الشائعة
          </Link>
        </div>
      </main>
      <PageFooter />
    </>
  );
}
