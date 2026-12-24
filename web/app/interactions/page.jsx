import AppHeader from "../../components/AppHeader";
import InteractionChecker from "../../components/InteractionChecker";
import { PageFooter, SectionHeader } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import { CompareIcon } from "../../components/Icons";

export const runtime = "edge";

export const metadata = {
  title: "Drug Interaction Checker",
  description:
    "Check drug interactions between multiple medicines using a comprehensive interactions database.",
  robots: { index: true },
};

export default function InteractionsPage() {
  return (
    <>
      <AppHeader />
      <div className="tool-page">
        <div style={{ paddingTop: 18, marginBottom: 14 }}>
          <SectionHeader
            icon={<CompareIcon size={21} />}
            tone="amber"
            title="Interactions"
            subtitle="Check conflicts between medicines"
          />
        </div>
        <p
          className="tool-intro"
          style={{ padding: "0 16px 12px", fontSize: 12.5, color: "var(--muted-foreground)", lineHeight: 1.65 }}
        >
          Add the medicines a patient takes (two or more) to see the recorded interactions
          between their active ingredients.
        </p>
        <AdSlot placement="toolTop" />
        <InteractionChecker />
        <AdSlot placement="toolBottom" />
      </div>
      <PageFooter />
    </>
  );
}
