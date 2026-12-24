import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import { PageFooter } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import { BookOpenIcon, SearchIcon } from "../../components/Icons";
import { api, SITE_URL } from "../../lib/site";
import { formatArticleDate } from "../../lib/blog";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export const metadata = {
  title: "المدونة الطبية — معلومات ونصائح مركزة",
  description:
    "مقالات طبية معلوماتية مركزة: البدائل الدوائية، فهم الأسعار، ونصائح عملية للاستخدام الآمن للأدوية في مصر.",
  alternates: { canonical: `${SITE_URL}/blog` },
};

const PAGE_LIMIT = 12;
const EMPTY_DATA = {
  articles: [],
  total: 0,
  page: 1,
  limit: PAGE_LIMIT,
  has_more: false,
  categories: [],
};

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value;
}

function buildHref({ q = "", category = "", page = 1 } = {}) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/blog?${query}` : "/blog";
}

export default async function BlogPage({ searchParams }) {
  const params = searchParams || {};
  const q = String(firstParam(params.q) || "").trim();
  const category = String(firstParam(params.category) || "").trim();
  const page = Math.max(1, parseInt(firstParam(params.page), 10) || 1);

  let data = EMPTY_DATA;
  let loadError = null;

  try {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (category) query.set("category", category);
    query.set("page", String(page));
    query.set("limit", String(PAGE_LIMIT));
    const result = await api(`/api/web/blog?${query.toString()}`);
    if (result) data = { ...EMPTY_DATA, ...result };
  } catch (error) {
    loadError = String(error);
  }

  const articles = Array.isArray(data.articles) ? data.articles : [];
  const categories = Array.isArray(data.categories) ? data.categories : [];
  const total = Number(data.total) || 0;
  const totalPages = Math.max(1, Math.ceil(total / (Number(data.limit) || PAGE_LIMIT)));
  const hasMore = Boolean(data.has_more) || page < totalPages;
  const hasFilters = Boolean(q || category);

  return (
    <>
      <AppHeader />
      <div className="section-head" style={{ paddingTop: 18, marginBottom: 14 }}>
        <span className="icon-tile tone-green">
          <BookOpenIcon size={20} />
        </span>
        <div className="titles">
          <h1 style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.2 }}>Medical Blog</h1>
          <p>Focused, practical guides (Arabic)</p>
        </div>
      </div>

      <form className="blog-search" action="/blog" method="get" role="search">
        {category ? <input type="hidden" name="category" value={category} /> : null}
        <SearchIcon size={19} />
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search articles..."
          aria-label="Search articles"
          autoComplete="off"
          enterKeyHint="search"
        />
        <button type="submit" className="blog-search-btn">
          Search
        </button>
      </form>

      {categories.length ? (
        <div className="chip-scroll" aria-label="Article categories">
          <Link
            href={buildHref({ q })}
            className={`cat-chip ${!category ? "active" : ""}`}
            aria-current={!category ? "page" : undefined}
          >
            All
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.name}
              href={buildHref({ q, category: cat.name })}
              className={`cat-chip ${category === cat.name ? "active" : ""}`}
              aria-current={category === cat.name ? "page" : undefined}
              title={`${cat.count} article${cat.count === 1 ? "" : "s"}`}
            >
              {cat.name}
            </Link>
          ))}
        </div>
      ) : null}

      {!loadError ? <AdSlot placement="blogListTop" /> : null}

      {!loadError ? (
        <div className="blog-list-meta">
          <span>
            {total === 0
              ? hasFilters
                ? "No matching articles"
                : "No articles yet"
              : `${total} article${total === 1 ? "" : "s"}${
                  q ? ` for "${q}"` : ""
                }${totalPages > 1 ? ` — page ${page} of ${totalPages}` : ""}`}
          </span>
          {hasFilters ? <Link href="/blog">Clear filters</Link> : <span>Latest first</span>}
        </div>
      ) : null}

      {loadError ? (
        <div className="error-box">
          <strong>Could not load articles.</strong> {loadError}
          <div style={{ marginTop: 8 }}>
            <Link href={buildHref({ q, category, page })}>Try again</Link> ·{" "}
            <Link href="/">Back to home</Link>
          </div>
        </div>
      ) : null}

      {!loadError && articles.length ? (
        <section className="cards-col">
          {articles.map((article) => (
            <Link
              key={article.slug}
              href={`/blog/${article.slug}`}
              className="blog-card"
              dir="rtl"
            >
              <div className="blog-meta">
                {article.category ? (
                  <span className="blog-tag">{article.category}</span>
                ) : (
                  <span />
                )}
                <time className="blog-date" dateTime={article.published_at}>
                  {formatArticleDate(article.published_at)}
                </time>
              </div>
              <div className="blog-title" style={{ fontFamily: "Cairo, sans-serif" }}>
                {article.title}
              </div>
              {article.excerpt ? (
                <div className="blog-excerpt" style={{ fontFamily: "Cairo, sans-serif" }}>
                  {article.excerpt}
                </div>
              ) : null}
              <span className="blog-more">اقرأ المقال ←</span>
            </Link>
          ))}
        </section>
      ) : null}

      {!loadError && hasFilters && !articles.length ? (
        <div className="empty-state">
          No articles found{q ? ` for "${q}"` : ""}.
          <br />
          <Link href="/blog" className="empty-cta">
            Browse all articles
          </Link>
        </div>
      ) : null}

      {!loadError && (page > 1 || hasMore) ? (
        <div className="pagination">
          {page > 1 ? (
            <Link className="page-btn" href={buildHref({ q, category, page: page - 1 })}>
              ← Previous
            </Link>
          ) : null}
          {hasMore ? (
            <Link className="page-btn" href={buildHref({ q, category, page: page + 1 })}>
              Next →
            </Link>
          ) : null}
        </div>
      ) : null}

      <AdSlot placement="blogListBottom" />
      <PageFooter />
    </>
  );
}
