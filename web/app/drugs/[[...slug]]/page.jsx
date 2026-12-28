import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import AppHeader from "../../../components/AppHeader";
import { PageFooter } from "../../../components/chrome";
import DrugCard from "../../../components/DrugCard";
import JsonLd from "../../../components/JsonLd";
import { GridIcon } from "../../../components/Icons";
import { api, SITE_URL } from "../../../lib/site";
import {
  DIRECTORY_PAGE_SIZE,
  DIRECTORY_LETTER_KEYS,
  directoryHref,
  directoryLetterHeading,
  directoryLetterLabel,
  parseDirectorySlug,
} from "../../../lib/directory";
import {
  WEBSITE_ID,
  absoluteUrl,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
} from "../../../lib/seo";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const INDEX_TITLE = "دليل الأدوية المصرية — تصفح الأدوية بالحروف";
const INDEX_DESCRIPTION =
  "تصفح دليل الأدوية المصري مرتبًا أبجديًا: أكثر من 27,000 دواء بأسعارها في مصر وبدائلها الأرخص بنفس المادة الفعالة — اختر الحرف الأول من اسم الدواء.";

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-US");
}

/** Arabic-friendly count ("دواء واحد" / "دواءان" / "4 أدوية" / "2,318 دواء"). */
function drugCountLabel(value) {
  const count = Number(value) || 0;
  if (count === 1) return "دواء واحد";
  if (count === 2) return "دواءان";
  if (count >= 3 && count <= 10) return `${formatNumber(count)} أدوية`;
  return `${formatNumber(count)} دواء`;
}

function letterPath(key, page) {
  return directoryHref(key, page);
}

export async function generateMetadata({ params }) {
  const parsed = parseDirectorySlug(params?.slug);
  if (!parsed || !parsed.letter) {
    return {
      title: INDEX_TITLE,
      description: INDEX_DESCRIPTION,
      keywords: [
        "دليل الأدوية",
        "دليل الأدوية المصري",
        "أسماء الأدوية",
        "قائمة الأدوية",
        "أسعار الأدوية في مصر",
        "بدائل الدواء",
      ],
      alternates: { canonical: `${SITE_URL}/drugs` },
      openGraph: pageOpenGraph({
        title: `${INDEX_TITLE} | MediSwitch`,
        description: INDEX_DESCRIPTION,
        path: "/drugs",
      }),
      twitter: pageTwitter({
        title: `${INDEX_TITLE} | MediSwitch`,
        description: INDEX_DESCRIPTION,
      }),
    };
  }

  const { letter, page } = parsed;
  const heading = directoryLetterHeading(letter);
  const label = directoryLetterLabel(letter);
  const pageSuffix = page > 1 ? ` — صفحة ${page}` : "";
  const title = `${heading}${pageSuffix} — دليل الأدوية`;
  const description = `${heading} في دليل الأدوية المصري — استعرض الأدوية مع أسعارها في مصر وبدائلها الأرخص بنفس المادة الفعالة${pageSuffix}.`;
  const path = letterPath(letter, page);
  const letterKeywords =
    letter === "other"
      ? ["أدوية بأسماء عربية", "أسماء أدوية عربية"]
      : letter === "0-9"
        ? ["أدوية تبدأ برقم", "أسماء أدوية بأرقام"]
        : [`أدوية تبدأ بحرف ${label}`, `أدوية حرف ${label}`];

  return {
    title,
    description,
    keywords: [
      ...letterKeywords,
      "دليل الأدوية",
      "دليل الأدوية المصري",
      "أسعار الأدوية في مصر",
      "بدائل الدواء",
      "أسماء الأدوية",
    ],
    alternates: { canonical: absoluteUrl(path) },
    openGraph: pageOpenGraph({
      title: `${title} | MediSwitch`,
      description,
      path,
    }),
    twitter: pageTwitter({
      title: `${title} | MediSwitch`,
      description,
    }),
  };
}

function DirectoryPagination({ letter, page, totalPages }) {
  if (totalPages <= 1) return null;
  // A letter has at most ~51 pages, so link every page directly from page 1:
  // every drug is then at most 3 clicks from /drugs and crawlers never have
  // to walk a deep pagination chain to discover the listings.
  const items = Array.from({ length: totalPages }, (_, index) => index + 1);
  return (
    <nav className="pagination" aria-label="صفحات الدليل">
      {page > 1 ? (
        <Link className="page-btn" rel="prev" href={letterPath(letter, page - 1)}>
          → السابق
        </Link>
      ) : null}
      {items.map((item) =>
        item === page ? (
          <span className="page-btn active" key={item} aria-current="page">
            {item}
          </span>
        ) : (
          <Link className="page-btn" key={item} href={letterPath(letter, item)}>
            {item}
          </Link>
        ),
      )}
      {page < totalPages ? (
        <Link className="page-btn" rel="next" href={letterPath(letter, page + 1)}>
          التالي ←
        </Link>
      ) : null}
    </nav>
  );
}

function Breadcrumbs({ letter }) {
  return (
    <nav className="directory-crumbs" aria-label="مسار التصفح">
      <Link href="/">الرئيسية</Link>
      <span aria-hidden="true">/</span>
      {letter ? <Link href="/drugs">دليل الأدوية</Link> : <span>دليل الأدوية</span>}
      {letter ? (
        <>
          <span aria-hidden="true">/</span>
          <span>{directoryLetterLabel(letter)}</span>
        </>
      ) : null}
    </nav>
  );
}

function LetterChips({ active }) {
  return (
    <nav className="chip-scroll" aria-label="تصفح حسب الحرف">
      {DIRECTORY_LETTER_KEYS.map((key) => (
        <Link
          key={key}
          href={directoryHref(key)}
          className={`cat-chip ${active === key ? "active" : ""}`}
          aria-current={active === key ? "page" : undefined}
        >
          {directoryLetterLabel(key)}
        </Link>
      ))}
    </nav>
  );
}

export default async function DirectoryPage({ params }) {
  const parts = Array.isArray(params?.slug) ? params.slug : [];
  if (parts.length > 2) notFound();
  const parsed = parseDirectorySlug(parts);
  if (!parsed) notFound();

  // Normalise non-canonical variants (/drugs/A, /drugs/a/1) to one URL.
  if (parts.length >= 1 && String(parts[0] || "") !== parsed.letter) {
    permanentRedirect(letterPath(parsed.letter, parsed.page));
  }
  if (parts.length === 2 && parsed.page === 1) {
    permanentRedirect(letterPath(parsed.letter, 1));
  }

  const { letter, page } = parsed;
  let data = null;
  let loadError = null;
  try {
    const path = letter
      ? `/api/web/directory?letter=${encodeURIComponent(letter)}&page=${page}&limit=${DIRECTORY_PAGE_SIZE}`
      : "/api/web/directory";
    data = await api(path);
  } catch (error) {
    loadError = String(error);
  }

  if (letter) {
    const total = Number(data?.total) || 0;
    const totalPages = Math.max(1, Number(data?.total_pages) || Math.ceil(total / DIRECTORY_PAGE_SIZE));
    // A shrinking catalog can leave a previously listed tail page empty:
    // send it to the current last page instead of returning a 404.
    if (data && total > 0 && page > totalPages) {
      permanentRedirect(letterPath(letter, totalPages));
    }

    const drugs = Array.isArray(data?.drugs) ? data.drugs : [];
    const heading = directoryLetterHeading(letter);
    const label = directoryLetterLabel(letter);
    const pageSuffix = page > 1 ? ` — صفحة ${page}` : "";
    const path = letterPath(letter, page);
    const needsNoindex = !loadError && drugs.length === 0 && total === 0;
    const jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          "@id": `${absoluteUrl(path)}#webpage`,
          url: absoluteUrl(path),
          name: `${heading}${pageSuffix} — دليل الأدوية`,
          description: `${heading} في دليل الأدوية المصري مع الأسعار والبدائل.`,
          inLanguage: "ar",
          isPartOf: { "@id": WEBSITE_ID },
          breadcrumb: { "@id": `${absoluteUrl(path)}#breadcrumb` },
        },
        breadcrumbJsonLd([
          { name: "الرئيسية", path: "/" },
          { name: "دليل الأدوية", path: "/drugs" },
          { name: heading, path },
        ]),
        ...(drugs.length
          ? [
              {
                "@type": "ItemList",
                name: `${heading}${pageSuffix}`,
                itemListElement: drugs.map((drug, index) => ({
                  "@type": "ListItem",
                  position: (page - 1) * DIRECTORY_PAGE_SIZE + index + 1,
                  url: absoluteUrl(`/drug/${drug.id}`),
                  name: drug.arabic_name || drug.trade_name,
                })),
              },
            ]
          : []),
      ],
    };

    return (
      <>
        {!needsNoindex ? <JsonLd data={jsonLd} /> : null}
        <AppHeader />
        <div className="directory-page" dir="rtl" lang="ar">
          <Breadcrumbs letter={letter} />
          <div className="section-head" style={{ paddingTop: 12, marginBottom: 10 }}>
            <span className="icon-tile tone-blue">
              <GridIcon size={21} />
            </span>
            <div className="titles">
              <h1
                style={{
                  fontFamily: "Cairo, sans-serif",
                  fontSize: 21,
                  fontWeight: 800,
                  lineHeight: 1.45,
                }}
              >
                {heading}
                {page > 1 ? ` — صفحة ${page}` : ""}
              </h1>
              <p>
                {total > 0
                  ? `${drugCountLabel(total)} في القسم — صفحة ${page} من ${totalPages}`
                  : "دليل الأدوية المصري"}
              </p>
            </div>
          </div>

          <div className="directory-intro">
            <p>
              {letter === "other" ? (
                <>استعرض الأدوية ذات الأسماء العربية أو غير اللاتينية</>
              ) : letter === "0-9" ? (
                <>استعرض الأدوية التي يبدأ اسمها برقم</>
              ) : (
                <>
                  استعرض الأدوية التي تبدأ بحرف <strong>{label}</strong>
                </>
              )}{" "}
              مرتبة أبجديًا، مع سعر كل دواء في مصر وبدائله المتاحة بنفس المادة الفعالة. اضغط
              على اسم الدواء لعرض تفاصيله الكاملة من دليل الأدوية المصري.
            </p>
          </div>

          <LetterChips active={letter} />

          {loadError ? (
            <div className="error-box">
              <strong>تعذر تحميل قائمة الأدوية.</strong> {loadError}
              <div style={{ marginTop: 8 }}>
                <Link href={path}>إعادة المحاولة</Link> · <Link href="/drugs">كل الحروف</Link>
              </div>
            </div>
          ) : null}

          {!loadError ? (
            <div className="blog-list-meta">
              <span>
                {total > 0
                  ? `${drugCountLabel(total)} — صفحة ${page} من ${totalPages}`
                  : "لا توجد أدوية في هذه الصفحة"}
              </span>
              <Link href="/drugs">كل الحروف</Link>
            </div>
          ) : null}

          {!loadError && drugs.length ? (
            <section className="cards-col" aria-label={`${heading} — صفحة ${page}`}>
              {drugs.map((drug) => (
                <DrugCard key={drug.id} drug={drug} />
              ))}
            </section>
          ) : null}

          {!loadError && !drugs.length ? (
            <div className="empty-state">
              لا توجد أدوية في هذه الصفحة حاليًا.
              <br />
              <Link href="/drugs" className="empty-cta">
                تصفح دليل الأدوية
              </Link>
            </div>
          ) : null}

          {!loadError ? (
            <DirectoryPagination letter={letter} page={page} totalPages={totalPages} />
          ) : null}

          <PageFooter />
        </div>
      </>
    );
  }

  // Directory index: A-Z grid.
  const letters = Array.isArray(data?.letters) ? data.letters : [];
  const total = Number(data?.total) || 0;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${SITE_URL}/drugs#webpage`,
        url: absoluteUrl("/drugs"),
        name: INDEX_TITLE,
        description: INDEX_DESCRIPTION,
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${SITE_URL}/drugs#breadcrumb` },
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "دليل الأدوية", path: "/drugs" },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <div className="directory-page" dir="rtl" lang="ar">
        <Breadcrumbs />
        <div className="section-head" style={{ paddingTop: 12, marginBottom: 10 }}>
          <span className="icon-tile tone-blue">
            <GridIcon size={21} />
          </span>
          <div className="titles">
            <h1
              style={{
                fontFamily: "Cairo, sans-serif",
                fontSize: 21,
                fontWeight: 800,
                lineHeight: 1.45,
              }}
            >
              دليل الأدوية المصري
            </h1>
            <p>
              {total > 0
                ? `${drugCountLabel(total)} — تصفح حسب الحرف الأول`
                : "تصفح الأدوية حسب الحرف الأول"}
            </p>
          </div>
        </div>

        <div className="directory-intro">
          <p>
            تصفح <strong>دليل الأدوية المصري</strong> كاملًا مرتبًا حسب الحرف الأول من اسم
            الدواء. اختر الحرف لعرض قائمة الأدوية التي تبدأ به مع <strong>سعر الدواء في مصر</strong>{" "}
            و<strong>بدائل الدواء</strong> المتاحة بنفس المادة الفعالة.
          </p>
          <p>
            يضم الدليل أكثر من 27,000 دواء من كتالوجات الأدوية المصرية، ويتم تحديث الأسعار
            باستمرار. يمكنك أيضًا استخدام البحث للوصول السريع إلى أي دواء بالاسم التجاري أو
            العربي أو المادة الفعالة.
          </p>
        </div>

        {loadError ? (
          <div className="error-box">
            <strong>تعذر تحميل دليل الأدوية.</strong> {loadError}
            <div style={{ marginTop: 8 }}>
              <Link href="/drugs">إعادة المحاولة</Link> · <Link href="/">العودة للرئيسية</Link>
            </div>
          </div>
        ) : null}

        {!loadError && letters.length ? (
          <section className="directory-letters" aria-label="اختر الحرف الأول من اسم الدواء">
            {letters.map((item) => (
              <Link
                key={item.key}
                href={directoryHref(item.key)}
                className="directory-letter"
                title={`${formatNumber(item.count)} دواء`}
              >
                <span className="directory-letter-char">{directoryLetterLabel(item.key)}</span>
                <span className="directory-letter-count">{formatNumber(item.count)}</span>
              </Link>
            ))}
          </section>
        ) : null}

        {!loadError && !letters.length ? (
          <div className="empty-state">
            لا توجد أدوية متاحة في الدليل حاليًا.
            <br />
            <Link href="/search" className="empty-cta">
              ابحث عن دواء
            </Link>
          </div>
        ) : null}

        <div className="disclaimer">
          الأسعار المعروضة استرشادية ومصدرها كتالوجات الأدوية العامة، ويُفضل دائمًا التأكد من
          الصيدلي قبل الشراء.
        </div>

        <PageFooter />
      </div>
    </>
  );
}
