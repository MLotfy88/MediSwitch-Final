import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import DosageCalculator from "../../components/DosageCalculator";
import JsonLd from "../../components/JsonLd";
import { PageFooter } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import { CalculatorIcon, CheckIcon } from "../../components/Icons";
import {
  ORGANIZATION_ID,
  WEBSITE_ID,
  absoluteUrl,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
} from "../../lib/seo";

export const runtime = "edge";

const CALC_TITLE = "حاسبة الجرعات — للأطفال والبالغين";
const CALC_DESCRIPTION =
  "حاسبة جرعة الدواء للأطفال والبالغين: احسب الجرعة حسب الوزن للباراسيتامول أو البروفين أو المضاد الحيوي، وحوّل النتيجة إلى مللي أو أقراص.";

export const metadata = {
  title: CALC_TITLE,
  description: CALC_DESCRIPTION,
  keywords: [
    "حاسبة الجرعات",
    "حاسبة جرعة الدواء",
    "حاسبة جرعة الدواء للاطفال",
    "حاسبة الجرعات للاطفال",
    "حساب جرعة الطفل حسب الوزن",
    "حاسبة جرعة الباراسيتامول",
    "حاسبة جرعة البروفين للاطفال",
    "حاسبة جرعة المضاد الحيوي",
    "حاسبة دواء الاطفال",
    "جرعة الشراب للاطفال",
    "حساب الجرعة للبالغين",
    "MediSwitch",
  ],
  alternates: { canonical: absoluteUrl("/calculator") },
  openGraph: pageOpenGraph({
    title: `${CALC_TITLE} | MediSwitch`,
    description: CALC_DESCRIPTION,
    path: "/calculator",
  }),
  twitter: pageTwitter({
    title: `${CALC_TITLE} | MediSwitch`,
    description: CALC_DESCRIPTION,
  }),
  robots: { index: true, follow: true },
};

export default function CalculatorPage() {
  const url = absoluteUrl("/calculator");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        "@id": `${url}#app`,
        name: "حاسبة الجرعات — MediSwitch",
        url,
        description: CALC_DESCRIPTION,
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
        name: CALC_TITLE,
        description: CALC_DESCRIPTION,
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        mainEntity: { "@id": `${url}#app` },
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "حاسبة الجرعات", path: "/calculator" },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <div className="tool-page calc-page" dir="rtl">
        <section className="calc-hero" aria-label="حاسبة الجرعات">
          <div className="calc-hero-main">
            <span className="calc-hero-icon" aria-hidden="true">
              <CalculatorIcon size={30} />
            </span>
            <div className="calc-hero-copy">
              <span className="calc-eyebrow">أدوات MediSwitch</span>
              <h1>حاسبة الجرعات</h1>
              <p>
                احسب جرعة الطفل حسب الوزن أو جرعة البالغ، وحوّل النتيجة فورًا إلى
                مللي من الشراب أو عدد الأقراص والكبسولات — تدعم أشهر تركيزات الأدوية.
              </p>
            </div>
          </div>
          <div className="calc-hero-chips">
            <span><CheckIcon size={14} /> أطفال وبالغين</span>
            <span><CheckIcon size={14} /> شراب وأقراص</span>
            <span><CheckIcon size={14} /> نتيجة فورية</span>
          </div>
        </section>
        <AdSlot placement="toolTop" />
        <div className="calc-wrap">
          <DosageCalculator />
        </div>
        <section className="seo-article" aria-labelledby="calc-guide-title">
          <h2 id="calc-guide-title">حاسبة جرعة الدواء للأطفال والبالغين</h2>
          <p>
            تساعدك <strong>حاسبة الجرعات</strong> على حساب جرعة الدواء للطفل حسب الوزن
            (مجم/كجم) أو جرعة البالغ، ثم تحويل الجرعة المطلوبة إلى حجم بالمللي من الشراب
            أو عدد الأقراص والكبسولات حسب تركيز الدواء المتوفر. يمكنك استخدامها لحساب
            جرعة <strong>الباراسيتامول</strong> أو <strong>البروفين</strong>{" "}
            (الإيبوبروفين) للأطفال، أو جرعة <strong>المضاد الحيوي</strong> حسب الوزن، مع
            مراجعة الطبيب أو الصيدلي.
          </p>
          <h2>كيف تحسب جرعة الشراب للطفل؟</h2>
          <ol>
            <li>أدخل وزن الطفل بالكيلوجرام والجرعة الموصوفة بالمجم/كجم.</li>
            <li>اختر تركيز الشراب المتوفر (مثل 120 مجم/5 مل أو 250 مجم/5 مل).</li>
            <li>راجع الناتج بالمللي وبعدد مرات الجرعة، وتأكد منه مع الطبيب أو الصيدلي.</li>
          </ol>
          <p>
            الجرعات المعروضة إرشادية وتعتمد على التشخيص والوزن ووظائف الكلى والكبد. قبل
            استخدام أي دواء راجع <Link href="/interactions">فاحص التفاعلات الدوائية</Link>{" "}
            لمعرفة التداخلات المحتملة، وابحث عن <Link href="/search">سعر الدواء وبدائله</Link>{" "}
            في دليل الأدوية المصري.
          </p>
        </section>
        <AdSlot placement="toolBottom" />
      </div>
      <PageFooter />
    </>
  );
}
