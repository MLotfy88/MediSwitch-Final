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

const POLICY_TITLE = "سياسة المحتوى والمراجعة";
const POLICY_DESCRIPTION =
  "كيف نُعد محتوى MediSwitch ونحدّثه: مصادر البيانات الدوائية والأسعار، دورة التحديث، تصحيح الأخطاء، واستقلال المحتوى التحريري عن الإعلانات.";

export const metadata = {
  title: POLICY_TITLE,
  description: POLICY_DESCRIPTION,
  alternates: { canonical: absoluteUrl("/editorial-policy") },
  openGraph: pageOpenGraph({
    title: `${POLICY_TITLE} | MediSwitch`,
    description: POLICY_DESCRIPTION,
    path: "/editorial-policy",
  }),
  twitter: pageTwitter({
    title: `${POLICY_TITLE} | MediSwitch`,
    description: POLICY_DESCRIPTION,
  }),
};

export default function EditorialPolicyPage() {
  const url = absoluteUrl("/editorial-policy");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: POLICY_TITLE,
        description: POLICY_DESCRIPTION,
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "سياسة المحتوى والمراجعة", path: "/editorial-policy" },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <article className="article">
        <h1 style={{ fontFamily: "Cairo, sans-serif" }}>سياسة المحتوى والمراجعة</h1>
        <div className="article-meta">
          <span>آخر تحديث: ديسمبر 2026</span>
        </div>
        <div className="article-body" dir="rtl">
          <p>
            توضح هذه الصفحة كيف نجهّز محتوى <strong>MediSwitch</strong> ونحدّثه، وما
            يمكنك توقعه منه. هدفنا تقديم معلومة دوائية وسعرية مبسطة وواضحة للمواطن
            والصيدلي في مصر، مع الالتزام بالمصادر والشفافية.
          </p>

          <h3>مصادر المحتوى</h3>
          <ul>
            <li>
              <strong>بيانات الأدوية والأسعار:</strong> كتالوج DwaPrices العام، مع
              متابعة التحديثات المنشورة من هيئة الدواء المصرية، ومصادر دوائية عامة
              مثل OpenFDA للتحقق من بعض التفاصيل.
            </li>
            <li>
              <strong>المحتوى التعليمي:</strong> مقالات وأسئلة شائعة في تخصصات طبية
              مختلفة تُصاغ بلغة مبسطة بالاعتماد على مراجع صحية عامة مثل منظمة الصحة
              العالمية ووزارة الصحة والسكان المصرية والجهات الصحية الدولية.
            </li>
            <li>
              <strong>الأدوات التفاعلية:</strong> حاسبة الجرعات وفاحص التفاعلات الدوائية
              تعتمد على قواعد تعليمية عامة، ونتائجها تقديرية للمساعدة على الفهم فقط.
            </li>
          </ul>

          <h3>دورة التحديث والمراجعة</h3>
          <p>
            تتحدث بيانات الأسعار والأدوية يوميًا عبر مهام آلية من الكتالوجات العامة، ثم
            تُراجع النتائج دوريًا. أما المقالات والأسئلة الشائعة فتُراجع دوريًا لتصحيح
            الأخطاء اللغوية أو العلمية وتحديث الروابط، ويظهر تاريخ آخر تحديث على الصفحات
            التي تدعم ذلك.
          </p>
          <p>
            المحتوى التعليمي في MediSwitch مبسط ولا يُعد مراجعة طبية فردية لكل حالة، ولا
            ندّعي أن كل صفحة مراجعة من طبيب مختص؛ لذلك ننصح دائمًا بمراجعة الطبيب أو
            الصيدلي قبل أي قرار علاجي. راجع{" "}
            <Link href="/disclaimer">إخلاء المسؤولية الطبية</Link>.
          </p>

          <h3>تصحيح الأخطاء وبلاغات المحتوى</h3>
          <p>
            إذا لاحظت خطأ في سعر دواء أو معلومة دوائية أو محتوى مقال، يمكنك إبلاغنا عبر{" "}
            <Link href="/contact">صفحة اتصل بنا</Link> مع ذكر رابط الصفحة وتفاصيل الخطأ
            والمصدر الصحيح إن وُجد. نراجع البلاغات ونصحح الأخطاء المؤكدة في أقرب وقت،
            ونحدّث الصفحة دون إخفاء المحتوى الأصلي.
          </p>

          <h3>الاستقلال عن الإعلانات</h3>
          <p>
            قد يعرض الموقع إعلانات من شبكات خارجية لتغطية تكاليف التشغيل. اختيار
            الشبكات الإعلانية وتفعيلها يتم من لوحة تحكم مستقلة، ولا يؤثر المعلنون أو
            الشبكات الإعلانية في اختيار المواضيع الطبية أو ترتيب البدائل أو محتوى
            المقالات. لا نعرض إعلانات مموّهة كأنها محتوى طبي من MediSwitch، ونفصل
            الإعلانات بصريًا عن المحتوى التحريري.
          </p>

          <h3>محتوى المستخدمين والخصوصية</h3>
          <p>
            لا يتيح الموقع نشر تعليقات أو محتوى من المستخدمين، ولا نجمع بيانات شخصية أو
            صحية. المفضلة وسجل البحث والإعدادات تُحفظ محليًا على جهازك فقط. تفاصيل ذلك
            في <Link href="/privacy">سياسة الخصوصية</Link>.
          </p>

          <h3>الملكية وحقوق النشر</h3>
          <p>
            نحرص على احترام حقوق الملكية الفكرية. إذا كنت مالك محتوى وتعتقد أن جزءًا
            منه منشور لدينا دون إذن، تواصل معنا عبر{" "}
            <a href="mailto:support@mediswitch.com">support@mediswitch.com</a> وسنراجع
            الطلب ونتخذ الإجراء المناسب.
          </p>
        </div>
      </article>
      <PageFooter />
    </>
  );
}
