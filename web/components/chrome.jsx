import Link from "next/link";

export function Header() {
  return (
    <header className="site-header">
      <div className="inner">
        <Link href="/" className="logo">
          Medi<span>Switch</span>
        </Link>
        <form action="/search" className="search-form" role="search">
          <input
            type="search"
            name="q"
            placeholder="ابحث باسم الدواء بالعربي أو الإنجليزي…"
            aria-label="ابحث عن دواء"
          />
          <button type="submit">بحث</button>
        </form>
        <nav className="site-nav">
          <Link href="/blog">المدونة الطبية</Link>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "18px", justifyContent: "space-between" }}>
          <div>
            <div className="logo" style={{ fontSize: 16 }}>
              Medi<span>Switch</span>
            </div>
            <div>قاعدة بيانات أسعار الأدوية في مصر — تتجدد يوميًا.</div>
          </div>
          <div>
            <Link href="/blog">المدونة الطبية</Link> · <Link href="/">الرئيسية</Link>
          </div>
        </div>
        <div className="disclaimer">
          ⚕️ تنبيه: المعلومات المعروضة للتعريف والمرجعية فقط ولا تُغني عن استشارة الطبيب أو
          الصيدلي. الأسعار استرشادية ومصدرها قاعدة بيانات عامة تتجدد باستمرار.
        </div>
        <div style={{ marginTop: 10 }}>
          © {new Date().getFullYear()} MediSwitch
        </div>
      </div>
    </footer>
  );
}
