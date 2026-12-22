import Link from "next/link";
import { api } from "../lib/site";
import { HomeHeader, SearchBar, RecentTitle, PopularTitle, PageFooter } from "../components/chrome";
import DrugCard from "../components/DrugCard";
import AdSlot from "../components/AdSlot";

export const runtime = "edge";

export const metadata = {
  title: "أسعار الأدوية في مصر — ابحث عن أي دواء وبدائله | MediSwitch",
  description:
    "قاعدة بيانات أسعار الأدوية المصرية تتجدد يوميًا: سعر الدواء الحالي والقديم، البدائل الأرخص، المادة الفعالة، والشركة المنتجة — لأكثر من 29,000 دواء.",
};

export default async function HomePage() {
  let recent = [];
  let popular = [];
  let loadError = null;
  try {
    const [r, p] = await Promise.all([
      api("/api/web/recent?limit=8", 1800),
      api("/api/web/popular?limit=8", 21600),
    ]);
    recent = r;
    popular = p;
  } catch (e) {
    loadError = String(e);
  }

  return (
    <>
      <HomeHeader />
      <SearchBar />

      <div className="hero" style={{ padding: "22px 16px 6px", textAlign: "center" }}>
        <span className="badge-pill">تتجدد يوميًا تلقائيًا</span>
        <h1 style={{ fontSize: 22, fontWeight: 800 }}>سعر أي دواء في مصر… وبدائله الأرخص</h1>
      </div>

      <AdSlot placement="homeBottom" />

      {loadError ? (
        <div className="section">
          <div className="error-box">تعذر تحميل البيانات — جرّب زرار التحديث. ({loadError})</div>
        </div>
      ) : null}

      {recent?.length ? (
        <section className="section">
          <RecentTitle />
          <div className="cards-col">
            {recent.map((drug) => (
              <DrugCard key={drug.id} drug={drug} />
            ))}
          </div>
        </section>
      ) : null}

      {popular?.length ? (
        <section className="section">
          <PopularTitle />
          <div className="cards-col">
            {popular.map((drug) => (
              <DrugCard key={drug.id} drug={drug} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="section">
        <h2 className="section-title">🩺 أدوات سريعة</h2>
        <div className="cards-col">
          <Link href="/calculator" className="drug-card">
            <div className="name">🧮 حاسبة الجرعات</div>
            <div className="ar-name">حاسبة جرعات إكلينيكية — أطفال وكبار</div>
          </Link>
          <Link href="/interactions" className="drug-card">
            <div className="name">⚠️ فاحص التفاعلات الدوائية</div>
            <div className="ar-name">اختبر تفاعلات أدوية متعددة معًا</div>
          </Link>
          <Link href="/blog" className="drug-card">
            <div className="name">📚 المدونة الطبية</div>
            <div className="ar-name">معلومات ونصائح مركزة عن البدائل والأسعار</div>
          </Link>
        </div>
      </section>

      <PageFooter />
    </>
  );
}
