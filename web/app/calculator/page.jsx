import AppHeader from "../../components/AppHeader";
import DosageCalculator from "../../components/DosageCalculator";
import { PageFooter } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import { CalculatorIcon, CheckIcon } from "../../components/Icons";
import { SITE_URL } from "../../lib/site";

export const runtime = "edge";

export const metadata = {
  title: "حاسبة الجرعات — للأطفال والبالغين",
  description:
    "حاسبة جرعات إكلينيكية للأطفال والبالغين: أدخل تركيز الدواء والجرعة المطلوبة لتعرف الحجم بالمللي أو عدد الأقراص.",
  alternates: { canonical: `${SITE_URL}/calculator` },
  robots: { index: true },
};

export default function CalculatorPage() {
  return (
    <>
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
        <AdSlot placement="toolBottom" />
      </div>
      <PageFooter />
    </>
  );
}
