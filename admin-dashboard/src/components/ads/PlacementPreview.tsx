import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/**
 * Visual mock-ups for every ad placement key, in the spirit of AdSense's
 * placement previews: a miniature device frame (browser for web placements,
 * phone for app placements) with a simplified page layout and the ad slot
 * highlighted exactly where it renders.
 *
 * Pure CSS/JSX — no external images — so it works offline and stays sharp.
 */

interface PreviewProps {
  className?: string;
}

// ---------- shared bits -------------------------------------------------------

function AdBox({ label = "إعلان", className }: { label?: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-0.5 rounded-md border-2 border-dashed border-amber-500/70 bg-amber-500/10 text-amber-600 dark:text-amber-400",
        className,
      )}
    >
      <span className="text-[9px] font-bold tracking-wider">{label}</span>
    </div>
  );
}

function Skel({ className }: { className?: string }) {
  return <div className={cn("rounded bg-muted-foreground/15", className)} />;
}

function BrowserFrame({ children, url }: { children: React.ReactNode; url: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background shadow-sm">
      <div className="flex items-center gap-1.5 border-b border-border bg-muted/60 px-2 py-1.5">
        <span className="h-2 w-2 rounded-full bg-red-400/80" />
        <span className="h-2 w-2 rounded-full bg-yellow-400/80" />
        <span className="h-2 w-2 rounded-full bg-green-400/80" />
        <span className="ml-2 flex-1 truncate rounded bg-background px-2 py-0.5 text-[8px] text-muted-foreground" dir="ltr">
          {url}
        </span>
      </div>
      <div className="space-y-1.5 p-2">{children}</div>
    </div>
  );
}

function PhoneFrame({ children, screen = "الرئيسية" }: { children: React.ReactNode; screen?: string }) {
  return (
    <div className="mx-auto w-[130px] overflow-hidden rounded-xl border-2 border-border bg-background shadow-sm">
      <div className="flex items-center justify-between border-b border-border bg-muted/60 px-2 py-1">
        <span className="text-[8px] font-bold text-foreground">MediSwitch</span>
        <span className="text-[7px] text-muted-foreground">{screen}</span>
      </div>
      <div className="space-y-1.5 p-1.5">{children}</div>
      <div className="flex items-center justify-around border-t border-border bg-muted/60 px-1 py-1">
        {["⌂", "🔍", "🕘", "♥", "👤"].map((c, i) => (
          <span key={i} className="text-[7px] text-muted-foreground">
            {c}
          </span>
        ))}
      </div>
    </div>
  );
}

function SiteHeader() {
  return (
    <div className="flex items-center justify-between rounded bg-muted/40 px-1.5 py-1">
      <Skel className="h-2 w-10" />
      <div className="flex gap-1">
        <Skel className="h-2 w-6" />
        <Skel className="h-2 w-6" />
        <Skel className="h-2 w-6" />
      </div>
    </div>
  );
}

function SearchBar() {
  return <Skel className="h-3.5 w-full rounded-full" />;
}

function Cards({ count = 3, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("space-y-1", className)}>
      {Array.from({ length: count }).map((_, i) => (
        <Skel key={i} className="h-4 w-full" />
      ))}
    </div>
  );
}

// ---------- web placements -----------------------------------------------------

function WebHome({ top, bottom }: { top?: boolean; bottom?: boolean }) {
  return (
    <BrowserFrame url="mediswitch-web.pages.dev">
      <SiteHeader />
      {top ? <AdBox className="h-7 w-full" /> : <SearchBar />}
      <Skel className="h-2 w-3/4" />
      <div className="grid grid-cols-3 gap-1">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skel key={i} className="h-6" />
        ))}
      </div>
      {bottom ? <AdBox className="h-7 w-full" /> : null}
    </BrowserFrame>
  );
}

function WebSearch({ top, bottom }: { top?: boolean; bottom?: boolean }) {
  return (
    <BrowserFrame url="/search?q=...">
      <SiteHeader />
      <SearchBar />
      {top ? <AdBox className="h-6 w-full" /> : null}
      <Cards count={4} />
      {bottom ? <AdBox className="h-6 w-full" /> : null}
    </BrowserFrame>
  );
}

function WebDrug({ top, bottom }: { top?: boolean; bottom?: boolean }) {
  return (
    <BrowserFrame url="/drug/1234">
      <SiteHeader />
      {top ? <AdBox className="h-6 w-full" /> : null}
      <div className="flex gap-1.5">
        <Skel className="h-10 w-16" />
        <div className="flex-1 space-y-1 pt-1">
          <Skel className="h-2 w-3/4" />
          <Skel className="h-2 w-1/2" />
          <Skel className="h-2 w-2/3" />
        </div>
      </div>
      <Cards count={2} />
      {bottom ? <AdBox className="h-6 w-full" /> : null}
    </BrowserFrame>
  );
}

function WebArticle({ kind }: { kind: "blog" | "faq" }) {
  return (
    <BrowserFrame url={kind === "blog" ? "/blog/slug" : "/faq/slug"}>
      <SiteHeader />
      <Skel className="h-2.5 w-5/6" />
      <div className="space-y-1">
        <Skel className="h-1.5 w-full" />
        <Skel className="h-1.5 w-full" />
        <Skel className="h-1.5 w-11/12" />
        <Skel className="h-1.5 w-full" />
        <Skel className="h-1.5 w-4/5" />
      </div>
      <AdBox className="h-7 w-full" />
      <div className="space-y-1">
        <Skel className="h-1.5 w-full" />
        <Skel className="h-1.5 w-2/3" />
      </div>
    </BrowserFrame>
  );
}

function WebTool({ tool, bottom }: { tool: "التفاعلات" | "الحاسبة"; bottom?: boolean }) {
  const url = tool === "التفاعلات" ? "/interactions" : "/calculator";
  return (
    <BrowserFrame url={url}>
      <SiteHeader />
      <Skel className="h-2.5 w-2/3" />
      <div className="grid grid-cols-2 gap-1">
        <Skel className="h-5" />
        <Skel className="h-5" />
      </div>
      <Skel className="h-5 w-full" />
      <Cards count={2} />
      {bottom ? <AdBox className="h-7 w-full" /> : null}
    </BrowserFrame>
  );
}

function WebAutoAds() {
  return (
    <BrowserFrame url="كل صفحات الموقع">
      <SiteHeader />
      <SearchBar />
      <div className="relative">
        <Cards count={4} />
        <span className="absolute inset-x-0 top-6 flex justify-center">
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[8px] font-bold text-amber-600 dark:text-amber-400">
            مواضع تلقائية يحددها AdSense
          </span>
        </span>
      </div>
      <AdBox className="h-6 w-full" label="Auto" />
    </BrowserFrame>
  );
}

// ---------- app placements ------------------------------------------------------

function AppHome({ top, mid, bottom }: { top?: boolean; mid?: boolean; bottom?: boolean }) {
  return (
    <PhoneFrame screen="الرئيسية">
      {top ? <AdBox className="h-6 w-full" /> : <SearchBar />}
      <div className="grid grid-cols-3 gap-1">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skel key={i} className="h-4" />
        ))}
      </div>
      {mid ? <AdBox className="h-5 w-full" /> : null}
      <Cards count={bottom ? 2 : 3} />
      {bottom ? <AdBox className="h-6 w-full" /> : null}
    </PhoneFrame>
  );
}

function AppSearch({ top, bottom }: { top?: boolean; bottom?: boolean }) {
  return (
    <PhoneFrame screen="البحث">
      <SearchBar />
      {top ? <AdBox className="h-5 w-full" /> : null}
      <Cards count={bottom ? 2 : 3} />
      {bottom ? <AdBox className="h-5 w-full" /> : null}
    </PhoneFrame>
  );
}

function AppDrug({ top, bottom }: { top?: boolean; bottom?: boolean }) {
  return (
    <PhoneFrame screen="الدواء">
      {top ? <AdBox className="h-5 w-full" /> : <Skel className="h-5 w-full" />}
      <Skel className="h-2 w-2/3" />
      <Skel className="h-2 w-1/2" />
      <Cards count={bottom ? 2 : 3} />
      {bottom ? <AdBox className="h-5 w-full" /> : null}
    </PhoneFrame>
  );
}

function AppBetween({ kind }: { kind: "search" | "alternatives" }) {
  return (
    <PhoneFrame screen={kind === "search" ? "نتائج البحث" : "البدائل"}>
      <Skel className="h-2 w-2/3" />
      <Skel className="h-4 w-full" />
      <AdBox className="h-4 w-full" />
      <Skel className="h-4 w-full" />
      <Skel className="h-4 w-full" />
    </PhoneFrame>
  );
}

function AppOtherBottom() {
  return (
    <PhoneFrame screen="متنوعة">
      <Skel className="h-2 w-1/2" />
      <Cards count={4} />
      <AdBox className="h-5 w-full" />
    </PhoneFrame>
  );
}

function AppInterstitial() {
  return (
    <PhoneFrame screen="بين الشاشات">
      <div className="relative flex h-24 flex-col items-center justify-center gap-1">
        <span className="text-[8px] font-bold text-amber-600 dark:text-amber-400">إعلان بيني ملء الشاشة</span>
        <AdBox className="h-12 w-5/6" label="" />
        <span className="absolute right-1 top-0 rounded border border-border bg-background px-1 text-[7px] text-muted-foreground">
          إغلاق ✕ بعد العد
        </span>
      </div>
    </PhoneFrame>
  );
}

function AppRewarded() {
  return (
    <PhoneFrame screen="مكافأة">
      <div className="flex h-24 flex-col items-center justify-center gap-1">
        <AdBox className="h-12 w-5/6" label="فيديو بمكافأة" />
        <span className="text-[7px] text-muted-foreground">شاهد حتى النهاية للحصول على ميزة</span>
      </div>
    </PhoneFrame>
  );
}

// ---------- registry -------------------------------------------------------------

export const PLACEMENT_PREVIEWS: Record<string, (props: PreviewProps) => ReactNode> = {
  // ---- web ----
  web_auto_ads: () => <WebAutoAds />,
  web_home_top: () => <WebHome top />,
  web_home_bottom: () => <WebHome bottom />,
  web_drug_top: () => <WebDrug top />,
  web_drug_bottom: () => <WebDrug bottom />,
  web_search_top: () => <WebSearch top />,
  web_search_bottom: () => <WebSearch bottom />,
  web_blog_article: () => <WebArticle kind="blog" />,
  web_faq_article: () => <WebArticle kind="faq" />,
  web_interactions_bottom: () => <WebTool tool="التفاعلات" bottom />,
  web_calculator_bottom: () => <WebTool tool="الحاسبة" bottom />,
  // ---- app ----
  app_home_top: () => <AppHome top />,
  app_home_mid: () => <AppHome mid />,
  app_home_bottom: () => <AppHome bottom />,
  app_search_top: () => <AppSearch top />,
  app_search_bottom: () => <AppSearch bottom />,
  app_drug_details_top: () => <AppDrug top />,
  app_drug_details_bottom: () => <AppDrug bottom />,
  app_between_search_results: () => <AppBetween kind="search" />,
  app_between_alternatives: () => <AppBetween kind="alternatives" />,
  app_other_bottom: () => <AppOtherBottom />,
  app_interstitial: () => <AppInterstitial />,
  app_rewarded: () => <AppRewarded />,
};

/** Fallback for keys without a dedicated mock-up. */
export function PlacementPreview({ placementKey, surface, className }: { placementKey: string; surface: string; className?: string }) {
  const Cmp = PLACEMENT_PREVIEWS[placementKey];
  if (Cmp) {
    return (
      <div className={className}>
        <Cmp />
      </div>
    );
  }
  // Generic fallback
  return (
    <div className={className}>
      {surface === "app" ? (
        <PhoneFrame screen="إعلان">
          <AdBox className="h-8 w-full" />
          <Cards count={2} />
        </PhoneFrame>
      ) : (
        <BrowserFrame url="mediswitch-web.pages.dev">
          <SiteHeader />
          <AdBox className="h-8 w-full" />
          <Cards count={2} />
        </BrowserFrame>
      )}
    </div>
  );
}
