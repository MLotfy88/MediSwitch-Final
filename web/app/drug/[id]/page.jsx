import Link from "next/link";
import { notFound } from "next/navigation";
import { api, formatPrice, SITE_URL } from "../../../lib/site";
import {
  ORGANIZATION_ID,
  WEBSITE_ID,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
  truncateText,
} from "../../../lib/seo";
import AppHeader from "../../../components/AppHeader";
import DrugTabs from "../../../components/DrugTabs";
import AdSlot from "../../../components/AdSlot";
import JsonLd from "../../../components/JsonLd";
import { ChevronLeftIcon, SearchIcon } from "../../../components/Icons";
import { hasOldPrice } from "../../../lib/format";

export const runtime = "edge";
export const dynamic = "force-dynamic";

function displayNameOf(drug) {
  const arabic = drug?.arabic_name && drug.arabic_name.trim() ? drug.arabic_name.trim() : "";
  return arabic || drug.trade_name;
}

// Core brand name without strength/pack tokens, e.g. "اوجمنتين 1جم 14 قرص" -> "اوجمنتين".
function coreNameOf(name) {
  const raw = String(name || "").trim();
  if (!raw) return "";
  const strengthAt = raw.search(/\s+[0-9٠-٩]/);
  const core = (strengthAt > 0 ? raw.slice(0, strengthAt) : raw)
    .replace(/\s+(?:حقن|امبولات|أمبولات|اقراص|أقراص|قرص|كبسولة|كبسولات|شراب|فوار|مرهم|كريم|بخاخ|نقط|لبوس|تحاميل)$/u, "")
    .replace(/[\s\-–—/(]+$/g, "")
    .trim();
  return core.length >= 2 ? core : raw;
}

function cleanPrice(value) {
  const raw = String(value ?? "").replace(/,/g, "").trim();
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : null;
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
    const arabic = drug.arabic_name && drug.arabic_name.trim() ? drug.arabic_name.trim() : "";
    const name = arabic || drug.trade_name;
    const title = `سعر ${name} في مصر ${year} — ${price} جنيه`;
    const description = `سعر ${drug.trade_name}${
      arabic && arabic !== drug.trade_name ? ` (${arabic})` : ""
    } في مصر اليوم ${price} جنيه${
      hasOldPrice(drug.old_price) ? ` (السعر القديم ${formatPrice(drug.old_price)} جنيه)` : ""
    }. المادة الفعالة: ${drug.active || "غير محددة"}. الشركة المنتجة: ${
      drug.company || "غير محددة"
    }. اعرف البدائل الأرخص بنفس المادة الفعالة وسعر الدواء القديم على MediSwitch.`;
    const baseName = coreNameOf(name) || name;
    const keywords = [
      `سعر ${name}`,
      `سعر دواء ${name}`,
      `سعر ${drug.trade_name} في مصر`,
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
      `بدائل ${drug.trade_name}`,
      `${name} سعر`,
      drug.trade_name,
      arabic || null,
      drug.active || null,
      `${drug.active || name} بدائل`,
      drug.company || null,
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

  let interactions = [];
  if (drug.active) {
    try {
      interactions = (await api(`/api/interactions?med_id=${encodeURIComponent(id)}&limit=50`)) || [];
    } catch {}
  }

  const year = new Date().getFullYear();
  const url = `${SITE_URL}/drug/${id}`;
  const price = formatPrice(drug.price);
  const arabic = drug.arabic_name && drug.arabic_name.trim() ? drug.arabic_name.trim() : "";
  const displayName = arabic || drug.trade_name;
  const baseName = coreNameOf(displayName);
  const priceNum = cleanPrice(drug.price);
  const oldPriceNum = cleanPrice(drug.old_price);
  const lastmod = /^\d{4}-\d{2}-\d{2}/.test(String(drug.last_price_update || ""))
    ? String(drug.last_price_update).slice(0, 10)
    : null;

  const summaryText = `سعر ${drug.trade_name}${
    arabic && arabic !== drug.trade_name ? ` (${arabic})` : ""
  } في مصر اليوم ${price} جنيه${
    hasOldPrice(drug.old_price) ? ` (السعر القديم ${formatPrice(drug.old_price)} جنيه)` : ""
  }. المادة الفعالة: ${drug.active || "غير محددة"}. الشركة: ${drug.company || "غير محددة"}.`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "MedicalWebPage",
        "@id": `${url}#webpage`,
        url,
        name: `سعر ${displayName} في مصر ${year} — ${price} جنيه`,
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
        name: drug.trade_name,
        ...(arabic && arabic !== drug.trade_name ? { alternateName: arabic } : {}),
        ...(drug.active ? { activeIngredient: drug.active } : {}),
        ...(drug.company
          ? { manufacturer: { "@type": "Organization", name: drug.company } }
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
                ...(oldPriceNum !== null && oldPriceNum !== priceNum
                  ? { description: `السعر القديم ${oldPriceNum} جنيه` }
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
    (a, b) => (parseFloat(a.price) || Number.MAX_SAFE_INTEGER) - (parseFloat(b.price) || Number.MAX_SAFE_INTEGER),
  );

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />

      <div className="details-header">
        <Link href="/" className="back" aria-label="Back">
          <ChevronLeftIcon size={19} />
        </Link>
        <div className="titles">
          <h1 className="name">{drug.trade_name}</h1>
          {drug.arabic_name ? <div className="sub">{drug.arabic_name}</div> : null}
        </div>
        <Link
          href={`/search?q=${encodeURIComponent(drug.active || drug.trade_name)}`}
          className="back"
          aria-label="Search by active ingredient"
          title="Search by active ingredient"
        >
          <SearchIcon size={18} />
        </Link>
      </div>

      <div className="drug-seo-summary" dir="rtl" lang="ar">
        <p>
          <strong>
            سعر {drug.trade_name}
            {arabic && arabic !== drug.trade_name ? ` (${arabic})` : ""} في مصر اليوم:
          </strong>{" "}
          {price} جنيه مصري
          {hasOldPrice(drug.old_price)
            ? ` — السعر القديم ${formatPrice(drug.old_price)} جنيه`
            : ""}
          {drug.active ? ` — المادة الفعالة: ${drug.active}` : ""}
          {drug.company ? ` — الشركة المنتجة: ${drug.company}` : ""}.{" "}
          {baseName ? `إذا كنت تبحث عن سعر دواء ${baseName} أو بديل ${baseName}، ` : ""}
          {alternatives.length
            ? `نعرض ${alternatives.length} من أبرز البدائل المتاحة بنفس المادة الفعالة مرتبة حسب السعر لتقارن وتختار الأنسب.`
            : "تصفح بدائل الدواء المتاحة بنفس المادة الفعالة من خلال المنصة."}
        </p>
      </div>

      <AdSlot placement="drugDetailsTop" />

      <DrugTabs drug={drug} alternatives={alternatives} interactions={interactions} />

      {altSorted.length ? (
        <section className="seo-related" dir="rtl" lang="ar" aria-labelledby="drug-alternatives-title">
          <h2 id="drug-alternatives-title">
            أبرز بدائل {drug.trade_name} وأسعارها في مصر
          </h2>
          <div className="seo-related-list">
            {altSorted.slice(0, 9).map((alt) => (
              <Link key={alt.id} href={`/drug/${alt.id}`} className="seo-related-link">
                <span>
                  <span>{alt.trade_name}</span>
                  {alt.arabic_name ? <span className="ar-name">{alt.arabic_name}</span> : null}
                </span>
                <span className="price">{formatPrice(alt.price)} جنيه</span>
              </Link>
            ))}
          </div>
          {drug.active ? (
            <Link
              href={`/search?q=${encodeURIComponent(drug.active)}`}
              className="seo-related-more"
            >
              تصفح كل الأدوية التي تحتوي على {drug.active} ←
            </Link>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
