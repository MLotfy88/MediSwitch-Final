import Link from "next/link";
import { notFound } from "next/navigation";
import { api, formatPrice, SITE_URL } from "../../../lib/site";
import AppHeader from "../../../components/AppHeader";
import DrugTabs from "../../../components/DrugTabs";
import AdSlot from "../../../components/AdSlot";
import { ChevronLeftIcon, SearchIcon } from "../../../components/Icons";

export const runtime = "edge";
export const dynamic = "force-dynamic";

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
        <Link href="/" className="back" aria-label="Back">
          <ChevronLeftIcon size={19} />
        </Link>
        <div className="titles">
          <div className="name">{drug.trade_name}</div>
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

      <AdSlot placement="drugDetailsTop" />

      <DrugTabs drug={drug} alternatives={alternatives} interactions={interactions} />
    </>
  );
}
