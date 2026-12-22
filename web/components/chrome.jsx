import Link from "next/link";
import AppHeader from "./AppHeader";
import { ClockIcon, FireIcon } from "./Icons";

export { AppHeader };

export function HomeHeader() {
  return <AppHeader />;
}

export function SearchBar({ defaultValue = "", autoFocus = false }) {
  return (
    <div className="search-bar">
      <form action="/search" role="search">
        <input
          type="search"
          name="q"
          defaultValue={defaultValue}
          placeholder="ابحث باسم الدواء بالعربي أو الإنجليزي…"
          aria-label="ابحث عن دواء"
          autoFocus={autoFocus}
        />
        <button type="submit">بحث</button>
      </form>
    </div>
  );
}

export function SectionTitle({ icon, children }) {
  return (
    <h2 className="section-title">
      {icon}
      {children}
    </h2>
  );
}

export function RecentTitle() {
  return (
    <SectionTitle icon={<ClockIcon />}>آخر تحديثات الأسعار</SectionTitle>
  );
}

export function PopularTitle() {
  return <SectionTitle icon={<FireIcon />}>الأكثر استخدامًا</SectionTitle>;
}

export function PageFooter() {
  return (
    <>
      <div className="disclaimer">
        ⚕️ المعلومات للتعريف والمرجعية فقط ولا تُغني عن استشارة الطبيب أو الصيدلي. الأسعار
        استرشادية ومصدرها قاعدة بيانات عامة تتجدد باستمرار.
      </div>
      <div className="page-footer">
        MediSwitch © {new Date().getFullYear()} —{" "}
        <Link href="/blog" style={{ color: "var(--primary)" }}>
          المدونة الطبية
        </Link>
      </div>
    </>
  );
}
