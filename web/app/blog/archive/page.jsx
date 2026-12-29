import Link from "next/link";
import AppHeader from "../../../components/AppHeader";
import { PageFooter } from "../../../components/chrome";
import AdSlot from "../../../components/AdSlot";
import JsonLd from "../../../components/JsonLd";
import { BookOpenIcon } from "../../../components/Icons";
import { formatArticleDate } from "../../../lib/blog";
import {
  WEBSITE_ID,
  absoluteUrl,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
  truncateText,
} from "../../../lib/seo";
// Metadata snapshot exported from D1 so this HTML sitemap needs no database
// or API call: it stays reachable even while D1 is rate-limited/out of quota.
import blogIndex from "../../../data/blog-index.json";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const PATH = "/blog/archive";
const TITLE = "أرشيف المقالات الطبية — كل مقالات المدونة";
const DESCRIPTION = truncateText(
  `أرشيف كامل لمقالات المدونة الطبية في MediSwitch: ${blogIndex.length} مقالة عربية مبسطة عن البدائل الدوائية وأسعار الأدوية والتوعية الصحية، مرتبة حسب التصنيف.`,
  158,
);
const KEYWORDS = [
  "أرشيف المقالات الطبية",
  "كل مقالات المدونة",
  "المدونة الطبية",
  "مقالات طبية",
  "بدائل الأدوية",
  "أسعار الأدوية في مصر",
];

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: KEYWORDS,
  alternates: { canonical: absoluteUrl(PATH) },
  openGraph: pageOpenGraph({
    title: `${TITLE} | MediSwitch`,
    description: DESCRIPTION,
    path: PATH,
  }),
  twitter: pageTwitter({
    title: `${TITLE} | MediSwitch`,
    description: DESCRIPTION,
  }),
};

function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Group articles by category: biggest categories first, newest first inside
 * each category. Every article gets a plain <a href> link so crawlers can
 * discover all of them from a single crawl hop.
 */
function groupByCategory(items) {
  const map = new Map();
  for (const item of items) {
    const category = String(item.category || "").trim() || "موضوعات عامة";
    if (!map.has(category)) map.set(category, []);
    map.get(category).push(item);
  }
  return Array.from(map.entries())
    .map(([name, entries]) => ({
      name,
      items: entries
        .slice()
        .sort((a, b) => compareText(String(b.published_at || ""), String(a.published_at || ""))),
    }))
    .sort((a, b) => b.items.length - a.items.length || compareText(a.name, b.name))
    .map((group, index) => ({ ...group, id: `cat-${index + 1}` }));
}

const GROUPS = groupByCategory(blogIndex);
const pageUrl = absoluteUrl(PATH);

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "CollectionPage",
      "@id": `${pageUrl}#webpage`,
      url: pageUrl,
      name: TITLE,
      description: DESCRIPTION,
      inLanguage: "ar",
      isPartOf: { "@id": WEBSITE_ID },
      breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
    },
    breadcrumbJsonLd([
      { name: "الرئيسية", path: "/" },
      { name: "المدونة الطبية", path: "/blog" },
      { name: "أرشيف المقالات", path: PATH },
    ]),
  ],
};

export default function BlogArchivePage() {
  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <div className="archive-page" dir="rtl" lang="ar">
        <div className="section-head" style={{ paddingTop: 18, marginBottom: 12 }}>
          <span className="icon-tile tone-green">
            <BookOpenIcon size={20} />
          </span>
          <div className="titles">
            <h1
              style={{
                fontFamily: "Cairo, sans-serif",
                fontSize: 21,
                fontWeight: 800,
                lineHeight: 1.4,
              }}
            >
              أرشيف المقالات الطبية
            </h1>
            <p>
              كل مقالات المدونة ({blogIndex.length} مقالة) مرتبة حسب التصنيف
            </p>
          </div>
        </div>

        <p className="archive-intro">
          فهرس كامل لمقالات المدونة الطبية مرتبة حسب التصنيف، وداخل كل تصنيف حسب
          تاريخ النشر من الأحدث إلى الأقدم. اختر التصنيف للوصول السريع إلى الموضوع
          الذي يهمك.
        </p>

        <nav className="chip-scroll archive-cats" aria-label="تصنيفات المقالات">
          {GROUPS.map((group) => (
            <a key={group.id} href={`#${group.id}`} className="cat-chip">
              {group.name}
              <span className="archive-chip-count">{group.items.length}</span>
            </a>
          ))}
        </nav>

        <div className="blog-list-meta">
          <span>مرتبة حسب التصنيف ثم الأحدث</span>
          <Link href="/blog">العودة إلى المدونة</Link>
        </div>

        {GROUPS.map((group) => (
          <section
            key={group.id}
            id={group.id}
            className="archive-group"
            aria-labelledby={`${group.id}-title`}
          >
            <h2 id={`${group.id}-title`} className="archive-heading">
              <span>{group.name}</span>
              <span className="archive-count">{group.items.length} مقالة</span>
            </h2>
            <ul className="archive-list">
              {group.items.map((article) => (
                <li key={article.slug} className="archive-item">
                  {/* Plain <a> on purpose: hundreds of next/link prefetches on
                      this index would hammer the SSR/D1 backend as users scroll. */}
                  <a href={`/blog/${article.slug}`} className="archive-link">
                    {article.title}
                  </a>
                  <time className="archive-date" dateTime={article.published_at}>
                    {formatArticleDate(article.published_at)}
                  </time>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <div className="disclaimer" style={{ margin: "16px 0 0" }}>
          ⚕️ المحتوى تعليمي معلوماتي ولا يُغني عن استشارة الطبيب أو الصيدلي.
        </div>

        <AdSlot placement="blogListBottom" />
      </div>
      <PageFooter />
    </>
  );
}
