import Link from "next/link";
import { api, formatPrice } from "../../lib/site";
import { Header, Footer } from "../../components/chrome";
import AdSlot, { AdSenseLoader } from "../../components/AdSlot";

export const runtime = "edge";

export const metadata = {
  title: "نتائج البحث",
  robots: { index: false },
};

export default async function SearchPage({ searchParams }) {
  const q = (searchParams.q || "").trim();
  const page = Math.max(1, parseInt(searchParams.page) || 1);
  let data = { results: [], total: 0 };
  let loadError = null;
  if (q) {
    try {
      data = await api(`/api/web/search?q=${encodeURIComponent(q)}&page=${page}`, 600);
    } catch (e) {
      loadError = String(e);
    }
  }
  const totalPages = Math.ceil((data.total || 0) / (data.limit || 20));

  return (
    <>
      <AdSenseLoader />
      <Header />
      <main className="container" style={{ padding: "24px 16px" }}>
        <h1 style={{ fontSize: 22, marginBottom: 4 }}>
          {q ? `نتائج البحث عن: ${q}` : "ابحث عن دواء"}
        </h1>
        {q ? (
          <p style={{ color: "var(--muted-foreground)", marginBottom: 14 }}>
            {data.total || 0} نتيجة — صفحة {page}
            {totalPages > 1 ? ` من ${totalPages}` : ""}
          </p>
        ) : null}

        <form action="/search" className="search-form" style={{ marginBottom: 18 }}>
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="ابحث باسم الدواء بالعربي أو الإنجليزي…"
          />
          <button type="submit">بحث</button>
        </form>

        {loadError ? <div className="error-box">خطأ في تحميل النتائج ({loadError})</div> : null}

        {!q ? null : data.results?.length ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>الدواء</th>
                <th>الشركة</th>
                <th>السعر</th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((drug) => (
                <tr key={drug.id}>
                  <td>
                    <Link href={`/drug/${drug.id}`}>{drug.trade_name}</Link>
                    <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>
                      {drug.arabic_name}
                    </div>
                  </td>
                  <td>{drug.company || "—"}</td>
                  <td style={{ fontWeight: 700, color: "var(--success)" }}>
                    {formatPrice(drug.price)} ج.م
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : q ? (
          <div className="error-box">مفيش نتائج لـ「{q}」 — جرّب اسم مختلف أو أقصر.</div>
        ) : null}

        {totalPages > 1 ? (
          <div style={{ display: "flex", gap: 10, marginTop: 16, justifyContent: "center" }}>
            {page > 1 ? (
              <Link className="card" href={`/search?q=${encodeURIComponent(q)}&page=${page - 1}`}>
                السابق
              </Link>
            ) : null}
            {page < totalPages ? (
              <Link className="card" href={`/search?q=${encodeURIComponent(q)}&page=${page + 1}`}>
                التالي
              </Link>
            ) : null}
          </div>
        ) : null}

        <AdSlot slot="4567890123" />
      </main>
      <Footer />
    </>
  );
}
