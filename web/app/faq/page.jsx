import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import { PageFooter } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import JsonLd from "../../components/JsonLd";
import { HelpCircleIcon, SearchIcon } from "../../components/Icons";
import { api } from "../../lib/site";
import { absoluteUrl, pageOpenGraph, pageTwitter } from "../../lib/seo";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const FAQ_TITLE = "الأسئلة الشائعة — إجابات طبية مبسطة";
const FAQ_DESCRIPTION =
  "إجابات موثوقة لأكثر من 470 سؤالًا طبيًا شائعًا: الأمراض المزمنة، الجراحة، الأدوية، صحة الأطفال والنساء، والتغذية — بأسلوب مبسط وموثوق.";

const FAQ_KEYWORDS = [
  "الأسئلة الشائعة",
  "أسئلة طبية شائعة",
  "إجابات طبية",
  "معلومات طبية مبسطة",
  "أسئلة وأجوبة طبية",
  "ثقافة طبية",
];

function pagedDescription(page) {
  if (page <= 1) return FAQ_DESCRIPTION;
  return `صفحة ${page} من الأسئلة الشائعة: إجابات موثوقة لأكثر من 470 سؤالًا طبيًا شائعًا في الأمراض المزمنة والجراحة والأدوية وصحة الأطفال والنساء والتغذية.`;
}

export async function generateMetadata({ searchParams }) {
  const params = searchParams || {};
  const q = String(firstParam(params.q) || "").trim();
  const category = String(firstParam(params.category) || "").trim();
  const page = Math.max(1, parseInt(firstParam(params.page), 10) || 1);
  // Filtered/search listings canonicalize to /faq; clean pagination pages
  // must self-canonicalize so questions linked from them are crawlable.
  const isPaged = !q && !category && page > 1;
  const path = isPaged ? `/faq?page=${page}` : "/faq";
  const title = isPaged ? `${FAQ_TITLE} — صفحة ${page}` : FAQ_TITLE;
  const description = isPaged ? pagedDescription(page) : FAQ_DESCRIPTION;

  return {
    title,
    description,
    keywords: FAQ_KEYWORDS,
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
        : "إجابات موثوقة لأكثر من 470 سؤالًا طبيًا شائعًا في مختلف التخصصات.",
    }),
  };
}

const PAGE_LIMIT = 20;
const EMPTY_DATA = {
  faqs: [],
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
  return query ? `/faq?${query}` : "/faq";
}

export default async function FaqPage({ searchParams }) {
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
    const result = await api(`/api/web/faqs?${query.toString()}`);
    if (result) data = { ...EMPTY_DATA, ...result };
  } catch (error) {
    // Fail the render: the edge wrapper then serves the last good cached
    // copy (STALE) or a 503 + Retry-After — never a soft-error 200 page.
    throw error;
  }

  const faqs = Array.isArray(data.faqs) ? data.faqs : [];
  const categories = Array.isArray(data.categories) ? data.categories : [];
  const total = Number(data.total) || 0;
  const totalPages = Math.max(1, Math.ceil(total / (Number(data.limit) || PAGE_LIMIT)));
  const hasMore = Boolean(data.has_more) || page < totalPages;
  const hasFilters = Boolean(q || category);

  // Link every listing page directly from the first page: with 20 questions
  // per page there are 24 pages, and a chained "next" walk would bury the
  // older questions dozens of clicks deep (crawlers treat those as orphans).
  const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1);

  const jsonLd = faqs.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer_text || faq.answer_html || faq.question,
          },
        })),
      }
    : null;

  return (
    <>
      {jsonLd ? <JsonLd data={jsonLd} /> : null}
      <AppHeader />
      <div className="faq-page" dir="rtl" lang="ar">
        <div className="section-head" style={{ paddingTop: 18, marginBottom: 14 }}>
          <span className="icon-tile tone-blue">
            <HelpCircleIcon size={21} />
          </span>
          <div className="titles">
            <h1
              style={{
                fontFamily: "Cairo, sans-serif",
                fontSize: 21,
                fontWeight: 800,
                lineHeight: 1.35,
              }}
            >
              الأسئلة الشائعة
            </h1>
            <p>إجابات طبية مبسطة وموثوقة</p>
          </div>
        </div>

        <AdSlot placement="faqTop" />

        <form className="blog-search" action="/faq" method="get" role="search">
          {category ? <input type="hidden" name="category" value={category} /> : null}
          <SearchIcon size={19} />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="ابحث في الأسئلة الشائعة..."
            aria-label="البحث في الأسئلة الشائعة"
            autoComplete="off"
            enterKeyHint="search"
          />
          <button type="submit" className="blog-search-btn">
            بحث
          </button>
        </form>

        {categories.length ? (
          <div className="chip-scroll" aria-label="تصنيفات الأسئلة">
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
                title={`${cat.count} سؤال`}
              >
                {cat.name}
              </Link>
            ))}
          </div>
        ) : null}

        <div className="blog-list-meta">
            <span>
              {total === 0
                ? hasFilters
                  ? "لا توجد أسئلة مطابقة"
                  : "لا توجد أسئلة متاحة"
                : `${total} سؤال${q ? ` عن "${q}"` : ""}${
                    totalPages > 1 ? ` — صفحة ${page} من ${totalPages}` : ""
                  }`}
            </span>
            <span className="blog-meta-links">
              {hasFilters ? (
                <Link href="/faq">مسح الفلاتر</Link>
              ) : (
                <span>مرتبة حسب التصنيف</span>
              )}
              <span aria-hidden="true">·</span>
              <Link href="/faq/archive">أرشيف كل الأسئلة</Link>
            </span>
        </div>

        {faqs.length ? (
          <section className="faq-list" aria-label="الأسئلة الشائعة">
            {faqs.map((faq, index) => (
              <details
                key={faq.faq_id}
                className="faq-item"
                open={!hasFilters && page === 1 && index === 0}
              >
                <summary className="faq-question">
                  <span className="faq-q-text">{faq.question}</span>
                  <span className="faq-toggle" aria-hidden="true">
                    +
                  </span>
                </summary>
                <div className="faq-answer-wrap">
                  {faq.category ? (
                    <span className="blog-tag faq-category">{faq.category}</span>
                  ) : null}
                  <div
                    className="faq-answer"
                    dangerouslySetInnerHTML={{ __html: faq.answer_html }}
                  />
                  <Link href={`/faq/${faq.faq_id}`} className="faq-item-link">
                    صفحة السؤال ←
                  </Link>
                </div>
              </details>
            ))}
          </section>
        ) : null}

        {hasFilters && !faqs.length ? (
          <div className="empty-state">
            لا توجد أسئلة مطابقة{q ? ` لـ "${q}"` : ""}.
            <br />
            <Link href="/faq" className="empty-cta">
              تصفح كل الأسئلة
            </Link>
          </div>
        ) : null}

        {(page > 1 || hasMore) ? (
          <nav className="pagination" aria-label="صفحات الأسئلة الشائعة">
            {page > 1 ? (
              <Link className="page-btn" rel="prev" href={buildHref({ q, category, page: page - 1 })}>
                السابق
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
                التالي
              </Link>
            ) : null}
          </nav>
        ) : null}

        <div className="disclaimer" style={{ marginTop: 16 }}>
          ⚕️ المحتوى تعليمي معلوماتي ولا يُغني عن استشارة الطبيب أو الصيدلي.
        </div>

        <AdSlot placement="faqBottom" />
      </div>
      <PageFooter />
    </>
  );
}
