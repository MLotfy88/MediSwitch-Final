import AppHeader from "../../components/AppHeader";
import InteractionChecker from "../../components/InteractionChecker";
import { PageFooter } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";

export const runtime = "edge";

export const metadata = {
  title: "فاحص التفاعلات الدوائية",
  description: "اختبر التفاعلات الدوائية بين عدة أدوية — قاعدة بيانات تفاعلات شاملة.",
  robots: { index: true },
};

export default function InteractionsPage() {
  return (
    <>
      <AppHeader />
      <main>
        <div className="section">
          <h2 className="section-title">⚠️ فاحص التفاعلات الدوائية</h2>
          <p style={{ fontSize: 13, color: "var(--muted-foreground)" }}>
            أضف الأدوية التي يتناولها المريض (اثنان أو أكثر) لعرض التفاعلات المسجلة بينها.
          </p>
        </div>
        <InteractionChecker />
        <AdSlot placement="drugDetailsBottom" />
        <PageFooter />
      </main>
    </>
  );
}
