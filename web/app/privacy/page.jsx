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

const PRIVACY_TITLE = "سياسة الخصوصية";
const PRIVACY_DESCRIPTION =
  "سياسة خصوصية MediSwitch: لا نجمع بيانات شخصية، البيانات تُخزن على جهازك، وسياسة الإعلانات وملفات تعريف الارتباط.";

export const metadata = {
  title: PRIVACY_TITLE,
  description: PRIVACY_DESCRIPTION,
  keywords: [
    "سياسة الخصوصية",
    "خصوصية MediSwitch",
    "ملفات تعريف الارتباط",
    "إعلانات Google AdSense",
    "حماية البيانات",
  ],
  alternates: { canonical: absoluteUrl("/privacy") },
  openGraph: pageOpenGraph({
    title: `${PRIVACY_TITLE} | MediSwitch`,
    description: PRIVACY_DESCRIPTION,
    path: "/privacy",
  }),
  twitter: pageTwitter({
    title: `${PRIVACY_TITLE} | MediSwitch`,
    description: PRIVACY_DESCRIPTION,
  }),
};

export default function PrivacyPage() {
  const url = absoluteUrl("/privacy");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: PRIVACY_TITLE,
        description: PRIVACY_DESCRIPTION,
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "سياسة الخصوصية", path: "/privacy" },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <article className="article">
        <h1 style={{ fontFamily: "Cairo, sans-serif" }}>سياسة الخصوصية</h1>
        <div className="article-meta">
          <span>آخر تحديث: ديسمبر 2026</span>
        </div>
        <div className="article-body" dir="rtl">
          <p>
            MediSwitch منصة مجانية للاطلاع على أسعار الأدوية في مصر وبدائلها. هذه الصفحة
            توضح البيانات التي — والتي لا — نجمعها عند استخدامك للموقع أو التطبيق.
          </p>

          <h3>البيانات التي لا نجمعها</h3>
          <ul>
            <li>لا يوجد تسجيل حسابات ولا نطلب اسمًا أو بريدًا إلكترونيًا أو رقم هاتف.</li>
            <li>لا نجمع بيانات صحية أو روشتات أو أي بيانات شخصية عن المرضى.</li>
            <li>لا نبيع أو نشارك بيانات مستخدمين مع أي طرف ثالث.</li>
          </ul>

          <h3>البيانات المخزنة على جهازك</h3>
          <p>
            إعداداتك (الوضع الليلي/النهاري، قائمة المفضلة، سجل الأدوية التي استعرضتها)
            تُحفظ محليًا على جهازك فقط عبر متصفحك، ولا تُرسل إلى خوادمنا ويمكنك حذفها
            في أي وقت من إعدادات المتصفح.
          </p>

          <h3>بيانات الأسعار ومصادرها</h3>
          <p>
            بيانات الأسعار والمواد الفعالة تُجمَع من المصادر العامة المتاحة (كتالوج
            DwaPrices العام والتحديثات المنشورة من هيئة الدواء المصرية). نُحدّث قاعدة
            البيانات يوميًا ونراجعها، لكنها تظل مرجعًا إرشاديًا؛ السعر النهائي هو المعروض
            في الصيدلية.
          </p>

          <h3>التحليلات وملفات تعريف الارتباط</h3>
          <p>
            نستخدم خدمة <strong>Ahrefs Web Analytics</strong> لقياس عدد الزيارات
            والصفحات الأكثر استخدامًا بشكل مجمّع ومجهّل، دون إنشاء ملفات تعريف شخصية
            عنك. لا نستخدم ملفات تعريف ارتباط خاصة بنا للتتبع؛ التخزين المحلي في
            متصفحك يقتصر على تفضيلاتك (الوضع الليلي/النهاري، المفضلة، سجل البحث).
          </p>
          <p>
            قد تضع شبكات الإعلانات ملفات تعريف ارتباط أو تقرأ معرّفات جهاز لعرض
            إعلانات ملائمة وقياس أدائها، وفق سياسات كل شبكة. يمكنك التحكم في إعلانات
            Google المخصصة من{" "}
            <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">
              إعدادات إعلانات Google
            </a>
            {" "}أو حذف ملفات تعريف الارتباط من إعدادات متصفحك.
          </p>

          <h3>الإعلانات والشبكات الخارجية</h3>
          <p>
            قد يعرض الموقع إعلانات عبر شبكة Google AdSense أو شبكات إعلانية أخرى
            نفعّلها من لوحة التحكم. لا نبيع أو نشارك بيانات المستخدمين مع هذه الشبكات؛
            ما يُشارك هو ما تجمعه الشبكة نفسها من جهازك وفق سياساتها. عند إتاحة الإعلانات
            لمستخدمي المنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا نعتمد على
            رسالة الموافقة الرسمية الخاصة بمنصة الإعلانات (CMP) قبل تحميل الإعلانات
            المخصصة حيثما يلزم.
          </p>

          <h3>تطبيق الأندرويد وإعلانات AdMob / AppLovin</h3>
          <p>
            تطبيق MediSwitch للأندرويد (الحزمة com.mediswitch.app) لا يتطلب تسجيل حساب:
            المفضلة وسجل البحث والإعدادات تُحفظ محليًا على جهازك فقط. وعند تفعيل
            الإعلانات في التطبيق قد تُعرض عبر شبكة Google AdMob أو شبكة AppLovin MAX
            (حسب الشبكة المفعّلة في لوحة التحكم)، وقد تستخدم شبكة الإعلانات معرّف
            الإعلانات على الجهاز (Advertising ID) لعرض إعلانات ملائمة وقياس أدائها
            وفقًا لسياسات تلك الشبكة. يمكنك إعادة تعيين معرّف الإعلانات أو تعطيل
            الإعلانات المخصصة في أي وقت من إعدادات جهازك (الإعدادات ← Google ←
            الإعلانات).
          </p>

          <h3>الروابط الخارجية</h3>
          <p>
            تحتوي بعض الصفحات (مثل المقالات) على روابط لمصادر خارجية موثوقة؛ لا نتحكم
            في سياسات الخصوصية لتلك المواقع.
          </p>

          <h3>الأطفال</h3>
          <p>
            المحتوى موجّه لعامة المستخدمين والعاملين في المجال الصيدلي، ولا نجمع بيانات
            من أي فئة عمرية أصلًا كما هو موضح أعلاه.
          </p>

          <h3>تعديلات السياسة</h3>
          <p>
            قد نحدّث هذه السياسة عند الحاجة، وسيظهر تاريخ آخر تحديث في أعلى الصفحة.
          </p>

          <h3>التواصل</h3>
          <p>
            لأي استفسار حول الخصوصية:{" "}
            <a href="mailto:support@mediswitch.com">support@mediswitch.com</a>
          </p>
        </div>
      </article>
      <PageFooter />
    </>
  );
}
