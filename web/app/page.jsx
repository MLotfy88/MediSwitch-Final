import Link from "next/link";
import { getHomeData } from "../lib/data";
import { formatCount, formatPrice, SITE_URL } from "../lib/site";
import { categoryVisual } from "../lib/catalog";
import { pageOpenGraph, pageTwitter } from "../lib/seo";
import AppHeader from "../components/AppHeader";
import JsonLd from "../components/JsonLd";
import { SearchBar, SectionHeader, GridDivider, PageFooter } from "../components/chrome";
import DrugCard from "../components/DrugCard";
import Marquee from "../components/Marquee";
import AdSlot from "../components/AdSlot";
import {
  CategoryIcon,
  TrendingUpIcon,
  CompareIcon,
  CalculatorIcon,
  GridIcon,
  AlertTriangleIcon,
  SkullIcon,
  AppleIcon,
  SparklesIcon,
  BookOpenIcon,
  SearchIcon,
} from "../components/Icons";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export const metadata = {
  title: "أسعار الأدوية في مصر 2026 — دليل الأدوية المصرية وبدائل الدواء",
  description:
    "اعرف سعر الدواء في مصر اليوم: أكثر من 27,000 دواء في قاعدة بيانات الأدوية المصرية مع البدائل الأرخص بنفس المادة الفعالة، السعر القديم والجديد، حاسبة الجرعات وفاحص التفاعلات الدوائية.",
  keywords: [
    "أسعار الأدوية في مصر",
    "اسعار الادوية اليوم في مصر",
    "سعر الدواء في مصر",
    "سعر دواء في مصر",
    "دليل الأدوية المصرية",
    "قاعدة بيانات الأدوية المصرية",
    "هيئة الدواء المصرية",
    "بدائل الدواء",
    "بديل الدواء",
    "بدائل الأدوية مصر",
    "معرفة سعر الدواء",
    "سعر الدواء اليوم",
    "أسعار الأدوية المصرية 2026",
  ],
  alternates: { canonical: `${SITE_URL}/` },
  openGraph: pageOpenGraph({
    title: "أسعار الأدوية في مصر 2026 — دليل الأدوية المصرية وبدائل الدواء",
    description:
      "ابحث عن سعر أي دواء في مصر اليوم وقارن البدائل الأرخص بنفس المادة الفعالة — قاعدة بيانات تتجدد يوميًا.",
    path: "/",
  }),
  twitter: pageTwitter({
    title: "أسعار الأدوية في مصر — دليل الأدوية المصرية وبدائل الدواء",
    description:
      "ابحث عن سعر أي دواء في مصر اليوم وقارن البدائل الأرخص بنفس المادة الفعالة.",
  }),
};

export default async function HomePage() {
  const data = await getHomeData();
  const { todayUpdates, totalDrugs, recent, popular, categories, highRisk, food, lastUpdate } =
    data;
  const topPopular = (Array.isArray(popular) ? popular : []).slice(0, 10);

  const popularJsonLd = topPopular.length
    ? {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "الأكثر بحثًا من الأدوية في مصر",
        itemListElement: topPopular.map((drug, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: `${SITE_URL}/drug/${drug.id}`,
          name: drug.arabic_name || drug.trade_name,
        })),
      }
    : null;

  return (
    <>
      {popularJsonLd ? <JsonLd data={popularJsonLd} /> : null}
      <AppHeader lastUpdate={lastUpdate} todayUpdates={todayUpdates} />

      <section className="seo-intro" dir="rtl" lang="ar">
        <h1>أسعار الأدوية في مصر اليوم — دليل الأدوية المصرية وبدائل الدواء</h1>
        <p>
          ابحث عن <strong>سعر الدواء في مصر</strong> بالاسم التجاري أو العربي أو المادة
          الفعالة، وقارن <strong>أسعار الأدوية المصرية</strong> اليوم بالسعر القديم. تعرض
          المنصة <strong>بدائل الدواء</strong> الأرخص بنفس المادة الفعالة من{" "}
          <strong>قاعدة بيانات الأدوية المصرية</strong> التي تضم أكثر من{" "}
          {formatCount(totalDrugs)} دواء وتتجدد يوميًا، مع حاسبة الجرعات وفاحص التفاعلات
          الدوائية.
        </p>
        <p>
          استخدم البحث لمعرفة سعر دواء بالاسم التجاري أو المادة الفعالة، أو تصفح{" "}
          <Link href="/drugs">دليل الأدوية</Link> مرتبًا بالحروف، واكتشف{" "}
          <strong>بديل الدواء</strong> الأرخص، مع تحديث مستمر لأسعار الأدوية المصرية
          استنادًا إلى منشورات <strong>هيئة الدواء المصرية</strong> وOpenFDA.
        </p>
        {topPopular.length ? (
          <div className="seo-popular" aria-label="الأكثر بحثًا في مصر">
            <span className="seo-popular-label">الأكثر بحثًا في مصر:</span>
            {topPopular.map((drug) => (
              <Link key={drug.id} href={`/drug/${drug.id}`} className="seo-popular-chip">
                سعر {drug.arabic_name || drug.trade_name}
                <span>{formatPrice(drug.price)} جنيه</span>
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      <SearchBar />

      <Link href="/search" className="updates-banner" aria-label="Today's updates">
        <span className="label">
          <TrendingUpIcon size={20} />
          Today&apos;s Updates
        </span>
        <span className="pill">+{formatCount(todayUpdates)} drugs</span>
      </Link>

      <AdSlot placement="homeTop" />

      <div className="tools-grid">
        <Link href="/interactions" className="tool-card tool-orange">
          <span className="tile">
            <CompareIcon size={22} />
          </span>
          <div className="title">Interactions</div>
          <div className="sub">Check conflicts</div>
        </Link>
        <Link href="/calculator" className="tool-card tool-blue">
          <span className="tile">
            <CalculatorIcon size={22} />
          </span>
          <div className="title">Calculator</div>
          <div className="sub">Calculate dosage</div>
        </Link>
        <Link href="/blog" className="tool-card tool-green">
          <span className="tile">
            <BookOpenIcon size={22} />
          </span>
          <div className="title">Medical Blog</div>
          <div className="sub">Guides &amp; tips</div>
        </Link>
        <Link href="/drugs" className="tool-card tool-teal">
          <span className="tile">
            <SearchIcon size={22} />
          </span>
          <div className="title">Browse All</div>
          <div className="sub">{formatCount(totalDrugs)} medicines</div>
        </Link>
      </div>

      {categories.length ? (
        <section aria-label="Medical Categories" className="home-section">
          <SectionHeader
            icon={<GridIcon size={21} />}
            tone="blue"
            title="Medical Categories"
            subtitle="Browse by category"
          />
          <Marquee
            label="Medical categories"
            items={categories}
            duration={44}
            delay={0}
            renderItem={(cat, _index, isDuplicate) => {
              const v = categoryVisual(cat.id);
              return (
                <Link
                  key={`${cat.id}-${isDuplicate ? "d" : "o"}`}
                  href={`/search?category=${encodeURIComponent(cat.id)}`}
                  className="cat-card"
                  tabIndex={isDuplicate ? -1 : undefined}
                  style={{ background: v.bg, borderColor: v.border }}
                >
                  <span className="cat-tile" style={{ background: v.tile, color: v.main }}>
                    <CategoryIcon name={v.icon} size={21} />
                  </span>
                  <span className="cat-name">{cat.short_name || cat.name}</span>
                  <span className="cat-count">{formatCount(cat.count)} drugs</span>
                </Link>
              );
            }}
          />
        </section>
      ) : null}

      <AdSlot placement="homeMid" />

      <GridDivider />

      {highRisk.length ? (
        <section aria-label="High Risk Ingredients" className="home-section">
          <SectionHeader
            icon={<AlertTriangleIcon size={20} />}
            tone="red"
            title="High Risk Ingredients"
            subtitle="Drugs with known interactions"
            actionHref="/interactions"
          />
          <Marquee
            label="High risk ingredients"
            items={highRisk}
            duration={54}
            delay={17}
            renderItem={(item, _index, isDuplicate) => (
              <Link
                key={`${item.name}-${isDuplicate ? "d" : "o"}`}
                href={`/search?q=${encodeURIComponent(item.name)}`}
                className="risk-card risk-red"
                tabIndex={isDuplicate ? -1 : undefined}
              >
                <span className="risk-tile">
                  <SkullIcon size={21} />
                </span>
                <span className="risk-name">{item.name}</span>
                <span className="risk-sub">Active Ingredient</span>
                <span className="risk-pill">
                  <AlertTriangleIcon size={11} />
                  <span>{formatCount(item.count)} interactions</span>
                </span>
              </Link>
            )}
          />
        </section>
      ) : null}

      {food.length ? (
        <section aria-label="Food Interactions" className="home-section">
          <SectionHeader
            icon={<AppleIcon size={20} />}
            tone="amber"
            title="Food Interactions"
            subtitle="Drugs requiring dietary caution"
            actionHref="/interactions"
          />
          <Marquee
            label="Food interactions"
            items={food}
            duration={60}
            delay={34}
            renderItem={(item, _index, isDuplicate) => (
              <Link
                key={`${item.name}-${isDuplicate ? "d" : "o"}`}
                href={`/search?q=${encodeURIComponent(item.name)}`}
                className="risk-card risk-amber"
                tabIndex={isDuplicate ? -1 : undefined}
              >
                <span className="risk-tile">
                  <AlertTriangleIcon size={21} />
                </span>
                <span className="risk-name">{item.name}</span>
                <span className="risk-sub">Interacts w/ Food</span>
                <span className="risk-pill">
                  <AlertTriangleIcon size={11} />
                  <span>{formatCount(item.count)} interactions</span>
                </span>
              </Link>
            )}
          />
        </section>
      ) : null}

      {recent.length ? (
        <section aria-label="Recently Added" className="home-section">
          <SectionHeader
            icon={<SparklesIcon size={20} />}
            tone="green"
            title="Recently Added"
            subtitle="New drugs this week"
          />
          <Marquee
            label="Recently added drugs"
            className="recent-marquee"
            items={recent}
            duration={66}
            delay={51}
            renderItem={(drug, _index, isDuplicate) => (
              <DrugCard key={`${drug.id}-${isDuplicate ? "d" : "o"}`} drug={drug} />
            )}
          />
        </section>
      ) : null}

      <AdSlot placement="homeBottom" />

      <div
        style={{
          textAlign: "center",
          fontSize: 11.5,
          color: "var(--muted-foreground)",
          marginTop: 14,
        }}
      >
        {formatCount(totalDrugs)} medicines indexed • prices in EGP
      </div>

      <PageFooter />
    </>
  );
}
