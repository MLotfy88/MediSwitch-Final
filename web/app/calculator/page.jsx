import AppHeader from "../../components/AppHeader";
import DosageCalculator from "../../components/DosageCalculator";
import { PageFooter, SectionHeader } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import { CalculatorIcon } from "../../components/Icons";

export const runtime = "edge";

export const metadata = {
  title: "Dosage Calculator",
  description:
    "Clinical dosage calculator for children and adults: enter the medicine concentration and required dose to get the volume or number of tablets.",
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
            title="Dosage Calculator"
            subtitle="Calculate dosage for children and adults"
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
