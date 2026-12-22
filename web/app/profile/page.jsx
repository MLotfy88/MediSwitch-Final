import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import ThemeToggle from "../../components/ThemeToggle";
import { PageFooter } from "../../components/chrome";

export const runtime = "edge";

export const metadata = {
  title: "الحساب والإعدادات",
};

export default function ProfilePage() {
  return (
    <>
      <AppHeader />
      <main style={{ paddingBottom: 10 }}>
        <div className="section">
          <h2 className="section-title" style={{ marginBottom: 12 }}>
            👤 الحساب والإعدادات
          </h2>
        </div>

        <section className="section">
          <div className="cards-col">
            <Link href="/calculator" className="drug-card">
              <div className="name">🧮 حاسبة الجرعات</div>
              <div className="ar-name">حاسبة جرعات إكلينيكية — أطفال وكبار</div>
            </Link>
            <Link href="/interactions" className="drug-card">
              <div className="name">⚠️ فاحص التفاعلات الدوائية</div>
              <div className="ar-name">فحص تفاعلات عدة أدوية معًا</div>
            </Link>
            <Link href="/blog" className="drug-card">
              <div className="name">📚 المدونة الطبية</div>
            </Link>
          </div>
        </section>

        <section className="section">
          <div className="drug-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div className="name">الوضع الليلي</div>
              <div className="ar-name">تبديل بين الفاتح والداكن</div>
            </div>
            <ThemeToggle />
          </div>
        </section>

        <section className="section">
          <div className="drug-card">
            <div className="name">عن MediSwitch</div>
            <div className="ar-name" style={{ marginTop: 4 }}>
              قاعدة بيانات أسعار الأدوية المصرية — تجدد يوميًا تلقائيًا من المصادر العامة
              مع تحقق دوري من كل دواء. متاحة كتطبيق وكموقع ويب.
            </div>
          </div>
        </section>

        <PageFooter />
      </main>
    </>
  );
}
