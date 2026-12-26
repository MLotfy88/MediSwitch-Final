import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import InteractionChecker from "../../components/InteractionChecker";
import JsonLd from "../../components/JsonLd";
import { PageFooter, SectionHeader } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import { CompareIcon } from "../../components/Icons";
import {
  ORGANIZATION_ID,
  WEBSITE_ID,
  absoluteUrl,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
} from "../../lib/seo";

export const runtime = "edge";

const IX_TITLE = "فاحص التفاعلات الدوائية — تداخل الأدوية";
const IX_DESCRIPTION =
  "افحص التفاعلات الدوائية بين أكثر من دواء عبر قاعدة بيانات تفاعلات شاملة: الخطورة، التأثير، والأدوية المرتبطة. اكشف التداخل الدوائي الخطير مجانًا.";

export const metadata = {
  title: IX_TITLE,
  description: IX_DESCRIPTION,
  keywords: [
    "فاحص التفاعلات الدوائية",
    "تفاعل الادوية مع بعضها",
    "تفاعل الأدوية مع بعضها",
    "تداخل دوائي",
    "تداخل دوائي خطير",
    "تفاعلات الأدوية",
    "فاحص التداخلات الدوائية",
    "تداخل الأدوية",
    "تداخل الأدوية مع بعضها",
    "أعراض تفاعل الأدوية",
    "MediSwitch",
  ],
  alternates: { canonical: absoluteUrl("/interactions") },
  openGraph: pageOpenGraph({
    title: `${IX_TITLE} | MediSwitch`,
    description: IX_DESCRIPTION,
    path: "/interactions",
  }),
  twitter: pageTwitter({
    title: `${IX_TITLE} | MediSwitch`,
    description: IX_DESCRIPTION,
  }),
  robots: { index: true, follow: true },
};

export default function InteractionsPage() {
  const url = absoluteUrl("/interactions");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        "@id": `${url}#app`,
        name: "فاحص التفاعلات الدوائية — MediSwitch",
        url,
        description: IX_DESCRIPTION,
        applicationCategory: "HealthApplication",
        operatingSystem: "Web",
        inLanguage: "ar",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "EGP" },
        publisher: { "@id": ORGANIZATION_ID },
      },
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: IX_TITLE,
        description: IX_DESCRIPTION,
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        mainEntity: { "@id": `${url}#app` },
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "فاحص التفاعلات الدوائية", path: "/interactions" },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <div className="tool-page" dir="rtl" lang="ar">
        <div style={{ paddingTop: 18, marginBottom: 14 }}>
          <SectionHeader
            icon={<CompareIcon size={21} />}
            tone="amber"
            title="فاحص التفاعلات الدوائية"
            subtitle="افحص تداخل الأدوية مع بعضها قبل الاستخدام"
            titleAs="h1"
          />
        </div>
        <p
          className="tool-intro"
          style={{
            padding: "0 16px 12px",
            fontSize: 12.5,
            color: "var(--muted-foreground)",
            lineHeight: 1.65,
            fontFamily: "Cairo, sans-serif",
          }}
        >
          أضف الأدوية التي يتناولها المريض (اثنان أو أكثر) لعرض التفاعلات المسجلة بين
          مادتها الفعالة، مع تمييز التفاعلات بين الأدوية المختارة نفسها.
        </p>
        <AdSlot placement="toolTop" />
        <InteractionChecker />
        <section className="seo-article" aria-labelledby="ix-guide-title">
          <h2 id="ix-guide-title">فاحص التفاعلات الدوائية — تداخل الأدوية مع بعضها</h2>
          <p>
            يحدث <strong>التداخل الدوائي</strong> عندما يؤثر دواء في مفعول دواء آخر عند
            تناولهما معًا، وقد يقلل ذلك من فاعلية العلاج أو يزيد من خطورة الأعراض الجانبية.
            يساعدك <strong>فاحص التفاعلات الدوائية</strong> على مراجعة التفاعلات المسجلة
            بين الأدوية التي يتناولها المريض وتصنيفها حسب درجة الخطورة.
          </p>
          <h2>متى تحتاج إلى فحص التداخلات الدوائية؟</h2>
          <ul>
            <li>عند تناول أكثر من دواء بانتظام، خاصة لأمراض القلب أو الضغط أو السكري.</li>
            <li>قبل إضافة مضاد حيوي أو مسكن أو مكمل غذائي جديد إلى العلاج الحالي.</li>
            <li>لمعرفة إذا كان هناك <strong>تداخل دوائي خطير</strong> يستدعي مراجعة الطبيب أو الصيدلي.</li>
          </ul>
          <h2>أعراض تفاعل الأدوية ومتى تراجع الطبيب؟</h2>
          <p>
            قد يظهر <strong>تفاعل الأدوية</strong> على شكل غثيان أو صداع أو دوخة أو
            اضطراب في ضربات القلب، أو قد يقلل من مفعول أحد الدواءين. عند ملاحظة أي عرض
            غير معتاد بعد بدء دواء جديد، راجع الطبيب أو الصيدلي فورًا، خاصة عند وجود
            أمراض مزمنة أو عند تناول أدوية للقلب أو الضغط أو السكري.
          </p>
          <h2>تداخل الأدوية مع بعضها — كيف يوضحه الفاحص؟</h2>
          <p>
            أضف الأدوية التي تتناولها إلى <strong>فاحص التفاعلات الدوائية</strong> ليبيّن
            لك التفاعلات المسجلة بين المادة الفعالة لكل دواء، مع تصنيف الخطورة إلى
            خطيرة أو متوسطة أو بسيطة، حتى تعرف إذا كان هناك تداخل يستدعي تعديل العلاج
            مع طبيبك.
          </p>
          <p>
            نتيجة الفاحص إرشادية ولا تُغني عن استشارة الطبيب أو الصيدلي. لحساب الجرعات
            استخدم <Link href="/calculator">حاسبة الجرعات</Link>، وللتعرف على{" "}
            <Link href="/search">أسعار الأدوية وبدائلها في مصر</Link> ابحث في دليل
            الأدوية.
          </p>
        </section>
        <AdSlot placement="toolBottom" />
      </div>
      <PageFooter />
    </>
  );
}
