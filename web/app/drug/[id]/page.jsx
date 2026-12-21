import Link from "next/link";
import { notFound } from "next/navigation";
import { api, formatPrice, SITE_URL, SITE_NAME } from "../../../lib/site";
import { Header, Footer } from "../../../components/chrome";
import AdSlot, { AdSenseLoader } from "../../../components/AdSlot";

export const runtime = "edge";

export async function generateMetadata({ params }) {
  const { id } = params;
  try {
    const { drug } = await api(`/api/web/drug/${id}`, 21600);
    const price = formatPrice(drug.price);
    const title = `سعر ${drug.trade_name} في مصر ${new Date().getFullYear()} — ${price} جنيه`;
    const description = `سعر ${drug.trade_name} (${drug.arabic_name || drug.trade_name}) الحالي ${price} جنيه${drug.old_price && Number(drug.old_price) > 0 ? ` — كان ${formatPrice(drug.old_price)} جنيه` : ""}. المادة الفعالة: ${drug.active || "غير محددة"}. الشركة: ${drug.company || "غير محددة"}. البدائل والأسعار على MediSwitch.`;
    return {
      title,
      description,
      alternates: { canonical: `${SITE_URL}/drug/${id}` },
      openGraph: {
        title,
        description,
        type: "article",
      },
    };
  } catch {
    return { title: "تفاصيل الدواء" };
  }
}

export default async function DrugPage({ params }) {
  const { id } = params;
  let payload;
  try {
    payload = await api(`/api/web/drug/${id}`, 21600);
  } catch {
    notFound();
  }
  const { drug, alternatives } = payload;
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
      <AdSenseLoader />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Header />

      <div className="drug-header">
        <div className="container">
          <div style={{ fontSize: 12, color: "var(--muted-foreground)", marginBottom: 6 }}>
            <Link href="/">الرئيسية</Link> / {drug.category || "أدوية"}
          </div>
          <h1 className="drug-title">سعر {drug.trade_name} في مصر {year}</h1>
          <div className="drug-subtitle">{drug.arabic_name}</div>
        </div>
      </div>

      <main className="container">
        <div className="price-card">
          <div>
            <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>السعر الحالي</div>
            <div className="price-big">
              {formatPrice(drug.price)} <span className="egp">ج.م</span>
            </div>
          </div>
          {drug.old_price && Number(drug.old_price) > 0 ? (
            <div>
              <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>السعر القديم</div>
              <div className="price-old" style={{ fontSize: 20 }}>
                {formatPrice(drug.old_price)} ج.م
              </div>
            </div>
          ) : null}
          {drug.last_price_update ? (
            <div>
              <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>آخر تحديث للسعر</div>
              <div style={{ fontWeight: 700 }}>{drug.last_price_update}</div>
            </div>
          ) : null}
        </div>

        <AdSlot slot="2345678901" />

        <div className="info-grid">
          {drug.active ? (
            <div className="info-item">
              <div className="label">المادة الفعالة</div>
              <div className="value">{drug.active}</div>
            </div>
          ) : null}
          {drug.company ? (
            <div className="info-item">
              <div className="label">الشركة المنتجة</div>
              <div className="value">{drug.company}</div>
            </div>
          ) : null}
          {drug.category ? (
            <div className="info-item">
              <div className="label">التصنيف</div>
              <div className="value">{drug.category}</div>
            </div>
          ) : null}
          {drug.dosage_form ? (
            <div className="info-item">
              <div className="label">الشكل الدوائي</div>
              <div className="value">
                {drug.dosage_form}
                {drug.dosage_form_ar ? ` (${drug.dosage_form_ar})` : ""}
              </div>
            </div>
          ) : null}
          {drug.unit ? (
            <div className="info-item">
              <div className="label">عدد الوحدات</div>
              <div className="value">{drug.unit}</div>
            </div>
          ) : null}
          {drug.concentration ? (
            <div className="info-item">
              <div className="label">التركيز</div>
              <div className="value">{drug.concentration}</div>
            </div>
          ) : null}
          {drug.barcode ? (
            <div className="info-item">
              <div className="label">الباركود</div>
              <div className="value">{drug.barcode}</div>
            </div>
          ) : null}
        </div>

        {drug.usage ? (
          <div className="prose">
            <h3>استخدامات الدواء</h3>
            <p>{drug.usage}</p>
          </div>
        ) : null}

        {drug.description ? (
          <div className="prose">
            <h3>نبذة</h3>
            <p>{drug.description}</p>
          </div>
        ) : null}

        {alternatives?.length ? (
          <section className="section">
            <h2>💰 بدائل {drug.trade_name} (نفس المادة الفعالة)</h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th>الدواء</th>
                  <th>الشركة</th>
                  <th>السعر</th>
                </tr>
              </thead>
              <tbody>
                {alternatives.map((alt) => (
                  <tr key={alt.id}>
                    <td>
                      <Link href={`/drug/${alt.id}`}>{alt.trade_name}</Link>
                      <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>
                        {alt.arabic_name}
                      </div>
                    </td>
                    <td>{alt.company || "—"}</td>
                    <td style={{ fontWeight: 700, color: "var(--success)" }}>
                      {formatPrice(alt.price)} ج.م
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        <AdSlot slot="3456789012" />

        <div className="disclaimer">
          ⚕️ المعلومات للتعريف فقط ولا تُغني عن استشارة الطبيب أو الصيدلي. التبديل بين الأدوية
          قرار طبي — السعر استرشادي وقد يختلف بين الصيدليات.
        </div>
      </main>
      <Footer />
    </>
  );
}
