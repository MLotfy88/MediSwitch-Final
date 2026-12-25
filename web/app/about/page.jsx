import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import { PageFooter } from "../../components/chrome";
import { SITE_URL } from "../../lib/site";

export const runtime = "edge";

export const metadata = {
  title: "من نحن — MediSwitch",
  description:
    "MediSwitch منصة مجانية لأسعار الأدوية في مصر: بحث سريع، بدائل أرخص، تفاعلات دوائية، حاسبة جرعات، ومدونة طبية — تتحدث يوميًا.",
  alternates: { canonical: `${SITE_URL}/about` },
};

export default function AboutPage() {
  return (
    <>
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
