import Link from "next/link";
import AppHeader from "./AppHeader";
import { SearchIcon, SlidersIcon, GridIcon, ChevronRightIcon } from "./Icons";

export { AppHeader };

export function SearchBar({ defaultValue = "", autoFocus = false }) {
  return (
    <form className="search-card" action="/search" role="search">
      <SearchIcon size={23} />
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder="Search for a medicine..."
        aria-label="Search for a medicine"
        autoComplete="off"
        enterKeyHint="search"
        autoFocus={autoFocus}
      />
      <Link href="/search" className="search-filter-btn" aria-label="Browse categories" title="Browse categories">
        <SlidersIcon size={20} />
      </Link>
    </form>
  );
}

export function SectionHeader({
  icon,
  tone = "blue",
  title,
  subtitle,
  actionHref,
  actionLabel = "See all",
  titleAs: TitleTag = "h2",
  titleId,
}) {
  return (
    <div className="section-head">
      <span className={`icon-tile tone-${tone}`}>{icon}</span>
      <div className="titles">
        <TitleTag id={titleId}>{title}</TitleTag>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {actionHref ? (
        <Link href={actionHref} className="see-all">
          {actionLabel}
          <ChevronRightIcon size={16} />
        </Link>
      ) : null}
    </div>
  );
}

export function GridDivider() {
  return (
    <div className="grid-divider" aria-hidden="true">
      <GridIcon size={16} />
    </div>
  );
}

export function PageFooter() {
  return (
    <>
      <div className="disclaimer">
        For informational reference only. Prices are indicative and sourced from the public
        DwaPrices catalog, updated continuously. Always consult your doctor or pharmacist.
      </div>
      <footer className="page-footer">
        <div className="footer-links">
          <Link href="/drugs">دليل الأدوية</Link>
          <Link href="/blog">المدونة</Link>
          <Link href="/blog/archive">أرشيف المقالات</Link>
          <Link href="/faq">الأسئلة الشائعة</Link>
          <Link href="/faq/archive">أرشيف الأسئلة</Link>
          <Link href="/calculator">الحاسبة</Link>
          <Link href="/interactions">التفاعلات</Link>
          <Link href="/about">من نحن</Link>
          <Link href="/contact">اتصل بنا</Link>
          <Link href="/privacy">الخصوصية</Link>
          <Link href="/terms">شروط الاستخدام</Link>
          <Link href="/disclaimer">إخلاء المسؤولية</Link>
          <Link href="/editorial-policy">سياسة المحتوى</Link>
        </div>
        <div>MediSwitch © {new Date().getFullYear()}</div>
      </footer>
    </>
  );
}
