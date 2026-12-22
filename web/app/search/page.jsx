import Link from "next/link";
import { api, formatPrice } from "../../lib/site";
import AppHeader from "../../components/AppHeader";
import { SearchBar, PageFooter } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";

export const runtime = "edge";

export const metadata = {
  title: "نتائج البحث",
  robots: { index: false },
};

export default async function SearchPage({ searchParams }) {
  const q = (searchParams.q || "").trim();
  const page = Math.max(1, parseInt(searchParams.page) || 1);
  let data = { results: [], total: 0, limit: 20 };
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
      <AppHeader />
      <SearchBar defaultValue={q} autoFocus={!q} />

      <main style={{ paddingBottom: 10 }}>
        {q ? (
          <div style={{ padding: "6px 16px", fontSize: 12.5, color: "var(--muted-foreground)" }}>
            {data.total || 0} نتيجة{totalPages > 1 ? ` — صفحة ${page} من ${totalPages}` : ""}
          </div>
        ) : null}

        {loadError ? (
          <div className="section">
            <div className="error-box">خطأ في تحميل النتائج ({loadError})</div>
          </div>
        ) : null}

        {!q || !data.results?.length ? null : (
          <section className="section">
            <div className="cards-col">
              {data.results.slice(0, 5).map((drug) => (
                <Link key={drug.id} href={`/drug/${drug.id}`} className="drug-card">
                  <div className="name">{drug.trade_name}</div>
                  <div className="ar-name">{drug.arabic_name}</div>
                  <div className="company">{drug.company || ""}</div>
                  <div className="price-row">
                    <span className="price-now">
                      {formatPrice(drug.price)} <span className="egp">ج.م</span>
                    </span>
                    {drug.old_price && Number(drug.old_price) > 0 ? (
                      <span className="price-old">{formatPrice(drug.old_price)}</span>
                    ) : null}
                  </div>
                </Link>
              ))}
            </div>

            {/* إعلان بين نتائج البحث — نفس موضع التطبيق */}
            {data.results.length > 5 ? (
              <>
                <AdSlot placement="betweenSearchResults" />
                <div className="cards-col">
                  {data.results.slice(5).map((drug) => (
                    <Link key={drug.id} href={`/drug/${drug.id}`} className="drug-card">
                      <div className="name">{drug.trade_name}</div>
                      <div className="ar-name">{drug.arabic_name}</div>
                      <div className="company">{drug.company || ""}</div>
                      <div className="price-row">
                        <span className="price-now">
                          {formatPrice(drug.price)} <span className="egp">ج.م</span>
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </>
            ) : null}
          </section>
        )}

        {q && !data.results?.length && !loadError ? (
          <div className="empty-state">مفيش نتائج لـ「{q}」 — جرّب اسم مختلف أو أقصر.</div>
        ) : null}

        <AdSlot placement="searchBottom" />

        {totalPages > 1 ? (
          <div style={{ display: "flex", gap: 10, justifyContent: "center", padding: "0 16px" }}>
            {page > 1 ? (
              <Link className="drug-card" href={`/search?q=${encodeURIComponent(q)}&page=${page - 1}`}>
                ← السابق
              </Link>
            ) : null}
            {page < totalPages ? (
              <Link className="drug-card" href={`/search?q=${encodeURIComponent(q)}&page=${page + 1}`}>
                التالي →
              </Link>
            ) : null}
          </div>
        ) : null}

        <PageFooter />
      </main>
    </>
  );
}
