import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatCard } from "@/components/ui/StatCard";
import { api, API_BASE_URL } from "@/lib/api";
import { AlertTriangle, Clock, Flame, Search, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";

interface MissedSearch {
  query: string;
  count: number;
  last_searched_at?: number;
  last_seen_at?: number;
}

interface PopularDrug {
  id: number | string;
  trade_name?: string;
  arabic_name?: string;
  price?: number | string;
  visits?: number;
}

/**
 * Real analytics:
 *  - missed searches (terms users searched with no results) — from the DB
 *  - lifetime searches — summed from analytics_daily
 *  - trending drugs — the actual /api/web/popular endpoint (real search counts)
 *
 * No fabricated success-rate: a missed-search term count is not the same as a
 * failed search count, so no percentage is invented here.
 */
function AnalyticsContent() {
  const [missedSearches, setMissedSearches] = useState<MissedSearch[]>([]);
  const [popular, setPopular] = useState<PopularDrug[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalSearches, setTotalSearches] = useState(0);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [missedData, analyticsData] = await Promise.all([
          api.getMissedSearches().catch(() => []),
          api.getDailyAnalytics().catch(() => []),
        ]);
        setMissedSearches(missedData || []);
        setTotalSearches(
          (analyticsData || []).reduce((acc: number, cur: any) => acc + (cur.total_searches || 0), 0),
        );

        // Real trending data from the public popular endpoint
        try {
          const res = await fetch(`${API_BASE_URL}/api/web/popular?limit=12`, {
            headers: { Accept: "application/json" },
          });
          if (res.ok) {
            const json = await res.json();
            setPopular(Array.isArray(json?.data) ? json.data : []);
          }
        } catch {
          // trending card shows its empty state
        }
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const missedCount = missedSearches.length;

  return (
    <>
      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <StatCard
          title="مصطلحات بدون نتائج"
          value={loading ? "..." : missedCount.toLocaleString()}
          change="عبارة بحث فشل العثور عليها"
          changeType="negative"
          icon={AlertTriangle}
          delay={0}
        />
        <StatCard
          title="إجمالي عمليات البحث"
          value={loading ? "..." : totalSearches.toLocaleString()}
          change="مجمّعة من آخر 7 أيام مسجلة"
          changeType="positive"
          icon={Search}
          delay={100}
        />
        <StatCard
          title="الأدوية الأكثر بحثًا"
          value={loading ? "..." : popular.length.toLocaleString()}
          change="من نقطة /api/web/popular الفعلية"
          changeType="neutral"
          icon={Flame}
          delay={200}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Missed Searches - Priority */}
        <div className="glass-card rounded-xl p-6 opacity-0 animate-fade-in" style={{ animationDelay: "300ms" }}>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-warning" />
                عمليات البحث غير المتوفرة
              </h3>
              <p className="text-sm text-muted-foreground mt-1">
                مصطلحات بحثها المستخدمون ولم يجدوا نتائج — أضفها للأولوية عند إثراء قاعدة الأدوية
              </p>
            </div>
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto">
            {missedCount === 0 && !loading && (
              <div className="text-center py-8 text-muted-foreground">
                لا توجد عمليات بحث فاشلة مسجلة حتى الآن.
              </div>
            )}
            {missedSearches.map((item, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-4 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-warning/10 text-warning font-mono text-sm flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{item.query}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      تكرار: {item.count} •{" "}
                      {item.last_searched_at
                        ? new Date(item.last_searched_at * 1000).toLocaleDateString()
                        : item.last_seen_at
                          ? new Date(item.last_seen_at * 1000).toLocaleDateString()
                          : "—"}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Real trending drugs from /api/web/popular */}
        <div className="glass-card rounded-xl p-6 opacity-0 animate-fade-in" style={{ animationDelay: "400ms" }}>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-success" />
                الأدوية الأكثر بحثًا فعليًا
              </h3>
              <p className="text-sm text-muted-foreground mt-1">
                بيانات حقيقية من سجل البحث في الموقع
              </p>
            </div>
          </div>

          {popular.length ? (
            <div className="space-y-2 max-h-[420px] overflow-y-auto">
              {popular.map((drug, index) => (
                <div
                  key={drug.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-success/10 text-success font-mono text-xs flex items-center justify-center shrink-0">
                      {index + 1}
                    </span>
                    <span className="font-medium text-sm text-foreground truncate">
                      {drug.arabic_name || drug.trade_name || `دواء #${drug.id}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {drug.price !== undefined && drug.price !== null && (
                      <span className="text-xs text-muted-foreground">{String(drug.price)} ج</span>
                    )}
                    {drug.visits !== undefined && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-mono">
                        {(Number(drug.visits) || 0).toLocaleString()} زيارة
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-80 flex flex-col items-center justify-center border border-dashed border-border rounded-xl bg-muted/5">
              <TrendingUp className="w-10 h-10 text-muted-foreground mb-4 opacity-20" />
              <p className="text-muted-foreground text-sm">
                لا تتوفر بيانات بحث كافية بعد — ستظهر القائمة تلقائيًا مع أول عمليات بحث.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default function Analytics() {
  return (
    <DashboardLayout
      title="التحليلات والاستخبارات"
      subtitle="رؤى قابلة للتنفيذ لتحسين التطبيق والموقع"
    >
      <AnalyticsContent />
    </DashboardLayout>
  );
}
