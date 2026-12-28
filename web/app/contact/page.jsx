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

const CONTACT_TITLE = "اتصل بنا";
const CONTACT_DESCRIPTION =
  "تواصل مع فريق MediSwitch: الإبلاغ عن خطأ في سعر أو بيانات دواء، اقتراحات، أو استفسارات عامة.";

export const metadata = {
  title: CONTACT_TITLE,
  description: CONTACT_DESCRIPTION,
  keywords: [
    "اتصل بنا",
    "تواصل مع MediSwitch",
    "الإبلاغ عن خطأ في سعر دواء",
    "اقتراحات",
    "MediSwitch",
  ],
  alternates: { canonical: absoluteUrl("/contact") },
  openGraph: pageOpenGraph({
    title: `${CONTACT_TITLE} | MediSwitch`,
    description: CONTACT_DESCRIPTION,
    path: "/contact",
  }),
  twitter: pageTwitter({
    title: `${CONTACT_TITLE} | MediSwitch`,
    description: CONTACT_DESCRIPTION,
  }),
};

export default function ContactPage() {
  const url = absoluteUrl("/contact");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ContactPage",
        "@id": `${url}#webpage`,
        url,
        name: CONTACT_TITLE,
        description: CONTACT_DESCRIPTION,
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        about: { "@id": ORGANIZATION_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        mainEntity: {
          "@type": "Organization",
          "@id": ORGANIZATION_ID,
          name: "MediSwitch",
          url: absoluteUrl("/"),
          email: "support@mediswitch.com",
        },
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "اتصل بنا", path: "/contact" },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <article className="article">
        <h1 style={{ fontFamily: "Cairo, sans-serif" }}>اتصل بنا</h1>
        <div className="article-body" dir="rtl">
          <p>
            نرحب بملاحظاتك — سواء كان خطأ في سعر أو بيانات دواء، مقترحًا لميزة، أو
            استفسارًا عامًا.
          </p>

          <h3>البريد الإلكتروني</h3>
          <p>
            <a href="mailto:support@mediswitch.com">support@mediswitch.com</a>
            <br />
            عادة نرد خلال 1–3 أيام عمل.
          </p>

          <h3>الإبلاغ عن خطأ في بيانات دواء</h3>
          <ul>
            <li>اسم الدواء كما يظهر في البحث.</li>
            <li>السعر أو البيانات الخاطئة التي لاحظتها.</li>
            <li>مصدر السعر الصحيح إن توفر (صورة من الصيدلية مثلًا).</li>
          </ul>

          <h3>أخطاء برمجية واقتراحات</h3>
          <p>
            الموقع مفتوح المصدر على{" "}
            <a
              href="https://github.com/MLotfy88/MediSwitch-Final/issues"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub — MediSwitch-Final
            </a>{" "}
            ويمكنك فتح Issue مباشرة أو مراسلتنا بالبريد.
          </p>

          <div className="disclaimer" style={{ marginTop: 16 }}>
            ⚠️ لست جهة طبية: للحالات الطبية الطارئة تواصل فورًا مع خدمات الطوارئ أو
            أقرب مستشفى — لا تستخدم هذه الصفحة لطلب استشارة طبية.
          </div>
        </div>
      </article>
      <PageFooter />
    </>
  );
}
