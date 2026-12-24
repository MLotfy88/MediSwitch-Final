import AppHeader from "../../components/AppHeader";
import DosageCalculator from "../../components/DosageCalculator";
import { PageFooter, SectionHeader } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import { CalculatorIcon } from "../../components/Icons";

export const runtime = "edge";

export const metadata = {
  title: "حاسبة الجرعات — للأطفال والبالغين",
  description:
    "حاسبة جرعات إكلينيكية للأطفال والبالغين: أدخل تركيز الدواء والجرعة المطلوبة لتعرف الحجم بالمللي أو عدد الأقراص.",
  robots: { index: true },
};

export default function CalculatorPage() {
  return (
    <>
      <AppHeader />
      <div className="tool-page">
        <div style={{ paddingTop: 18, marginBottom: 14 }}>
          <SectionHeader
            icon={<CalculatorIcon size={21} />}
            tone="blue"
            title="حاسبة الجرعات"
            subtitle="Dosage Calculator — للأطفال والبالغين"
          />
        </div>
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
