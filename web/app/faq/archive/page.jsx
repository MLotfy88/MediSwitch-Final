import Link from "next/link";
import AppHeader from "../../../components/AppHeader";
import { PageFooter } from "../../../components/chrome";
import AdSlot from "../../../components/AdSlot";
import JsonLd from "../../../components/JsonLd";
import { HelpCircleIcon } from "../../../components/Icons";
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
import faqIndex from "../../../data/faq-index.json";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const PATH = "/faq/archive";
const TITLE = "أرشيف الأسئلة الشائعة — كل الأسئلة والإجابات";
const DESCRIPTION = truncateText(
  `أرشيف كامل للأسئلة الشائعة في MediSwitch: ${faqIndex.length} سؤالًا طبيًا مبسطًا في الأمراض والأدوية وصحة الأطفال والنساء والتغذية، مرتبة حسب التصنيف مع رابط مباشر لكل إجابة.`,
  158,
);
const KEYWORDS = [
  "أرشيف الأسئلة الشائعة",
  "كل الأسئلة الشائعة",
  "أسئلة طبية شائعة",
  "إجابات طبية",
  "أسئلة وأجوبة طبية",
  "معلومات طبية مبسطة",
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
 * Group questions by category: biggest categories first. Every question gets
 * a plain <a href> link to its detail page, so a single crawl hop covers the
 * whole FAQ instead of relying on 24 query-paginated listing pages.
 */
function groupByCategory(items) {
  const map = new Map();
  for (const item of items) {
    const category = String(item.category || "").trim() || "أسئلة عامة";
    if (!map.has(category)) map.set(category, []);
    map.get(category).push(item);
  }
  return Array.from(map.entries())
    .map(([name, entries]) => ({ name, items: entries }))
    .sort((a, b) => b.items.length - a.items.length || compareText(a.name, b.name))
    .map((group, index) => ({ ...group, id: `cat-${index + 1}` }));
}

const GROUPS = groupByCategory(faqIndex);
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
      { name: "الأسئلة الشائعة", path: "/faq" },
      { name: "أرشيف الأسئلة", path: PATH },
    ]),
  ],
};

export default function FaqArchivePage() {
  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <div className="archive-page" dir="rtl" lang="ar">
        <div className="section-head" style={{ paddingTop: 18, marginBottom: 12 }}>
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
              أرشيف الأسئلة الشائعة
            </h1>
            <p>كل الأسئلة ({faqIndex.length} سؤالًا) مرتبة حسب التصنيف</p>
          </div>
        </div>

        <p className="archive-intro">
          فهرس كامل لجميع الأسئلة الشائعة المتاحة على MediSwitch، مرتبة حسب
          التصنيف. اختر التصنيف للوصول السريع إلى الأسئلة، ثم اضغط على السؤال
          لعرض إجابته الكاملة.
        </p>

        <nav className="chip-scroll archive-cats" aria-label="تصنيفات الأسئلة">
          {GROUPS.map((group) => (
            <a key={group.id} href={`#${group.id}`} className="cat-chip">
              {group.name}
              <span className="archive-chip-count">{group.items.length}</span>
            </a>
          ))}
        </nav>

        <div className="blog-list-meta">
          <span>مرتبة حسب التصنيف</span>
          <Link href="/faq">العودة إلى الأسئلة الشائعة</Link>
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
              <span className="archive-count">{group.items.length} سؤال</span>
            </h2>
            <ul className="archive-list">
              {group.items.map((faq) => (
                <li key={faq.faq_id} className="archive-item">
                  {/* Plain <a> on purpose: hundreds of next/link prefetches on
                      this index would hammer the SSR/D1 backend as users scroll. */}
                  <a href={`/faq/${faq.faq_id}`} className="archive-link">
                    {faq.question}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <div className="disclaimer" style={{ margin: "16px 0 0" }}>
          ⚕️ المحتوى تعليمي معلوماتي ولا يُغني عن استشارة الطبيب أو الصيدلي.
        </div>

        <AdSlot placement="faqBottom" />
      </div>
      <PageFooter />
    </>
  );
}
