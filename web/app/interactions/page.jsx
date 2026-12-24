import AppHeader from "../../components/AppHeader";
import InteractionChecker from "../../components/InteractionChecker";
import { PageFooter, SectionHeader } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import { CompareIcon } from "../../components/Icons";

export const runtime = "edge";

export const metadata = {
  title: "فاحص التفاعلات الدوائية",
  description:
    "افحص التفاعلات الدوائية بين أكثر من دواء عبر قاعدة بيانات تفاعلات شاملة: الخطورة، التأثير، والأدوية المرتبطة.",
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
            title="فاحص التفاعلات الدوائية"
            subtitle="Interaction Checker — بين أدوية المريض"
          />
        </div>
        <p
          className="tool-intro"
          style={{ padding: "0 16px 12px", fontSize: 12.5, color: "var(--muted-foreground)", lineHeight: 1.65, fontFamily: "Cairo, sans-serif" }}
        >
          أضف الأدوية التي يتناولها المريض (اثنان أو أكثر) لعرض التفاعلات المسجلة بين
          مادتها الفعالة، مع تمييز التفاعلات بين الأدوية المختارة نفسها.
        </p>
        <AdSlot placement="toolTop" />
        <InteractionChecker />
        <AdSlot placement="toolBottom" />
      </div>
      <PageFooter />
    </>
  );
}
