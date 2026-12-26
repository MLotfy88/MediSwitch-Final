import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import JsonLd from "../../components/JsonLd";
import { PageFooter } from "../../components/chrome";
import {
  ORGANIZATION_ID,
  WEBSITE_ID,
  absoluteUrl,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
} from "../../lib/seo";

export const runtime = "edge";

const ABOUT_TITLE = "من نحن";
const ABOUT_DESCRIPTION =
  "MediSwitch منصة مجانية لأسعار الأدوية في مصر: بحث سريع، بدائل أرخص، تفاعلات دوائية، حاسبة جرعات، ومدونة طبية — تتحدث يوميًا.";

export const metadata = {
  title: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  keywords: [
    "عن MediSwitch",
    "منصة أسعار الأدوية",
    "دليل الأدوية المصري",
    "أسعار الأدوية في مصر",
    "هيئة الدواء المصرية",
    "قاعدة بيانات الأدوية المصرية",
    "بدائل الدواء",
    "بديل الدواء",
    "MediSwitch",
  ],
  alternates: { canonical: absoluteUrl("/about") },
  openGraph: pageOpenGraph({
    title: `${ABOUT_TITLE} | MediSwitch`,
    description: ABOUT_DESCRIPTION,
    path: "/about",
  }),
  twitter: pageTwitter({
    title: `${ABOUT_TITLE} | MediSwitch`,
    description: ABOUT_DESCRIPTION,
  }),
};

export default function AboutPage() {
  const url = absoluteUrl("/about");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "AboutPage",
        "@id": `${url}#webpage`,
        url,
        name: ABOUT_TITLE,
        description: ABOUT_DESCRIPTION,
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        about: { "@id": ORGANIZATION_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "من نحن", path: "/about" },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <article className="article">
        <h1 style={{ fontFamily: "Cairo, sans-serif" }}>من نحن</h1>
        <div className="article-body" dir="rtl">
          <p>
            <strong>MediSwitch</strong> منصة مجانية هدفها تسهيل وصول المواطن والصيدلي
            إلى معلومة الدواء الصحيحة بأقل جهد: سعر الدواء اليوم، والسعر السابق،
            والبدائل الأرخص التي تحوي نفس المادة الفعالة.
          </p>

          <h3>ماذا نقدم؟</h3>
          <ul>
            <li>
              بحث فوري في أكثر من <strong>27,000 دواء</strong> بالاسم التجاري أو العربي أو
              المادة الفعالة.
            </li>
            <li>مقارنة الأسعار الحالية والسابقة ومتابعة الزيادات.</li>
            <li>بدائل أرخص مرتبة حسب المادة الفعالة والتركيز.</li>
            <li>فاحص التفاعلات الدوائية بين أدوية متعددة.</li>
            <li>حاسبة جرعات للأطفال (مجم/كجم) والبالغين.</li>
            <li>
              <Link href="/blog">مدونة طبية</Link> بمئات المقالات و
              <Link href="/faq">أسئلة شائعة</Link> في مختلف التخصصات.
            </li>
          </ul>

          <h3>مصادر البيانات والتحديث</h3>
          <p>
            نعتمد على كتالوجات الادوية العامه والتحديثات المنشورة من هيئة الدواء المصرية و
            OpenFDA، مع مراجعة مستمرة وقاعدة بيانات تتجدد بشكل دورى.
          </p>
          <p>
            ويمكنك البحث عن أي دواء لمعرفة سعره الحالي والسابق، أو تصفح{" "}
            <Link href="/faq">الأسئلة الشائعة</Link> و<Link href="/blog">المدونة الطبية</Link>{" "}
            للوصول إلى معلومات دوائية مبسطة.
          </p>

          <h3>إخلاء مسؤولية</h3>
          <p>
            كل المحتوى تعليمي معلوماتي ولا يُغني عن استشارة الطبيب أو الصيدلي. السعر
            النهائي هو المعروض في الصيدلية، ولا نتحمل مسؤولية أي استخدام علاجي
            للمعلومات دون استشارة مختص.
          </p>
        </div>
      </article>
      <PageFooter />
    </>
  );
}
