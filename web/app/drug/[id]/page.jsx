import Link from "next/link";
import { notFound } from "next/navigation";
import { api, SITE_URL } from "../../../lib/site";
import { formatPrice, formatUpdateDate, priceChange } from "../../../lib/format";
import {
  ORGANIZATION_ID,
  WEBSITE_ID,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
  truncateOnWord,
  truncateText,
} from "../../../lib/seo";
import {
  alternativesCountText,
  cleanField,
  cleanPrice,
  displayNames,
  formatCompany,
  getDosageForm,
  splitActive,
  splitCategory,
  validOldPrice,
} from "../../../lib/drugDisplay";
import AppHeader from "../../../components/AppHeader";
import DrugTabs from "../../../components/DrugTabs";
import DrugHeroActions from "../../../components/DrugHeroActions";
import AdSlot from "../../../components/AdSlot";
import JsonLd from "../../../components/JsonLd";
import {
  BookOpenIcon,
  BuildingIcon,
  ChevronLeftIcon,
  ClockIcon,
  FlaskIcon,
  HomeIcon,
  PillIcon,
  RepeatIcon,
  SearchIcon,
  TagIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from "../../../components/Icons";

export const runtime = "edge";
export const dynamic = "force-dynamic";

// Core brand name without strength/pack tokens, e.g. "اوجمنتين 1جم 14 قرص" -> "اوجمنتين".
function coreNameOf(name) {
  const raw = String(name || "").trim();
  if (!raw) return "";
  const strengthAt = raw.search(/\s+[0-9٠-٩]/);
  const core = (strengthAt > 0 ? raw.slice(0, strengthAt) : raw)
    .replace(
      /\s+(?:حقن|امبولات|أمبولات|اقراص|أقراص|قرص|كبسولة|كبسولات|شراب|فوار|مرهم|كريم|بخاخ|نقط|لبوس|تحاميل)$/u,
      "",
    )
    .replace(/[\s\-–—/(]+$/g, "")
    .trim();
  return core.length >= 2 ? core : raw;
}

export async function generateMetadata({ params }) {
  const { id } = params;
  try {
    const payload = await api(`/api/web/drug/${id}`);
    if (!payload) {
      return { title: "الدواء غير موجود", robots: { index: false, follow: true } };
    }
    const { drug } = payload;
    const year = new Date().getFullYear();
    const price = formatPrice(drug.price);
    const arabic = cleanField(drug.arabic_name);
    const tradeName = cleanField(drug.trade_name) || arabic || "الدواء";
    const name = arabic || tradeName;
    const activeName = cleanField(drug.active);
    // Keep the raw catalog company string in metadata (same as before the redesign).
    const companyName = cleanField(drug.company);
    const oldPriceNum = validOldPrice(drug.old_price, drug.price);
    // Long Latin packaging names blow past the ~70-char / ~600px SERP title
    // limit — shorten only the name, on a word boundary, so the full rendered
    // title (including the root layout's " | MediSwitch" suffix) stays ≤ 70.
    const titleSuffix = ` في مصر ${year} — ${price} جنيه`;
    const TITLE_MAX = 70 - " | MediSwitch".length;
    const nameBudget = Math.max(16, TITLE_MAX - "سعر ".length - titleSuffix.length);
    const titleName = truncateOnWord(name, nameBudget);
    const title = `سعر ${titleName}${titleSuffix}`;
    const description = `سعر ${tradeName}${
      arabic && arabic !== tradeName ? ` (${arabic})` : ""
    } في مصر اليوم ${price} جنيه${
      oldPriceNum !== null ? ` (السعر القديم ${formatPrice(oldPriceNum)} جنيه)` : ""
    }. المادة الفعالة: ${activeName || "غير محددة"}. الشركة المنتجة: ${
      companyName || "غير محددة"
    }. اعرف البدائل الأرخص بنفس المادة الفعالة وسعر الدواء القديم على MediSwitch.`;
    const baseName = coreNameOf(name) || name;
    const keywords = [
      `سعر ${name}`,
      `سعر دواء ${name}`,
      `سعر ${tradeName} في مصر`,
      `سعر ${name} في مصر`,
      `سعر ${name} ${year}`,
      baseName !== name ? `سعر دواء ${baseName}` : null,
      `سعر دواء ${baseName} في مصر`,
      `سعر دواء ${baseName} اليوم`,
      baseName !== name ? `سعر ${baseName}` : null,
      baseName !== name ? `سعر ${baseName} في مصر` : null,
      baseName !== name ? `سعر ${baseName} اليوم` : null,
      `بدائل ${name}`,
      `بديل ${name}`,
      baseName !== name ? `بديل ${baseName}` : null,
      baseName !== name ? `بدائل ${baseName}` : null,
      `بديل دواء ${baseName}`,
      `بدائل ${tradeName}`,
      `${name} سعر`,
      tradeName,
      arabic || null,
      activeName || null,
      `${activeName || name} بدائل`,
      companyName || null,
    ].filter(Boolean);

    return {
      title,
      description,
      keywords: Array.from(new Set(keywords)),
      alternates: { canonical: `${SITE_URL}/drug/${id}` },
      openGraph: pageOpenGraph({
        title,
        description,
        path: `/drug/${id}`,
        type: "website",
      }),
      twitter: pageTwitter({ title, description }),
    };
  } catch {
    return { title: "تفاصيل الدواء" };
  }
}

export default async function DrugPage({ params }) {
  const { id } = params;
  let payload = null;
  let loadError = null;
  try {
    payload = await api(`/api/web/drug/${id}`);
  } catch (e) {
    loadError = String(e);
  }
  // api() returns null ONLY on a genuine 404; thrown errors (outage, rate
  // limit) render a retryable error page instead of a wrong 404.
  if (!payload && !loadError) notFound();

  if (loadError) {
    return (
      <>
        <AppHeader />
        <main style={{ padding: "24px 0" }}>
          <div className="error-box">
            <strong>Could not load this medicine right now.</strong>
            <div style={{ fontSize: 12, marginTop: 6 }}>
              Temporary cause: free database limits or source maintenance. Try refreshing the
              page in a moment. ({loadError})
            </div>
            <div style={{ marginTop: 10 }}>
              <Link href="/">← Back to home</Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  const { drug, alternatives: rawAlternatives } = payload;
  const alternatives = Array.isArray(rawAlternatives) ? rawAlternatives : [];

  const activeName = cleanField(drug.active);
  let interactions = [];
  if (activeName) {
    try {
      // v=2 busts edge/browser caches that still hold the old empty responses.
      const ix = await api(`/api/interactions?med_id=${encodeURIComponent(id)}&limit=50&v=2`);
      interactions = Array.isArray(ix) ? ix : [];
    } catch {}
  }

  const year = new Date().getFullYear();
  const url = `${SITE_URL}/drug/${id}`;
  const names = displayNames(drug);
  const arabic = names.arabic;
  const trade = names.trade || names.display;
  const displayName = names.display;
  const baseName = coreNameOf(displayName);
  const form = getDosageForm(drug);
  const actives = splitActive(drug.active);
  const categoryParts = splitCategory(drug.category);
  const company = formatCompany(drug.company);
  const concentration = cleanField(drug.concentration);
  const barcode = cleanField(drug.barcode);
  const description = cleanField(drug.description);
  const updated = formatUpdateDate(drug.last_price_update);
  const priceNum = cleanPrice(drug.price);
  const priceText = priceNum !== null ? formatPrice(priceNum) : "—";
  const oldPrice = priceNum !== null ? validOldPrice(drug.old_price, drug.price) : null;
  const delta = oldPrice !== null ? priceChange(priceNum, oldPrice) : null;
  const altCount = alternatives.length;
  const searchHref = `/search?q=${encodeURIComponent(activeName || trade || displayName || "")}`;

  const lastmod = /^\d{4}-\d{2}-\d{2}/.test(String(drug.last_price_update || ""))
    ? String(drug.last_price_update).slice(0, 10)
    : null;

  const tradeRaw = drug.trade_name;
  const activeRaw = drug.active;
  const companyRaw = drug.company;
  const priceRaw = formatPrice(drug.price);
  const summaryText = `سعر ${tradeRaw}${
    arabic && arabic !== tradeRaw ? ` (${arabic})` : ""
  } في مصر اليوم ${priceRaw} جنيه${
    oldPrice !== null ? ` (السعر القديم ${formatPrice(oldPrice)} جنيه)` : ""
  }. المادة الفعالة: ${activeRaw || "غير محددة"}. الشركة: ${companyRaw || "غير محددة"}.`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "MedicalWebPage",
        "@id": `${url}#webpage`,
        url,
        name: `سعر ${displayName} في مصر ${year} — ${priceText} جنيه`,
        description: truncateText(summaryText, 300),
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        about: { "@id": `${url}#drug` },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        publisher: { "@id": ORGANIZATION_ID },
        ...(lastmod ? { dateModified: lastmod } : {}),
      },
      {
        "@type": "Drug",
        "@id": `${url}#drug`,
        name: tradeRaw,
        ...(arabic && arabic !== tradeRaw ? { alternateName: arabic } : {}),
        ...(activeRaw ? { activeIngredient: activeRaw } : {}),
        ...(companyRaw
          ? { manufacturer: { "@type": "Organization", name: companyRaw } }
          : {}),
        ...(drug.category ? { category: drug.category } : {}),
        ...(drug.dosage_form ? { dosageForm: drug.dosage_form } : {}),
        ...(drug.description ? { description: truncateText(drug.description, 400) } : {}),
        url,
        ...(priceNum !== null
          ? {
              offers: {
                "@type": "Offer",
                price: priceNum,
                priceCurrency: "EGP",
                availability: "https://schema.org/InStock",
                url,
                ...(oldPrice !== null
                  ? { description: `السعر القديم ${oldPrice} جنيه` }
                  : {}),
              },
            }
          : {}),
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: `سعر ${displayName} في مصر`, path: `/drug/${id}` },
      ]),
    ],
  };

  const altSorted = [...alternatives].sort(
    (a, b) =>
      (cleanPrice(a.price) ?? Number.MAX_SAFE_INTEGER) -
      (cleanPrice(b.price) ?? Number.MAX_SAFE_INTEGER),
  );

  const heroDrug = {
    id: drug.id,
    trade_name: drug.trade_name,
    arabic_name: drug.arabic_name,
    active: activeName,
    price: drug.price,
    old_price: drug.old_price,
    dosage_form: drug.dosage_form,
    dosage_form_ar: drug.dosage_form_ar,
    last_price_update: drug.last_price_update,
    has_drug_interaction: drug.has_drug_interaction,
    has_food_interaction: drug.has_food_interaction,
    has_disease_interaction: drug.has_disease_interaction,
    company: company || drug.company || "",
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />

      <div className="drug-page" dir="rtl" lang="ar">
        <div className="drug-shell">
          <nav className="drug-crumb" aria-label="مسار التصفح">
            <Link href="/">
              <HomeIcon size={14} />
              <span>الرئيسية</span>
            </Link>
            <span className="sep" aria-hidden="true">
              /
            </span>
            <Link href="/search">دليل الأدوية</Link>
            <span className="sep" aria-hidden="true">
              /
            </span>
            <span className="current" aria-current="page">
              {displayName}
            </span>
          </nav>

          <section className="drug-hero" aria-labelledby="drug-title">
            <div className="drug-hero-main">
              <div className="drug-hero-top">
                <div className="drug-hero-tags">
                  {categoryParts.length ? (
                    <span className="drug-tag primary" title={categoryParts.join(" / ")}>
                      <TagIcon size={13} />
                      <span>{categoryParts[0]}</span>
                    </span>
                  ) : null}
                  {form.primary ? (
                    <span className="drug-tag teal" title={form.text}>
                      <PillIcon size={13} />
                      <span>{form.primary}</span>
                    </span>
                  ) : null}
                </div>
                <div className="drug-hero-tools">
                  <Link
                    href={searchHref}
                    className="drug-icon-btn"
                    aria-label="ابحث عن أدوية بنفس المادة الفعالة"
                    title="ابحث عن أدوية بنفس المادة الفعالة"
                  >
                    <SearchIcon size={18} />
                  </Link>
                  <DrugHeroActions drug={heroDrug} />
                </div>
              </div>

              <h1 className="drug-hero-title" id="drug-title">
                <span className="drug-hero-name" dir="auto">
                  {displayName}
                </span>
                {names.showLatin ? (
                  <span className="drug-hero-latin" dir="ltr" lang="en">
                    {names.trade}
                  </span>
                ) : null}
              </h1>

              <div className="drug-hero-active">
                <span className="drug-hero-active-label">
                  <FlaskIcon size={14} />
                  المادة الفعالة
                </span>
                {actives.length ? (
                  <span className="drug-hero-active-chips">
                    {actives.map((item, index) => (
                      <span key={`${item}-${index}`} className="drug-active-chip" dir="auto">
                        {item}
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="drug-muted">غير مسجلة</span>
                )}
              </div>

              {company || categoryParts.length > 1 ? (
                <div className="drug-hero-meta">
                  {company ? (
                    <span className="drug-meta-item">
                      <BuildingIcon size={14} />
                      <span>الشركة:</span>
                      <bdi dir="auto">{company}</bdi>
                    </span>
                  ) : null}
                  {categoryParts.length > 1 ? (
                    <span className="drug-meta-item">
                      <TagIcon size={14} />
                      <span>التصنيف:</span>
                      <bdi dir="auto">{categoryParts.join(" / ")}</bdi>
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            <aside className="drug-price-panel" aria-label="سعر الدواء">
              <div className="drug-price-label">السعر الحالي</div>
              <div className="drug-price-value">
                <span className="num" dir="ltr">
                  {priceText}
                </span>
                <span className="cur">جنيه مصري</span>
              </div>
              <div className="drug-price-sub">
                {oldPrice !== null ? (
                  <span className="drug-price-old">
                    السعر القديم <bdi dir="ltr">{formatPrice(oldPrice)}</bdi> جنيه
                  </span>
                ) : (
                  <span className="drug-price-note">
                    {priceNum !== null ? "السعر المعلن حاليًا" : "السعر غير متوفر حاليًا"}
                  </span>
                )}
                {delta ? (
                  <span
                    className={`drug-delta ${delta.direction}`}
                    title={
                      delta.direction === "up"
                        ? "ارتفاع عن السعر القديم"
                        : "انخفاض عن السعر القديم"
                    }
                  >
                    {delta.direction === "up" ? (
                      <TrendingUpIcon size={12} />
                    ) : (
                      <TrendingDownIcon size={12} />
                    )}
                    {delta.pct}%
                  </span>
                ) : null}
              </div>
              <div className="drug-price-divider" />
              <div className="drug-price-foot">
                <span className="drug-price-date">
                  <ClockIcon size={13} />
                  {updated ? (
                    <>
                      آخر تحديث <bdi dir="ltr">{updated}</bdi>
                    </>
                  ) : (
                    "تاريخ التحديث غير مسجل"
                  )}
                </span>
                {altCount > 0 ? (
                  <span className="drug-price-alt">
                    <RepeatIcon size={12} />
                    {alternativesCountText(altCount)}
                  </span>
                ) : null}
              </div>
            </aside>
          </section>

          <AdSlot placement="drugDetailsTop" />

          <div className="drug-workspace">
            <DrugTabs drug={drug} alternatives={alternatives} interactions={interactions} />
          </div>

          <section className="drug-overview" aria-labelledby="drug-overview-title">
            <div className="drug-overview-head">
              <span className="drug-panel-icon tone-teal">
                <BookOpenIcon size={18} />
              </span>
              <div>
                <span className="drug-overview-eyebrow">دليل الأدوية</span>
                <h2 id="drug-overview-title">
                  نظرة عامة وسعر <bdi dir="auto">{trade}</bdi> في مصر
                </h2>
              </div>
            </div>
            <p className="drug-overview-text">
              <strong>
                سعر <bdi dir="auto">{trade}</bdi>
                {arabic && arabic !== trade ? (
                  <>
                    {" ("}
                    <bdi dir="auto">{arabic}</bdi>
                    {")"}
                  </>
                ) : null}{" "}
                في مصر اليوم:
              </strong>{" "}
              {priceText} جنيه مصري
              {oldPrice !== null ? ` — السعر القديم ${formatPrice(oldPrice)} جنيه` : ""}
              {activeName ? (
                <>
                  {" — المادة الفعالة: "}
                  <bdi dir="auto">{activeName}</bdi>
                </>
              ) : null}
              {company ? (
                <>
                  {" — الشركة المنتجة: "}
                  <bdi dir="auto">{company}</bdi>
                </>
              ) : null}
              .{" "}
              {baseName ? (
                <>
                  إذا كنت تبحث عن سعر دواء <bdi dir="auto">{baseName}</bdi> أو بديل{" "}
                  <bdi dir="auto">{baseName}</bdi>،{" "}
                </>
              ) : null}
              {altCount
                ? `نعرض ${altCount} من أبرز البدائل المتاحة بنفس المادة الفعالة مرتبة حسب السعر لتقارن وتختار الأنسب.`
                : "تصفح بدائل الدواء المتاحة بنفس المادة الفعالة من خلال المنصة."}
            </p>
          </section>

          {altSorted.length ? (
            <section className="drug-related" aria-labelledby="drug-alternatives-title">
              <div className="drug-related-head">
                <span className="drug-panel-icon tone-violet">
                  <RepeatIcon size={18} />
                </span>
                <div>
                  <h2 id="drug-alternatives-title">
                    أبرز بدائل <bdi dir="auto">{trade}</bdi> وأسعارها في مصر
                  </h2>
                  <p>أدوية أخرى بنفس المادة الفعالة، مرتبة من الأرخص إلى الأعلى.</p>
                </div>
              </div>
              <div className="drug-related-grid">
                {altSorted.slice(0, 9).map((alt, index) => {
                  const altName = cleanField(alt.trade_name) || "دواء";
                  const altArabic = cleanField(alt.arabic_name);
                  const altPrice = cleanPrice(alt.price);
                  const saving =
                    priceNum !== null && altPrice !== null && altPrice < priceNum
                      ? priceNum - altPrice
                      : null;
                  return (
                    <Link key={alt.id} href={`/drug/${alt.id}`} className="drug-related-card">
                      <span className="drug-related-top">
                        <span className="drug-related-rank">{String(index + 1).padStart(2, "0")}</span>
                        {saving !== null ? (
                          <span className="drug-related-save">
                            توفير {formatPrice(saving)} جنيه
                          </span>
                        ) : index === 0 ? (
                          <span className="drug-related-save">الأرخص</span>
                        ) : null}
                      </span>
                      <span className="drug-related-name" dir="auto">
                        {altName}
                      </span>
                      {altArabic && altArabic !== altName ? (
                        <span className="drug-related-ar">{altArabic}</span>
                      ) : null}
                      <span className="drug-related-bottom">
                        <span className="drug-related-price">
                          {altPrice !== null ? formatPrice(altPrice) : "—"} <small>جنيه</small>
                        </span>
                        <span className="drug-related-go" aria-hidden="true">
                          <ChevronLeftIcon size={16} />
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
              {activeName ? (
                <div className="drug-related-more-wrap">
                  <Link
                    href={`/search?q=${encodeURIComponent(activeName)}`}
                    className="drug-related-more"
                  >
                    <span>
                      تصفح كل الأدوية التي تحتوي على <bdi dir="auto">{activeName}</bdi>
                    </span>
                    <ChevronLeftIcon size={16} />
                  </Link>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
