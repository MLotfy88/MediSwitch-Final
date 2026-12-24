import AppHeader from "../../components/AppHeader";
import { PageFooter } from "../../components/chrome";
import { SITE_URL } from "../../lib/site";

export const runtime = "edge";

export const metadata = {
  title: "اتصل بنا — MediSwitch",
  description:
    "تواصل مع فريق MediSwitch: الإبلاغ عن خطأ في سعر أو بيانات دواء، اقتراحات، أو استفسارات عامة.",
  alternates: { canonical: `${SITE_URL}/contact` },
};

export default function ContactPage() {
  return (
    <>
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
