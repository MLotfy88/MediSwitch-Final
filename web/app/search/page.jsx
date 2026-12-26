import Link from "next/link";
import { api, formatCount } from "../../lib/site";
import { categoryName } from "../../lib/catalog";
import { fallbackCategories } from "../../lib/data";
import AppHeader from "../../components/AppHeader";
import { SearchBar, PageFooter } from "../../components/chrome";
import DrugCard from "../../components/DrugCard";
import AdSlot from "../../components/AdSlot";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export const metadata = {
  title: "ابحث عن دواء وسعره في مصر",
  description:
    "ابحث في دليل الأدوية المصري بالاسم التجاري أو العربي أو المادة الفعالة، واعرف سعر الدواء اليوم وبدائله الأرخص.",
  robots: { index: false, follow: true },
};

export default async function SearchPage({ searchParams }) {
  const q = (searchParams.q || "").trim();
  const category = (searchParams.category || "").trim();
  const page = Math.max(1, parseInt(searchParams.page) || 1);
  let data = { results: [], total: null, limit: 20, has_more: false };
  let loadError = null;

  if (q || category) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (category) params.set("category", category);
    params.set("page", String(page));
    try {
      data = await api(`/api/web/search?${params.toString()}`, 600);
    } catch (e) {
      loadError = String(e);
    }
  }

  const results = data.results || [];
  const total =
    data.total === null || data.total === undefined || Number.isNaN(Number(data.total))
      ? null
      : Number(data.total);
  const limit = data.limit || 20;
  const totalPages = total !== null ? Math.ceil(total / limit) : null;
  const hasMore =
    Boolean(data.has_more) || (totalPages !== null && page < totalPages);
  const categories = fallbackCategories();

  function pageHref(p) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (category) params.set("category", category);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return s ? `/search?${s}` : "/search";
  }

  return (
    <>
      <AppHeader />
      <SearchBar defaultValue={q} autoFocus={!q && !category} />

      <div className="chip-scroll" aria-label="Categories">
        <Link href="/search" className={`cat-chip ${!category ? "active" : ""}`}>
          All
        </Link>
        {categories.map((cat) => (
          <Link
            key={cat.id}
            href={`/search?category=${encodeURIComponent(cat.id)}`}
            className={`cat-chip ${category === cat.id ? "active" : ""}`}
          >
            {cat.short_name || cat.name}
          </Link>
        ))}
      </div>

      {category && !q ? (
        <div className="page-title-block" style={{ paddingTop: 0, paddingBottom: 8 }}>
          <h1 style={{ fontSize: 19 }}>{categoryName(category)}</h1>
          <p>{total ? `${formatCount(total)} medicines in this category` : "Browse by category"}</p>
        </div>
      ) : null}

      {q || category ? (
        <div className="result-meta">
          {total !== null ? (
            <>
              {formatCount(total)} result{total === 1 ? "" : "s"}
              {totalPages > 1 ? ` — page ${page} of ${totalPages}` : ""}
            </>
          ) : results.length ? (
            `Page ${page}${hasMore ? " — more results available" : ""}`
          ) : null}
        </div>
      ) : null}

      {q || category ? <AdSlot placement="searchTop" /> : null}

      {loadError ? (
        <div className="error-box">
          <strong>Could not load results.</strong> {loadError}
          <div style={{ marginTop: 8 }}>
            <Link href={pageHref(page)}>Try again</Link> · <Link href="/">Back to home</Link>
          </div>
        </div>
      ) : null}

      {!q && !category ? (
        <>
          <div className="empty-state" style={{ paddingTop: 22 }}>
            Search by trade name, Arabic name, or active ingredient — or pick a category above.
          </div>
          {categories.length ? (
            <div className="h-scroll" style={{ paddingBottom: 16 }}>
              {categories.slice(0, 8).map((cat) => (
                <Link
                  key={cat.id}
                  href={`/search?category=${encodeURIComponent(cat.id)}`}
                  className="cat-card"
                  style={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                  }}
                >
                  <span className="cat-name" style={{ marginBottom: 2 }}>
                    {cat.short_name || cat.name}
                  </span>
                  <span className="cat-count">{formatCount(cat.count)} drugs</span>
                </Link>
              ))}
            </div>
          ) : null}
        </>
      ) : null}

      {results.length ? (
        <>
          <section className="cards-col">
            {results.slice(0, 5).map((drug) => (
              <DrugCard key={drug.id} drug={drug} />
            ))}
          </section>

          {results.length > 5 ? (
            <>
              <AdSlot placement="betweenSearchResults" />
              <section className="cards-col">
                {results.slice(5).map((drug) => (
                  <DrugCard key={drug.id} drug={drug} />
                ))}
              </section>
            </>
          ) : null}
        </>
      ) : null}

      {(q || category) && !results.length && !loadError ? (
        <div className="empty-state">
          No results for {q ? `"${q}"` : "this category"}. Try a shorter or different name.
          <br />
          <Link href="/search" className="empty-cta">
            Browse all categories
          </Link>
        </div>
      ) : null}

      {page > 1 || hasMore ? (
        <div className="pagination">
          {page > 1 ? (
            <Link className="page-btn" href={pageHref(page - 1)}>
              ← Previous
            </Link>
          ) : null}
          {hasMore ? (
            <Link className="page-btn" href={pageHref(page + 1)}>
              Next →
            </Link>
          ) : null}
        </div>
      ) : null}

      <AdSlot placement="searchBottom" />
      <PageFooter />
    </>
  );
}
