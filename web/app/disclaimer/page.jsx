import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import JsonLd from "../../components/JsonLd";
import { PageFooter } from "../../components/chrome";
import {
  WEBSITE_ID,
  absoluteUrl,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
} from "../../lib/seo";

export const runtime = "edge";

const DISCLAIMER_TITLE = "إخلاء المسؤولية الطبية";
const DISCLAIMER_DESCRIPTION =
  "إخلاء مسؤولية MediSwitch: المحتوى تعليمي معلوماتي فقط، والأسعار إرشادية، ولا يُغني عن استشارة الطبيب أو الصيدلي.";

export const metadata = {
  title: DISCLAIMER_TITLE,
  description: DISCLAIMER_DESCRIPTION,
  alternates: { canonical: absoluteUrl("/disclaimer") },
  openGraph: pageOpenGraph({
    title: `${DISCLAIMER_TITLE} | MediSwitch`,
    description: DISCLAIMER_DESCRIPTION,
    path: "/disclaimer",
  }),
  twitter: pageTwitter({
    title: `${DISCLAIMER_TITLE} | MediSwitch`,
    description: DISCLAIMER_DESCRIPTION,
  }),
};

export default function DisclaimerPage() {
  const url = absoluteUrl("/disclaimer");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: DISCLAIMER_TITLE,
        description: DISCLAIMER_DESCRIPTION,
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "إخلاء المسؤولية الطبية", path: "/disclaimer" },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <article className="article">
        <h1 style={{ fontFamily: "Cairo, sans-serif" }}>إخلاء المسؤولية الطبية</h1>
        <div className="article-meta">
          <span>آخر تحديث: ديسمبر 2026</span>
        </div>
        <div className="article-body" dir="rtl">
          <p>
            جميع المعلومات المنشورة على موقع <strong>MediSwitch</strong> وتطبيقه — بما
            في ذلك أسعار الأدوية والبدائل والمقالات والأسئلة الشائعة وحاسبة الجرعات
            وفاحص التفاعلات الدوائية — هي لأغراض <strong>تعليمية ومعلوماتية فقط</strong>{" "}
            ولا تُعد استشارة طبية أو تشخيصًا أو خطة علاجية.
          </p>

          <h3>لست بديلًا عن الطبيب أو الصيدلي</h3>
          <p>
            لا تنشئ MediSwitch علاقة طبيب–مريض. لا تبدأ أو توقف أو تغيّر جرعة أي دواء
            اعتمادًا على معلومات الموقع دون مراجعة الطبيب أو الصيدلي المختص، خصوصًا مع
            الأطفال والحوامل والمرضعات ومن يعانون أمراضًا مزمنة أو يتناولون أدوية أخرى.
          </p>

          <h3>الأسعار والبيانات الدوائية</h3>
          <p>
            الأسعار المعروضة إرشادية ومجمعة من مصادر عامة وقد تتغير دون إشعار؛ السعر
            النهائي هو المعروض في الصيدلية. البيانات الدوائية والتركيبات والتصنيفات
            تُعرض كما وردت في المصادر وقد تحتوي على أخطاء أو نقص، ونرحب ببلاغات التصحيح
            عبر <Link href="/contact">صفحة التواصل</Link>.
          </p>

          <h3>فاحص التفاعلات الدوائية وحاسبة الجرعات</h3>
          <p>
            النتائج المعروضة تقديرية وتعليمية ولا تشمل كل التفاعلات المحتملة أو الحالات
            الخاصة، وقد تختلف عن التقييم السريري. لا تعتمد عليها وحدها لاتخاذ قرار
            علاجي، وتأكد دائمًا من الطبيب أو الصيدلي.
          </p>

          <h3>الحالات الطارئة</h3>
          <p>
            في حال وجود أعراض خطيرة أو تسمم دوائي أو ألم صدري أو ضيق نفس أو أي حالة
            طارئة، توقف عن استخدام الموقع وتواصل فورًا مع خدمات الطوارئ أو أقرب مستشفى.
          </p>

          <h3>الروابط والمصادر الخارجية</h3>
          <p>
            بعض الصفحات تشير إلى مصادر خارجية مثل منظمة الصحة العالمية ووزارة الصحة
            والسكان المصرية وهيئات دوائية أخرى. هذه الروابط للمساعدة على الاطلاع ولا
            نتحمل مسؤولية محتوى تلك المواقع أو تحديثه.
          </p>

          <p>
            لمعرفة كيفية إعداد المحتوى وتحديثه راجع{" "}
            <Link href="/editorial-policy">سياسة المحتوى والمراجعة</Link>، وللاطلاع على
            قواعد الاستخدام راجع <Link href="/terms">شروط الاستخدام</Link>.
          </p>
        </div>
      </article>
      <PageFooter />
    </>
  );
}
