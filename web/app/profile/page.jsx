import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import ThemeToggle from "../../components/ThemeToggle";
import { PageFooter } from "../../components/chrome";
import {
  CalculatorIcon,
  CompareIcon,
  BookOpenIcon,
  MoonIcon,
  InfoIcon,
  ChevronRightIcon,
} from "../../components/Icons";

export const runtime = "edge";

export const metadata = {
  title: "Profile & Settings",
  description: "أدوات MediSwitch وإعدادات العرض والوضع الليلي والنهاري.",
  robots: { index: false, follow: true },
};

export default function ProfilePage() {
  return (
    <>
      <AppHeader />
      <div className="narrow-page">
        <div className="page-title-block">
          <h1>Profile</h1>
          <p>Tools, settings and about MediSwitch</p>
        </div>

        <div className="profile-card">
          <span className="profile-avatar">
            <img src="/icon-512.png" alt="" width="52" height="52" />
          </span>
          <div>
            <div className="p-title">MediSwitch</div>
            <div className="p-sub">Egypt medicine prices &amp; alternatives — free app &amp; web</div>
          </div>
        </div>

        <div className="section-head" style={{ marginBottom: 9 }}>
          <div className="titles">
            <h2 style={{ fontSize: 14, color: "var(--muted-foreground)", fontWeight: 600 }}>Tools</h2>
          </div>
        </div>
        <div className="menu-list">
          <Link href="/calculator" className="menu-item">
            <span className="menu-icon tone-blue">
              <CalculatorIcon size={18} />
            </span>
            <span className="menu-text">
              <span className="menu-title">Dosage Calculator</span>
              <span className="menu-sub">Calculate dosage for children and adults</span>
            </span>
            <span className="chev">
              <ChevronRightIcon size={17} />
            </span>
          </Link>
          <Link href="/interactions" className="menu-item">
            <span className="menu-icon tone-amber">
              <CompareIcon size={18} />
            </span>
            <span className="menu-text">
              <span className="menu-title">Interaction Checker</span>
              <span className="menu-sub">Check conflicts between medicines</span>
            </span>
            <span className="chev">
              <ChevronRightIcon size={17} />
            </span>
          </Link>
          <Link href="/blog" className="menu-item">
            <span className="menu-icon tone-green">
              <BookOpenIcon size={18} />
            </span>
            <span className="menu-text">
              <span className="menu-title">Medical Blog</span>
              <span className="menu-sub">Practical guides on alternatives and prices</span>
            </span>
            <span className="chev">
              <ChevronRightIcon size={17} />
            </span>
          </Link>
        </div>

        <div className="section-head" style={{ marginBottom: 9 }}>
          <div className="titles">
            <h2 style={{ fontSize: 14, color: "var(--muted-foreground)", fontWeight: 600 }}>Settings</h2>
          </div>
        </div>
        <div className="menu-list">
          <div className="menu-item" style={{ cursor: "default" }}>
            <span className="menu-icon tone-blue">
              <MoonIcon size={18} />
            </span>
            <span className="menu-text">
              <span className="menu-title">Appearance</span>
              <span className="menu-sub">Switch between dark and light mode</span>
            </span>
            <ThemeToggle />
          </div>
        </div>

        <div className="section-head" style={{ marginBottom: 9 }}>
          <div className="titles">
            <h2 style={{ fontSize: 14, color: "var(--muted-foreground)", fontWeight: 600 }}>About</h2>
          </div>
        </div>
        <div className="prose-box profile-about">
          <h3 style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <InfoIcon size={15} />
            About MediSwitch
          </h3>
          <p>
            MediSwitch indexes medicine prices in Egypt from the public DwaPrices catalog and
            enriches them with active ingredients, alternatives, and interaction data. Every
            record is checked continuously so prices, old prices, and last-update dates stay
            accurate. Free to use on the app and the web.
          </p>
        </div>

        <div className="disclaimer">
          Prices are indicative and for reference only. Always confirm the price at your pharmacy
          and consult your doctor or pharmacist before switching or taking any medicine.
        </div>
      </div>

      <PageFooter />
    </>
  );
}
