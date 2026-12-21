import Link from "next/link";
import { api } from "../lib/site";
import { Header, Footer } from "../components/chrome";
import DrugCard from "../components/DrugCard";
import AdSlot, { AdSenseLoader } from "../components/AdSlot";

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
      api("/api/web/recent?limit=12", 1800),
      api("/api/web/popular?limit=12", 21600),
    ]);
    recent = r;
    popular = p;
  } catch (e) {
    loadError = String(e);
  }

  return (
    <>
      <AdSenseLoader />
      <Header />
      <main>
        <section className="hero container">
          <span className="badge-pill">تتجدد يوميًا تلقائيًا</span>
          <h1>سعر أي دواء في مصر… وبدائله الأرخص</h1>
          <p>
            اكتب اسم الدواء بالعربي أو الإنجليزي واعرف السعر الحالي والقديم، والمادة الفعالة،
            والبدائل المتاحة — من قاعدة بيانات بأكثر من 29,000 دواء.
          </p>
          <form action="/search" className="search-form" role="search">
            <input
              type="search"
              name="q"
              placeholder="مثال: panadol أو بانادول إكسترا"
              aria-label="ابحث عن دواء"
            />
            <button type="submit">ابحث الآن</button>
          </form>
        </section>

        <div className="container">
          <AdSlot slot="1234567890" />
        </div>

        {loadError ? (
          <div className="container">
            <div className="error-box">تعذر تحميل البيانات الآن — جرّب تحديث الصفحة. ({loadError})</div>
          </div>
        ) : null}

        {recent?.length ? (
          <section className="section container">
            <h2>🕒 آخر تحديثات الأسعار</h2>
            <div className="grid">
              {recent.map((drug) => (
                <DrugCard key={drug.id} drug={drug} />
              ))}
            </div>
          </section>
        ) : null}

        {popular?.length ? (
          <section className="section container">
            <h2>🔥 الأكثر بحثًا واستخدامًا</h2>
            <div className="grid">
              {popular.map((drug) => (
                <DrugCard key={drug.id} drug={drug} />
              ))}
            </div>
          </section>
        ) : null}

        <section className="section container">
          <h2>📚 من المدونة الطبية</h2>
          <Link href="/blog" className="card">
            <div className="name">ادخل المدونة الطبية</div>
            <div className="ar-name">معلومات ونصائح مركزة عن البدائل الدوائية والأسعار</div>
          </Link>
        </section>
      </main>
      <Footer />
    </>
  );
}
