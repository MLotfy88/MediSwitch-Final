import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, API_BASE_URL } from "@/lib/api";
import { Activity, CheckCircle2, Database, RefreshCw, Server, XCircle, Zap } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/**
 * REAL system monitoring:
 *  - /api/health  → live status, worker version, D1 connectivity
 *  - client-side latency probes (3 sequential requests, averaged)
 *  - /api/analytics/daily → the actual last-7-days activity chart
 *
 * No invented numbers: every value on this page comes from the worker or from
 * a measurement taken in this browser session. Cloudflare plan quotas (request
 * counts, D1 row reads) are not exposed by any API, so they are deliberately
 * NOT displayed.
 */

interface Health {
  status: string;
  version: string;
  database: string;
  timestamp: string;
}

interface DailyRow {
  date: string;
  total_searches?: number;
  price_updates?: number;
  ad_revenue?: number;
  subscription_revenue?: number;
}

const WEEK_DAYS_AR = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

export default function SystemWatch() {
  const [health, setHealth] = useState<Health | null>(null);
  const [latencies, setLatencies] = useState<number[]>([]);
  const [daily, setDaily] = useState<DailyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const probe = useCallback(async () => {
    setProbing(true);
    setError(null);
    try {
      const runs: number[] = [];
      for (let i = 0; i < 3; i += 1) {
        const t0 = performance.now();
        const res = await fetch(`${API_BASE_URL}/api/health`, { cache: "no-store" });
        const json = await res.json();
        runs.push(Math.round(performance.now() - t0));
        setHealth({
          status: json.status || (res.ok ? "healthy" : "error"),
          version: json.version || "?",
          database: json.database || "unknown",
          timestamp: json.timestamp || new Date().toISOString(),
        });
      }
      setLatencies(runs);
    } catch (e: any) {
      setError(e?.message || "فشل الوصول إلى واجهة الـ API");
    } finally {
      setProbing(false);
      setLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    await probe();
    try {
      const rows = await api.getDailyAnalytics();
      setDaily(Array.isArray(rows) ? rows : []);
    } catch {
      // chart stays empty; the status cards above still reflect the probe
    } finally {
      setLoading(false);
    }
  }, [probe]);

  useEffect(() => {
    load();
  }, [load]);

  const avgLatency = latencies.length
    ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
    : null;
  const dbOk = health ? health.database === "connected" : false;
  const allOk = health?.status === "healthy" && dbOk && !error;

  const chartData = daily.map((d) => {
    const date = new Date(d.date);
    return {
      day: WEEK_DAYS_AR[date.getDay()] || d.date?.slice(5),
      searches: d.total_searches || 0,
      updates: d.price_updates || 0,
    };
  });
  const totalSearches7d = daily.reduce((a, d) => a + (d.total_searches || 0), 0);
  const totalUpdates7d = daily.reduce((a, d) => a + (d.price_updates || 0), 0);

  return (
    <DashboardLayout
      title="System Watch"
      subtitle="مراقبة حقيقية لحالة الـ API وقاعدة البيانات ونشاط آخر 7 أيام"
    >
      <div className="flex flex-col gap-6">
        {/* ---- Live status cards (all values measured, none invented) ---- */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className={`glass-card ${allOk ? "border-emerald-500/30" : "border-destructive/40"}`}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                {allOk ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <XCircle className="w-4 h-4 text-destructive" />
                )}
                حالة النظام
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${allOk ? "text-emerald-500" : "text-destructive"}`}>
                {loading ? "..." : error ? "غير متاح" : allOk ? "سليم" : "مشكلة"}
              </div>
              <p className="text-xs text-muted-foreground mt-1" dir="ltr">
                worker v{health?.version || "—"}
              </p>
            </CardContent>
          </Card>

          <Card className="glass-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Zap className="w-4 h-4 text-sky-500" /> زمن الاستجابة
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {avgLatency !== null ? `${avgLatency}ms` : "..."}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                متوسط 3 طلبات فعلية
                {latencies.length ? ` (${latencies.join(" / ")})` : ""}
              </p>
            </CardContent>
          </Card>

          <Card className="glass-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2 text-amber-500">
                <Database className="w-4 h-4" /> قاعدة البيانات D1
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${dbOk ? "text-emerald-500" : "text-destructive"}`}>
                {health ? (dbOk ? "متصلة" : "غير متصلة") : "..."}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                من استجابة /api/health الفعلية
              </p>
            </CardContent>
          </Card>

          <Card className="glass-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2 text-primary">
                <Server className="w-4 h-4" /> آخر فحص
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm font-bold pt-1" dir="ltr">
                {health?.timestamp
                  ? new Date(health.timestamp).toLocaleTimeString("en-GB")
                  : "..."}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={load} disabled={probing || loading}>
                  <RefreshCw className={`w-3 h-3 mr-1 ${probing ? "animate-spin" : ""}`} /> فحص جديد
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            تعذر الوصول إلى الخادم: {error}
          </div>
        )}

        {/* ---- REAL 7-day activity chart (from /api/analytics/daily) ---- */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="glass-card">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="w-4 h-4" /> النشاط الفعلي — آخر 7 أيام
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[300px]">
              {chartData.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorSearchesReal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorUpdatesReal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="day" axisLine={false} tickLine={false} fontSize={12} tick={{ fill: "#888" }} />
                    <YAxis axisLine={false} tickLine={false} fontSize={12} tick={{ fill: "#888" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "rgba(15, 23, 42, 0.9)",
                        border: "1px solid rgba(255,255,255,0.1)",
                        borderRadius: "8px",
                      }}
                      itemStyle={{ color: "#fff" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="searches"
                      name="عمليات البحث"
                      stroke="#10b981"
                      fillOpacity={1}
                      fill="url(#colorSearchesReal)"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="updates"
                      name="تحديثات الأسعار"
                      stroke="#3b82f6"
                      fillOpacity={1}
                      fill="url(#colorUpdatesReal)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  لا توجد بيانات تحليلات متاحة بعد.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="glass-card">
            <CardHeader>
              <CardTitle className="text-base">ملخص النشاط المسجل</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border border-border/60 p-4 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">إجمالي عمليات البحث (7 أيام)</span>
                <span className="text-xl font-bold text-emerald-500">{totalSearches7d.toLocaleString()}</span>
              </div>
              <div className="rounded-lg border border-border/60 p-4 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">إجمالي تحديثات الأسعار (7 أيام)</span>
                <span className="text-xl font-bold text-sky-500">{totalUpdates7d.toLocaleString()}</span>
              </div>
              <div className="rounded-lg border border-border/60 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-muted-foreground">أيام مسجلة في التحليلات</span>
                  <Badge variant="outline">{daily.length}</Badge>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="h-8 text-xs">التاريخ</TableHead>
                      <TableHead className="h-8 text-xs">بحث</TableHead>
                      <TableHead className="h-8 text-xs">تحديثات</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {daily.slice(-5).reverse().map((d) => (
                      <TableRow key={d.date}>
                        <TableCell className="py-1.5 text-xs" dir="ltr">
                          {d.date}
                        </TableCell>
                        <TableCell className="py-1.5 text-xs">{(d.total_searches || 0).toLocaleString()}</TableCell>
                        <TableCell className="py-1.5 text-xs">{(d.price_updates || 0).toLocaleString()}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="text-[11px] text-muted-foreground">
                ملاحظة: حصص الاستخدام الشهرية لـ Cloudflare (عدد الطلبات وقراءات D1) لا تتيحها أي واجهة API، لذلك لا
                تُعرض أرقام تقديرية لها هنا.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
