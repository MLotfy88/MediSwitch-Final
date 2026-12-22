import AppHeader from "../../components/AppHeader";
import DosageCalculator from "../../components/DosageCalculator";
import { PageFooter } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";

export const runtime = "edge";

export const metadata = {
  title: "حاسبة الجرعات الإكلينيكية",
  description:
    "حاسبة جرعات للأطفال والكبار: أدخل تركيز الدواء والجرعة المطلوبة واحسب الحجم أو عدد الأقراص.",
  robots: { index: true },
};

export default function CalculatorPage() {
  return (
    <>
      <AppHeader />
      <main style={{ paddingBottom: 10 }}>
        <div className="section">
          <h2 className="section-title">🧮 حاسبة الجرعات الإكلينيكية</h2>
        </div>
        <div style={{ padding: "0 16px" }}>
          <DosageCalculator />
        </div>
        <AdSlot placement="drugDetailsBottom" />
        <PageFooter />
      </main>
    </>
  );
}
