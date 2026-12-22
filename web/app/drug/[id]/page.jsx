import Link from "next/link";
import { notFound } from "next/navigation";
import { api, formatPrice, SITE_URL } from "../../../lib/site";
import AppHeader from "../../../components/AppHeader";
import DrugTabs from "../../../components/DrugTabs";
import { ChevronLeftIcon } from "../../../components/Icons";

export const runtime = "edge";

export async function generateMetadata({ params }) {
  const { id } = params;
  try {
    const payload = await api(`/api/web/drug/${id}`);
    if (!payload) return { title: "الدواء غير موجود" };
    const { drug } = payload;
    const price = formatPrice(drug.price);
    const title = `سعر ${drug.trade_name} في مصر ${new Date().getFullYear()} — ${price} جنيه`;
    const description = `سعر ${drug.trade_name} (${drug.arabic_name || drug.trade_name}) الحالي ${price} جنيه. المادة الفعالة: ${drug.active || "غير محددة"}. الشركة: ${drug.company || "غير محددة"}. البدائل والأسعار على MediSwitch.`;
    return {
      title,
      description,
      alternates: { canonical: `${SITE_URL}/drug/${id}` },
      openGraph: { title, description, type: "article" },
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
        <main style={{ padding: "24px 16px" }}>
          <div className="error-box">
            <strong>تعذر تحميل بيانات الدواء الآن.</strong>
            <div style={{ fontSize: 12.5, marginTop: 6 }}>
              السبب المؤقت: حدود قاعدة البيانات المجانية أو صيانة المصدر. جرّب تحديث الصفحة
              بعد قليل. ({loadError})
            </div>
            <div style={{ marginTop: 10 }}>
              <Link href="/">← العودة للرئيسية</Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  const { drug, alternatives } = payload;

  let interactions = [];
  if (drug.active) {
    try {
      interactions = (await api(`/api/interactions?med_id=${encodeURIComponent(id)}&limit=50`)) || [];
    } catch {}
  }

  const year = new Date().getFullYear();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "MedicalWebPage",
    name: `سعر ${drug.trade_name} في مصر`,
    description: `سعر ${drug.trade_name} الحالي ${formatPrice(drug.price)} جنيه في مصر ${year}`,
    inLanguage: "ar",
    about: {
      "@type": "Drug",
      name: drug.trade_name,
      activeIngredient: drug.active || undefined,
      manufacturer: drug.company || undefined,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <AppHeader />

      <div className="details-header">
        <Link href="/" className="back" aria-label="رجوع">
          <ChevronLeftIcon size={18} />
        </Link>
        <div className="titles">
          <div className="name">{drug.trade_name}</div>
          <div className="sub">{drug.arabic_name}</div>
        </div>
        <Link href={`/search?q=${encodeURIComponent(drug.active || drug.trade_name)}`} className="back">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </Link>
      </div>

      <DrugTabs drug={drug} alternatives={alternatives} interactions={interactions} />
    </>
  );
}
