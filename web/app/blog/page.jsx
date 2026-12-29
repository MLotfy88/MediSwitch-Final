import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import { PageFooter } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import JsonLd from "../../components/JsonLd";
import { BookOpenIcon, SearchIcon } from "../../components/Icons";
import { api, SITE_URL } from "../../lib/site";
import { formatArticleDate } from "../../lib/blog";
import {
  WEBSITE_ID,
  absoluteUrl,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
} from "../../lib/seo";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const BLOG_TITLE = "المدونة الطبية — معلومات ونصائح مركزة";
const BLOG_DESCRIPTION =
  "مقالات طبية معلوماتية مركزة: البدائل الدوائية، فهم الأسعار، ونصائح عملية للاستخدام الآمن للأدوية في مصر.";
const BLOG_KEYWORDS = [
  "المدونة الطبية",
  "مقالات طبية",
  "بدائل الأدوية",
  "أسعار الأدوية في مصر",
  "توعية دوائية",
  "نصائح طبية",
];

function pagedDescription(page) {
  if (page <= 1) return BLOG_DESCRIPTION;
  return `صفحة ${page} من المدونة الطبية: مقالات طبية معلوماتية عن البدائل الدوائية، فهم الأسعار، ونصائح عملية للاستخدام الآمن للأدوية في مصر.`;
}

export async function generateMetadata({ searchParams }) {
  const params = searchParams || {};
  const q = String(firstParam(params.q) || "").trim();
  const category = String(firstParam(params.category) || "").trim();
  const page = Math.max(1, parseInt(firstParam(params.page), 10) || 1);
  // Filtered/search listings canonicalize to /blog; clean pagination pages
  // (page 2, 3, ...) must self-canonicalize or crawlers treat every article
  // linked only from those pages as orphaned.
  const isPaged = !q && !category && page > 1;
  const path = isPaged ? `/blog?page=${page}` : "/blog";
  const title = isPaged ? `${BLOG_TITLE} — صفحة ${page}` : BLOG_TITLE;
  const description = isPaged ? pagedDescription(page) : BLOG_DESCRIPTION;

  return {
    title,
    description,
    keywords: BLOG_KEYWORDS,
    alternates: { canonical: absoluteUrl(path) },
    openGraph: pageOpenGraph({
      title: `${title} | MediSwitch`,
      description,
      path,
    }),
    twitter: pageTwitter({
      title: `${title} | MediSwitch`,
      description: isPaged
        ? description
        : "مقالات طبية معلوماتية مركزة: البدائل الدوائية، فهم الأسعار، ونصائح عملية للاستخدام الآمن للأدوية.",
    }),
  };
}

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

  try {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (category) query.set("category", category);
    query.set("page", String(page));
    query.set("limit", String(PAGE_LIMIT));
    const result = await api(`/api/web/blog?${query.toString()}`);
    if (result) data = { ...EMPTY_DATA, ...result };
  } catch (error) {
    // Fail the render: the edge wrapper then serves the last good cached
    // copy (STALE) or a 503 + Retry-After — never a soft-error 200 page.
    throw error;
  }

  const articles = Array.isArray(data.articles) ? data.articles : [];
  const categories = Array.isArray(data.categories) ? data.categories : [];
  const total = Number(data.total) || 0;
  const totalPages = Math.max(1, Math.ceil(total / (Number(data.limit) || PAGE_LIMIT)));
  const hasMore = Boolean(data.has_more) || page < totalPages;
  const hasFilters = Boolean(q || category);

  // Link every listing page directly from the first page: with 12 articles
  // per page there are ~75 pages, and a chained "next" walk would bury the
  // older articles dozens of clicks deep (crawlers treat those as orphans).
  const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1);

  const isPaged = !hasFilters && page > 1;
  const pagePath = isPaged ? `/blog?page=${page}` : "/blog";
  const pageUrl = absoluteUrl(pagePath);
  const pageTitle = isPaged ? `${BLOG_TITLE} — صفحة ${page}` : BLOG_TITLE;
  const pageDescription = isPaged ? pagedDescription(page) : BLOG_DESCRIPTION;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: pageTitle,
        description: pageDescription,
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${SITE_URL}/blog#breadcrumb` },
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "المدونة الطبية", path: "/blog" },
      ]),
      ...(articles.length
        ? [
            {
              "@type": "ItemList",
              name: "مقالات المدونة الطبية",
              itemListElement: articles.map((article, index) => ({
                "@type": "ListItem",
                position: index + 1,
                url: absoluteUrl(`/blog/${article.slug}`),
                name: article.title,
              })),
            },
          ]
        : []),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <div className="blog-page" dir="rtl" lang="ar">
      <div className="section-head" style={{ paddingTop: 18, marginBottom: 14 }}>
        <span className="icon-tile tone-green">
          <BookOpenIcon size={20} />
        </span>
        <div className="titles">
          <h1 style={{ fontFamily: "Cairo, sans-serif", fontSize: 21, fontWeight: 800, lineHeight: 1.4 }}>
            المدونة الطبية
          </h1>
          <p>مقالات ونصائح طبية مبسطة</p>
        </div>
      </div>

      <form className="blog-search" action="/blog" method="get" role="search">
        {category ? <input type="hidden" name="category" value={category} /> : null}
        <SearchIcon size={19} />
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="ابحث في المقالات..."
          aria-label="البحث في المقالات"
          autoComplete="off"
          enterKeyHint="search"
        />
        <button type="submit" className="blog-search-btn">
          بحث
        </button>
      </form>

      {categories.length ? (
        <div className="chip-scroll" aria-label="تصنيفات المقالات">
          <Link
            href={buildHref({ q })}
            className={`cat-chip ${!category ? "active" : ""}`}
            aria-current={!category ? "page" : undefined}
          >
            الكل
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.name}
              href={buildHref({ q, category: cat.name })}
              className={`cat-chip ${category === cat.name ? "active" : ""}`}
              aria-current={category === cat.name ? "page" : undefined}
              title={`${cat.count} مقالة`}
            >
              {cat.name}
            </Link>
          ))}
        </div>
      ) : null}

      <AdSlot placement="blogListTop" />

      <div className="blog-list-meta">
          <span>
            {total === 0
              ? hasFilters
                ? "لا توجد مقالات مطابقة"
                : "لا توجد مقالات بعد"
              : `${total} مقالة${q ? ` عن "${q}"` : ""}${
                  totalPages > 1 ? ` — صفحة ${page} من ${totalPages}` : ""
                }`}
          </span>
          <span className="blog-meta-links">
            {hasFilters ? <Link href="/blog">مسح الفلاتر</Link> : <span>الأحدث أولًا</span>}
            <span aria-hidden="true">·</span>
            <Link href="/blog/archive">أرشيف كل المقالات</Link>
          </span>
      </div>

      {articles.length ? (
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

      {hasFilters && !articles.length ? (
        <div className="empty-state">
          لا توجد مقالات مطابقة{q ? ` عن "${q}"` : ""}.
          <br />
          <Link href="/blog" className="empty-cta">
            تصفح كل المقالات
          </Link>
        </div>
      ) : null}

      {(page > 1 || hasMore) ? (
        <nav className="pagination" aria-label="صفحات المقالات">
          {page > 1 ? (
            <Link className="page-btn" rel="prev" href={buildHref({ q, category, page: page - 1 })}>
              → السابق
            </Link>
          ) : null}
          {pageNumbers.map((item) =>
            item === page ? (
              <span className="page-btn active" key={item} aria-current="page">
                {item}
              </span>
            ) : (
              <Link className="page-btn" key={item} href={buildHref({ q, category, page: item })}>
                {item}
              </Link>
            ),
          )}
          {hasMore ? (
            <Link className="page-btn" rel="next" href={buildHref({ q, category, page: page + 1 })}>
              التالي ←
            </Link>
          ) : null}
        </nav>
      ) : null}

      <AdSlot placement="blogListBottom" />
      </div>
      <PageFooter />
    </>
  );
}
