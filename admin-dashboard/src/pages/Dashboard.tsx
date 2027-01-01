import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/StatCard";
import { api } from "@/lib/api";
import { formatRelativeTime } from "@/lib/dateUtils";
import { motion } from "framer-motion";
import { Pill, Search, ShieldCheck, Sparkles, TrendingUp, Users } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";



function DashboardContent() {
  const [stats, setStats] = useState({
    total_drugs: 0,
    total_companies: 0,
    recent_updates_7d: 0,
    total_users: 0,
    active_subscriptions: 0,
    sponsored_count: 0,
    drugs_with_price: 0,
    drugs_with_barcode: 0
  });
  const [chartData, setChartData] = useState<any[]>([]);
  const [recentDrugs, setRecentDrugs] = useState<any[]>([]);
  const [liveActivity, setLiveActivity] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [healthScore, setHealthScore] = useState(0);
  const [apiLatency, setApiLatency] = useState<number | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const startTime = Date.now();
        const [statsData, analyticsData, priceChangesData, missedSearches] = await Promise.all([
          api.getStats(),
          api.getDailyAnalytics(),
          api.getRecentPriceChanges(10),
          api.adminGetMissedSearches()
        ]);
        const latency = Date.now() - startTime;
        setApiLatency(latency);
        setStats(statsData);

        // Calculate dynamic health score
        if (statsData.total_drugs > 0) {
          const priceRatio = statsData.drugs_with_price / statsData.total_drugs;
          const barcodeRatio = statsData.drugs_with_barcode / statsData.total_drugs;
          const score = Math.round(((priceRatio * 0.6) + (barcodeRatio * 0.4)) * 100);
          setHealthScore(score);
        }

        const charts = analyticsData.map((d: any) => ({
          date: new Date(d.date).toLocaleDateString('en-US', { weekday: 'short' }),
          updates: d.price_updates || 0,
          searches: d.total_searches || 0
        }));
        setChartData(charts);

        setRecentDrugs(priceChangesData || []);

        // Map missed searches to live activity
        const activities = (missedSearches || []).slice(0, 5).map((s: any) => ({
          icon: Search,
          text: `Missed Search: "${s.query}"`,
          time: formatRelativeTime(s.last_searched_at),
          color: "text-amber-500"
        }));

        if (activities.length === 0) {
          activities.push({ icon: Sparkles, text: "System fully optimized", time: "recently", color: "text-primary" });
        }
        setLiveActivity(activities);

      } catch (e) {
        console.error("Dashboard fetch error:", e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  return (
    <div className="space-y-8 pb-12">
      {/* Strategy Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 glass-card bg-gradient-to-br from-primary/10 to-transparent border-primary/20 p-8 flex flex-col justify-between overflow-hidden relative">
          <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full -mr-32 -mt-32 blur-3xl" />
          <div className="relative z-10">
            <Badge className="bg-primary/20 text-primary border-primary/30 mb-4 px-3">Command Center Active</Badge>
            <h2 className="text-3xl font-bold tracking-tight mb-2">Strategy Overview</h2>
            <p className="text-muted-foreground max-w-md">
              Monitoring global drug trends, revenue flows, and system health in real-time.
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8 relative z-10">
            <div className="p-4 rounded-xl bg-background/50 border border-border/50">
              <div className="text-xs text-muted-foreground mb-1">الأدوية الممولة النشطة</div>
              <div className="text-xl font-bold">{loading ? "..." : (stats.sponsored_count || 0).toLocaleString()}</div>
            </div>
            <div className="p-4 rounded-xl bg-background/50 border border-border/50">
              <div className="text-xs text-muted-foreground mb-1">API Latency</div>
              <div className="text-xl font-bold flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                {apiLatency !== null ? `${apiLatency}ms` : "..."}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-background/50 border border-border/50">
              <div className="text-xs text-muted-foreground mb-1">Active Users</div>
              <div className="text-xl font-bold">
                {loading ? "..." : stats.total_users >= 1000 ? `${(stats.total_users / 1000).toFixed(1)}k` : stats.total_users}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-background/50 border border-border/50">
              <div className="text-xs text-muted-foreground mb-1">Data Health</div>
              <div className="text-xl font-bold text-primary">{healthScore}%</div>
            </div>
          </div>
        </Card>

        <Card className="glass-card p-6 flex flex-col items-center justify-center text-center relative overflow-hidden">
          <h3 className="font-semibold mb-6 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" /> جودة البيانات
          </h3>
          <div className="relative w-48 h-48 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[{ value: healthScore }, { value: 100 - healthScore }]}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  <Cell fill="#3b82f6" />
                  <Cell fill="rgba(255,255,255,0.05)" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-4xl font-bold">{healthScore}</span>
              <span className="text-[10px] text-muted-foreground uppercase tracking-widest">
                اكتمال البيانات
              </span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-6 px-4">
            محسوب من نسبة اكتمال الأسعار ورموز الباركود في قاعدة الأدوية فعليًا.
          </p>
        </Card>
      </section>

      {/* Main Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Clinical Inventory"
          value={loading ? "..." : stats.total_drugs.toLocaleString()}
          change="Drug records"
          changeType="neutral"
          icon={Pill}
          delay={0}
        />
        <StatCard
          title="Market Reach"
          value={loading ? "..." : stats.total_companies.toLocaleString()}
          change="Manufacturers"
          changeType="neutral"
          icon={Users}
          delay={100}
        />
        <StatCard
          title="Weekly Momentum"
          value={loading ? "..." : stats.recent_updates_7d.toLocaleString()}
          change="Last 7 days"
          changeType="positive"
          icon={TrendingUp}
          delay={200}
        />
        <StatCard
          title="Premium Members"
          value={loading ? "..." : stats.active_subscriptions.toLocaleString()}
          change="Active Subscriptions"
          changeType="positive"
          icon={ShieldCheck}
          delay={300}
        />
      </div>

      {/* Charts & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 glass-card">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg">System Activity Trends</CardTitle>
              <CardDescription>Daily searches and price updates in the last 7 days</CardDescription>
            </div>
            <div className="flex gap-2">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <div className="w-2 h-2 rounded-full bg-blue-500" /> Price Updates
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <div className="w-2 h-2 rounded-full bg-emerald-500" /> Searches
              </div>
            </div>
          </CardHeader>
          <CardContent className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorUpdates" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorSearches" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} fontSize={12} tick={{ fill: '#888' }} />
                <YAxis axisLine={false} tickLine={false} fontSize={12} tick={{ fill: '#888' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}
                />
                <Area type="monotone" dataKey="updates" stroke="#3b82f6" fillOpacity={1} fill="url(#colorUpdates)" strokeWidth={2} name="Price Updates" />
                <Area type="monotone" dataKey="searches" stroke="#10b981" fillOpacity={1} fill="url(#colorSearches)" strokeWidth={2} name="Searches" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="text-lg">Live Activity</CardTitle>
            <CardDescription>Real-time system events</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-[380px] overflow-y-auto px-6 space-y-6">
              {liveActivity.map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="flex items-start gap-4 pb-4 border-b border-border/10 last:border-0"
                >
                  <div className={`p-2 rounded-lg bg-muted/50 ${item.color}`}>
                    <item.icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium">{item.text}</p>
                    <p className="text-[10px] text-muted-foreground uppercase">{item.time}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Feed Table Section */}
      <Card className="glass-card overflow-hidden">
        <CardHeader className="border-b border-border/50">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">Clinical Feed</CardTitle>
              <CardDescription>Latest price adjustments and metadata changes</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => window.location.href = '/drugs'}>View Full Lab</Button>
          </div>
        </CardHeader>
        <div className="p-0 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-muted/30 text-[10px] uppercase font-bold tracking-wider text-muted-foreground border-b border-border/50">
              <tr>
                <th className="px-6 py-4">Medicine</th>
                <th className="px-6 py-4">Manufacturer</th>
                <th className="px-6 py-4">Price Delta</th>
                <th className="px-6 py-4">Time</th>
                <th className="px-6 py-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/10">
              {recentDrugs.map((drug) => (
                <tr key={drug.id} className="hover:bg-muted/20 transition-colors group">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-sm">{drug.trade_name}</div>
                    <div className="text-[10px] text-muted-foreground">{drug.category || 'N/A'}</div>
                  </td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">{drug.company || 'Unknown'}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-mono font-bold">
                        {typeof drug.price === 'number' ? drug.price.toFixed(2) : (Number(drug.price) || 0).toFixed(2)}
                      </span>
                      {drug.change_percent ? (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${drug.change_percent > 0 ? 'bg-destructive/10 text-destructive' : 'bg-success/10 text-success'}`}>
                          {drug.change_percent > 0 ? '+' : ''}{drug.change_percent.toFixed(1)}%
                        </span>
                      ) : <span className="text-[10px] text-muted-foreground">STABLE</span>}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-xs text-muted-foreground">{formatRelativeTime(drug.updated_at)}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-1 text-[10px] text-emerald-500 font-bold uppercase">
                      <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                      Synced
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default function Dashboard() {
  return (
    <DashboardLayout
      title="Strategy Command Center"
      subtitle="Universal oversight and proactive management"
    >
      <DashboardContent />
    </DashboardLayout>
  );
}
