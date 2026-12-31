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

const TERMS_TITLE = "شروط الاستخدام";
const TERMS_DESCRIPTION =
  "شروط استخدام منصة MediSwitch: طبيعة الخدمة المعلوماتية، حدود المسؤولية، الملكية الفكرية، الإعلانات، والتعديلات.";

export const metadata = {
  title: TERMS_TITLE,
  description: TERMS_DESCRIPTION,
  alternates: { canonical: absoluteUrl("/terms") },
  openGraph: pageOpenGraph({
    title: `${TERMS_TITLE} | MediSwitch`,
    description: TERMS_DESCRIPTION,
    path: "/terms",
  }),
  twitter: pageTwitter({
    title: `${TERMS_TITLE} | MediSwitch`,
    description: TERMS_DESCRIPTION,
  }),
};

export default function TermsPage() {
  const url = absoluteUrl("/terms");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: TERMS_TITLE,
        description: TERMS_DESCRIPTION,
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "شروط الاستخدام", path: "/terms" },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <article className="article">
        <h1 style={{ fontFamily: "Cairo, sans-serif" }}>شروط الاستخدام</h1>
        <div className="article-meta">
          <span>آخر تحديث: ديسمبر 2026</span>
        </div>
        <div className="article-body" dir="rtl">
          <p>
            باستخدامك موقع <strong>MediSwitch</strong> أو تطبيق الأندرويد التابع له فإنك
            توافق على هذه الشروط. إذا لم توافق عليها، يُرجى عدم استخدام الخدمة.
          </p>

          <h3>طبيعة الخدمة</h3>
          <p>
            MediSwitch منصة معلوماتية مجانية تعرض أسعار الأدوية في مصر وبدائلها
            والمعلومات الدوائية المرتبطة بها، إضافة إلى أدوات تعليمية مثل حاسبة الجرعات
            وفاحص التفاعلات الدوائية ومحتوى المدونة والأسئلة الشائعة. الخدمة لا تقدّم
            تشخيصًا طبيًا ولا وصفات علاجية ولا استشارة طبية بديلة عن الطبيب أو الصيدلي.
          </p>

          <h3>دقة البيانات والأسعار</h3>
          <p>
            نجمع البيانات من مصادر عامة ونحدّثها دوريًا، لكن الأسعار والتفاصيل قد تتغير
            في أي وقت وقد تحتوي على أخطاء أو تأخر في التحديث. السعر المعتمد هو السعر
            المعروض في الصيدلية، والقرار العلاجي مسؤولية الطبيب أو الصيدلي المختص وحده.
          </p>

          <h3>الاستخدام المقبول</h3>
          <ul>
            <li>يُمنع استخدام الموقع أو التطبيق في أي غرض مخالف للقانون.</li>
            <li>
              يُمنع محاولة تعطيل الخدمة أو إجراء مسح آلي مكثف يضر بالبنية التحتية أو
              بإمكانية وصول المستخدمين الآخرين إليها.
            </li>
            <li>
              يُمنع إعادة نشر محتوى الموقع أو قاعدة بياناته تجاريًا دون إذن كتابي مسبق.
            </li>
          </ul>

          <h3>الملكية الفكرية</h3>
          <p>
            تصميم الموقع والتطبيق والنصوص والترتيب والعلامات الخاصة بـ MediSwitch مملوكة
            للمشروع، أما أسماء الأدوية وبيانات الأسعار فمصدرها كتالوجات ومصادر عامة
            وتخضع لحقوق أصحابها. عند وجود اعتراض على أي محتوى يمكن التواصل معنا لإزالته
            أو تصحيحه.
          </p>

          <h3>الإعلانات والروابط الخارجية</h3>
          <p>
            قد يعرض الموقع إعلانات من شبكات إعلانية خارجية وقد تحتوي بعض الصفحات على روابط
            لمصادر خارجية. لا نتحكم في محتوى المواقع الخارجية ولا نتحمل مسؤولية سياساتها،
            ولا يعني ظهور إعلان أننا نوصي بالمنتج أو الخدمة المعلن عنها. تفاصيل ذلك في{" "}
            <Link href="/privacy">سياسة الخصوصية</Link>.
          </p>

          <h3>حدود المسؤولية</h3>
          <p>
            تُقدَّم الخدمة «كما هي» دون ضمانات صريحة أو ضمنية بشأن اكتمال البيانات أو
            خلوها من الأخطاء. لا نتحمل أي مسؤولية عن أضرار مباشرة أو غير مباشرة ناتجة
            عن الاعتماد على المعلومات المعروضة دون استشارة مختص. في الحالات الطبية
            الطارئة تواصل فورًا مع خدمات الطوارئ.
          </p>

          <h3>التعديلات والتواصل</h3>
          <p>
            قد نحدّث هذه الشروط من وقت لآخر ويُعد استمرار استخدامك بعد التحديث موافقة
            عليه. لأي استفسار تواصل معنا عبر صفحة{" "}
            <Link href="/contact">اتصل بنا</Link> أو البريد الإلكتروني{" "}
            <a href="mailto:support@mediswitch.com">support@mediswitch.com</a>. راجع
            أيضًا <Link href="/disclaimer">إخلاء المسؤولية الطبية</Link> و
            <Link href="/editorial-policy">سياسة المحتوى والمراجعة</Link>.
          </p>
        </div>
      </article>
      <PageFooter />
    </>
  );
}
