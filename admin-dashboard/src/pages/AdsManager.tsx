import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { PlacementPreview } from "@/components/ads/PlacementPreview";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

// ============================================================
// Types (mirror cloudflare-worker/src/ads.js)
// ============================================================
type Surface = "app" | "web";

interface CatalogField {
  key: string;
  label: string;
  type: string;
  placeholder?: string;
  help?: string;
  required?: boolean;
  default?: any;
  testOnly?: boolean;
  secret?: boolean;
}

interface OptionDef {
  key: string;
  label: string;
  type: string;
  default?: any;
  min?: number;
  max?: number;
  help?: string;
  options?: { value: string; label: string }[];
}

interface CatalogProvider {
  slug: string;
  name: string;
  surface: Surface;
  status: string;
  formats: string[];
  platforms: string[];
  description: string;
  docsUrl?: string;
  riskNote?: string;
  fields: CatalogField[];
  optionFields?: Record<string, OptionDef[]>;
}

interface InventoryItem {
  key: string;
  surface: Surface;
  format: string;
  name: string;
}

interface Catalog {
  surfaces: { id: Surface; label: string }[];
  formats: Record<Surface, { id: string; label: string; description: string }[]>;
  basePlacementOptions: Record<string, OptionDef[]>;
  settings: { key: string; label: string; default: boolean }[];
  deviceTargets: { id: string; label: string }[];
  providers: CatalogProvider[];
  inventory: InventoryItem[];
  legacyPlacementKeys: string[];
  webSlots: { key: string; label: string }[];
}

interface AdProvider {
  id: number;
  slug: string;
  name: string;
  surface: Surface;
  enabled: boolean;
  test_mode: boolean;
  priority: number;
  credentials: Record<string, string>;
  secrets_set: Record<string, boolean>;
  updated_at?: number;
}

interface AdSchedule {
  startAt: string;
  endAt: string;
  days: number[];
  startHour: number | null;
  endHour: number | null;
}

interface AdFrequency {
  everyN: number;
  perSession: number;
  minIntervalSec: number;
  maxPerPage: number;
}

interface AdPlacement {
  id: number;
  placement_key: string;
  name: string;
  surface: Surface;
  format: string;
  provider_id: number | null;
  unit_id_android: string;
  unit_id_ios: string;
  unit_id_web: string;
  enabled: boolean;
  test_mode: boolean | null;
  device_targeting: "all" | "mobile" | "desktop";
  page_scope: string;
  schedule: AdSchedule;
  frequency: AdFrequency;
  options: Record<string, any>;
  priority: number;
  warnings?: string[];
  updated_at?: number;
}

interface AdsSettings {
  global_enabled: boolean;
  app_enabled: boolean;
  web_enabled: boolean;
  test_ads_enabled: boolean;
  [key: string]: boolean;
}

interface Overview {
  settings: AdsSettings;
  providers: AdProvider[];
  placements: AdPlacement[];
  catalog: Catalog;
  version: number;
}

// ============================================================
// Helpers
// ============================================================
const DAYS: { value: number; label: string }[] = [
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
];

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function optionDefsFor(catalog: Catalog, surface: Surface, format: string, providerSlug?: string): OptionDef[] {
  const base = catalog.basePlacementOptions[`${surface}:${format}`] || [];
  const prov = catalog.providers.find((p) => p.slug === providerSlug);
  const extra = (prov && prov.optionFields && prov.optionFields[format]) || [];
  const seen = new Set<string>();
  const out: OptionDef[] = [];
  for (const def of [...base, ...extra]) {
    if (!def || !def.key || seen.has(def.key)) continue;
    seen.add(def.key);
    out.push(def);
  }
  return out;
}

function defaultOptionsFor(defs: OptionDef[], current: Record<string, any> = {}): Record<string, any> {
  const out: Record<string, any> = {};
  for (const def of defs) {
    if (current[def.key] !== undefined && current[def.key] !== null) {
      out[def.key] = current[def.key];
    } else if (def.type === "switch") {
      out[def.key] = Boolean(def.default);
    } else if (def.type === "number") {
      out[def.key] = Number(def.default) || 0;
    } else {
      out[def.key] = def.default ?? "";
    }
  }
  return out;
}

function isoToLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localInputToIso(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString();
}

function handleApiError(error: any) {
  if (error && error.status === 401) {
    localStorage.removeItem("admin_key");
    toast.error("Session expired — please sign in again");
    window.location.href = "/login";
    return;
  }
  toast.error(error?.message || "Request failed");
}

const inputCls = "bg-background/50";

function NativeSelect({
  value,
  onChange,
  children,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 ${className}`}
    >
      {children}
    </select>
  );
}

// ============================================================
// Main page
// ============================================================
export default function AdsManager() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saveKey, setSaveKey] = useState<string | null>(null);
  const [tab, setTab] = useState("overview");

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await api.adminAdsOverview();
      setOverview(data);
    } catch (error) {
      handleApiError(error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !overview) {
    return (
      <DashboardLayout title="Ads Control Center" subtitle="Multi-provider ad management for website and mobile app">
        <div className="py-20 text-center text-muted-foreground">Loading ad configuration…</div>
      </DashboardLayout>
    );
  }

  if (!overview) {
    return (
      <DashboardLayout title="Ads Control Center" subtitle="Multi-provider ad management for website and mobile app">
        <div className="py-20 text-center text-muted-foreground">
          Could not load the ad configuration.
          <div className="mt-4">
            <Button onClick={() => load()}>
              <RefreshCw className="w-4 h-4 mr-2" /> Retry
            </Button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const { catalog, settings, providers, placements } = overview;

  const onToggleSetting = async (key: string, value: boolean) => {
    const next = { ...settings, [key]: value };
    setSaveKey(`setting:${key}`);
    try {
      const data = await api.adminAdsUpdateSettings(next);
      if (data && data.settings) setOverview(data);
      else await load(true);
      toast.success(`${catalog.settings.find((s) => s.key === key)?.label || key}: ${value ? "ON" : "OFF"}`);
    } catch (error) {
      handleApiError(error);
    } finally {
      setSaveKey(null);
    }
  };

  return (
    <DashboardLayout
      title="Ads Control Center"
      subtitle="Choose providers, add keys, and control every slot — separately for the website and the mobile app"
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant={settings.global_enabled ? "default" : "secondary"}>
              {settings.global_enabled ? "Ads ON" : "Ads OFF"}
            </Badge>
            <Badge variant="outline">App: {settings.app_enabled ? "ON" : "OFF"}</Badge>
            <Badge variant="outline">Web: {settings.web_enabled ? "ON" : "OFF"}</Badge>
            {settings.test_ads_enabled && <Badge variant="destructive">Test mode forced globally</Badge>}
            {overview.version > 0 && (
              <span className="font-mono">
                v{overview.version} · {new Date(overview.version * 1000).toLocaleString()}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => load(true)} disabled={refreshing}>
              <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href="https://mediswitch-web.pages.dev" target="_blank" rel="noreferrer">
                <ExternalLink className="w-4 h-4 mr-2" /> Open website
              </a>
            </Button>
          </div>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2 md:grid-cols-5 h-auto">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="providers">Providers & Keys</TabsTrigger>
            <TabsTrigger value="app">App Placements</TabsTrigger>
            <TabsTrigger value="web">Web Placements</TabsTrigger>
            <TabsTrigger value="preview">Preview & Legacy</TabsTrigger>
          </TabsList>

          {/* ================= OVERVIEW ================= */}
          <TabsContent value="overview" className="space-y-6 mt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {catalog.settings.map((setting) => {
                const active = Boolean(settings[setting.key]);
                return (
                  <Card key={setting.key} className="glass-card">
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">{setting.label}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {setting.key === "global_enabled" &&
                              "Master kill switch for every provider, slot and surface."}
                            {setting.key === "app_enabled" &&
                              "Allows ads inside the Android / iOS Flutter app only."}
                            {setting.key === "web_enabled" &&
                              "Allows ads on the website (Auto ads and manual slots)."}
                            {setting.key === "test_ads_enabled" &&
                              "Forces test ads / safe mode on every placement. Use before going live."}
                          </p>
                        </div>
                        <Switch
                          checked={active}
                          disabled={saveKey === `setting:${setting.key}`}
                          onCheckedChange={(checked) => onToggleSetting(setting.key, checked)}
                        />
                      </div>
                      <div className="mt-3">
                        <Badge variant={active ? "default" : "secondary"}>{active ? "ON" : "OFF"}</Badge>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(["app", "web"] as Surface[]).map((surface) => {
                const surfaceProviders = providers.filter((p) => p.surface === surface);
                const surfacePlacements = placements.filter((p) => p.surface === surface);
                const enabledProviders = surfaceProviders.filter((p) => p.enabled);
                const activePlacements = surfacePlacements.filter((p) => p.enabled);
                const surfaceOn = settings.global_enabled && settings[surface === "app" ? "app_enabled" : "web_enabled"];
                return (
                  <Card key={surface} className="glass-card">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg capitalize">{surface === "app" ? "Mobile App (Flutter)" : "Website (Next.js)"}</CardTitle>
                      <CardDescription>
                        {surface === "app"
                          ? "AdMob / AppLovin MAX SDK adapters + placement anchors inside app screens."
                          : "AdSense Auto ads, manual display slots, Yandex RTB or any custom script."}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Surface switch</span>
                        <Badge variant={surfaceOn ? "default" : "secondary"}>{surfaceOn ? "ON" : "OFF"}</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Enabled providers</span>
                        <span>
                          {enabledProviders.length} / {surfaceProviders.length}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Enabled placements</span>
                        <span>
                          {activePlacements.length} / {surfacePlacements.length}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground pt-1">
                        {enabledProviders.length === 0
                          ? "No enabled provider — nothing will show on this surface."
                          : `Providers: ${enabledProviders.map((p) => p.name).join(", ")}`}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}

              <Card className="glass-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500" /> Diagnostics
                  </CardTitle>
                  <CardDescription>Problems that would stop a placement from rendering.</CardDescription>
                </CardHeader>
                <CardContent>
                  {placements.every((p) => !(p.warnings && p.warnings.length)) ? (
                    <div className="flex items-center gap-2 text-emerald-500 text-sm">
                      <CheckCircle2 className="w-4 h-4" /> No configuration warnings.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {placements
                        .filter((p) => p.warnings && p.warnings.length)
                        .map((p) => (
                          <div key={p.id} className="text-xs border border-amber-500/20 bg-amber-500/5 rounded-md p-2">
                            <div className="font-semibold text-amber-500">
                              {p.name} <span className="font-mono text-muted-foreground">({p.placement_key})</span>
                            </div>
                            {p.warnings!.map((w, i) => (
                              <div key={i} className="text-muted-foreground">
                                • {w}
                              </div>
                            ))}
                          </div>
                        ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card className="glass-card">
              <CardHeader>
                <CardTitle className="text-lg">How the ad engine works</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground space-y-2">
                <p>
                  The source of truth is the D1 tables <code>ad_settings</code>, <code>ad_providers</code> and{" "}
                  <code>ad_placements</code>. The website and the app read the public, secret-free snapshot from{" "}
                  <code>GET /api/ads/public?surface=web|app</code> (edge-cached for 30 seconds). Everything you change
                  here is live within ~15–30 seconds — no rebuild or redeploy is needed.
                </p>
                <p>
                  Legacy <code>app_config</code> keys (<code>ads_master_enabled</code>, <code>banner_ad_unit_id_*</code>,{" "}
                  <code>ad_placement_*</code>, …) are updated automatically after every change so old app builds that
                  still call <code>/api/config</code> keep working. Public secrets are never exposed.
                </p>
                <p>
                  Google test ads: AdMob placements automatically use Google&apos;s official test unit IDs when test
                  mode is on. AppLovin test ads require the device GAID/IDFA in the provider&apos;s &quot;Test device ad
                  IDs&quot; field. AdSense / Yandex / custom scripts do not have a test mode — keep them disabled until
                  you are ready for live ads.
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ================= PROVIDERS ================= */}
          <TabsContent value="providers" className="space-y-6 mt-6">
            {(["app", "web"] as Surface[]).map((surface) => {
              const surfaceProviders = providers.filter((p) => p.surface === surface);
              const available = catalog.providers.filter(
                (c) => c.surface === surface && !providers.some((p) => p.slug === c.slug),
              );
              return (
                <div key={surface} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-semibold">{surface === "app" ? "Mobile App Providers" : "Website Providers"}</h3>
                      <p className="text-xs text-muted-foreground">
                        {surface === "app"
                          ? "AdMob and AppLovin MAX are integrated SDKs in the Flutter app. Add a provider, paste its key, then assign it to placements."
                          : "AdSense (Auto ads / display units), Yandex RTB and any custom script/HTML network."}
                      </p>
                    </div>
                    {available.length > 0 && (
                      <AddProviderDialog
                        surface={surface}
                        available={available}
                        onAdded={() => load(true)}
                      />
                    )}
                  </div>
                  {surfaceProviders.length === 0 ? (
                    <div className="border-2 border-dashed border-border rounded-xl p-8 text-center text-muted-foreground">
                      No provider added for this surface yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      {surfaceProviders.map((provider) => {
                        const cat = catalog.providers.find((c) => c.slug === provider.slug);
                        if (!cat) return null;
                        const inUse = placements.filter((p) => p.provider_id === provider.id).length;
                        return (
                          <ProviderCard
                            key={`${provider.id}-${provider.updated_at || 0}`}
                            provider={provider}
                            cat={cat}
                            inUse={inUse}
                            onChanged={() => load(true)}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </TabsContent>

          {/* ================= PLACEMENTS ================= */}
          {(["app", "web"] as Surface[]).map((surface) => (
            <TabsContent key={surface} value={surface} className="space-y-4 mt-6">
              <PlacementsPanel
                surface={surface}
                overview={overview}
                onChanged={() => load(true)}
              />
            </TabsContent>
          ))}

          {/* ================= PREVIEW & LEGACY ================= */}
          <TabsContent value="preview" className="mt-6">
            <PreviewPanel />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}

// ============================================================
// Provider card
// ============================================================
function ProviderCard({
  provider,
  cat,
  inUse,
  onChanged,
}: {
  provider: AdProvider;
  cat: CatalogProvider;
  inUse: number;
  onChanged: () => void;
}) {
  const [name, setName] = useState(provider.name);
  const [enabled, setEnabled] = useState(provider.enabled);
  const [testMode, setTestMode] = useState(provider.test_mode);
  const [priority, setPriority] = useState(String(provider.priority ?? 0));
  const [creds, setCreds] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const f of cat.fields) {
      out[f.key] = f.secret ? "" : String(provider.credentials?.[f.key] ?? "");
    }
    return out;
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const credentials: Record<string, string> = {};
      for (const f of cat.fields) {
        if (f.secret) {
          if (creds[f.key]) credentials[f.key] = creds[f.key];
        } else {
          credentials[f.key] = creds[f.key] ?? "";
        }
      }
      await api.adminAdsUpdateProvider(provider.id, {
        name,
        enabled,
        test_mode: testMode,
        priority: Number(priority) || 0,
        credentials,
      });
      toast.success(`${name} saved`);
      setCreds((prev) => {
        const next = { ...prev };
        for (const f of cat.fields) if (f.secret) next[f.key] = "";
        return next;
      });
      onChanged();
    } catch (error) {
      handleApiError(error);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!confirm(`Delete provider "${name}"? Placements using it will be disabled.`)) return;
    try {
      await api.adminAdsDeleteProvider(provider.id, false);
      toast.success("Provider deleted");
      onChanged();
    } catch (error: any) {
      if (error?.payload?.error?.code === "PROVIDER_IN_USE") {
        if (confirm(`${error.message}\n\nDelete anyway and disable those placements?`)) {
          try {
            await api.adminAdsDeleteProvider(provider.id, true);
            toast.success("Provider deleted and placements disabled");
            onChanged();
          } catch (e2) {
            handleApiError(e2);
          }
        }
      } else {
        handleApiError(error);
      }
    }
  };

  return (
    <Card className="glass-card">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              {cat.name}
              <Badge variant={enabled ? "default" : "secondary"}>{enabled ? "Enabled" : "Disabled"}</Badge>
              {provider.test_mode && <Badge variant="destructive">Test mode</Badge>}
            </CardTitle>
            <CardDescription className="mt-1">{cat.description}</CardDescription>
            {cat.docsUrl && (
              <a
                href={cat.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-primary mt-1 hover:underline"
              >
                <ExternalLink className="w-3 h-3" /> Provider dashboard
              </a>
            )}
          </div>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </div>
        {cat.riskNote && (
          <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>
              <span className="font-semibold">Content-quality warning: </span>
              {cat.riskNote}
            </span>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Display name</Label>
            <Input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Priority (higher = preferred in lists)</Label>
            <Input
              className={inputCls}
              type="number"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border/60 p-3">
          <div>
            <p className="text-sm font-medium">Provider test mode</p>
            <p className="text-xs text-muted-foreground">
              {cat.slug === "admob" && "Use Google's official test unit IDs for all AdMob placements unless overridden."}
              {cat.slug === "applovin" && "Enables AppLovin verbose logs and registers the test device ad IDs below."}
              {cat.slug !== "admob" && cat.slug !== "applovin" &&
                "No native test mode exists for this network — test mode only surfaces in preview/diagnostics."}
            </p>
          </div>
          <Switch checked={testMode} onCheckedChange={setTestMode} />
        </div>

        {cat.fields.map((field) => {
          const isSecretSaved = field.secret && provider.secrets_set?.[field.key];
          return (
            <div key={field.key} className="space-y-1">
              <Label className="text-xs flex items-center gap-2">
                {field.label}
                {field.required && <span className="text-destructive">*</span>}
                {field.testOnly && <Badge variant="outline" className="text-[10px]">sent only in test mode</Badge>}
                {isSecretSaved && <Badge variant="outline" className="text-[10px]">saved</Badge>}
              </Label>
              {field.type === "textarea" ? (
                <Textarea
                  className={`${inputCls} font-mono text-xs min-h-[80px]`}
                  value={creds[field.key] ?? ""}
                  placeholder={isSecretSaved ? "•••••••• (saved — leave blank to keep)" : field.placeholder || ""}
                  onChange={(e) => setCreds({ ...creds, [field.key]: e.target.value })}
                />
              ) : (
                <Input
                  className={`${inputCls} font-mono text-xs`}
                  type={field.secret ? "password" : "text"}
                  value={creds[field.key] ?? ""}
                  placeholder={isSecretSaved ? "•••••••• (saved — leave blank to keep)" : field.placeholder || ""}
                  onChange={(e) => setCreds({ ...creds, [field.key]: e.target.value })}
                />
              )}
              {field.help && <p className="text-xs text-muted-foreground">{field.help}</p>}
            </div>
          );
        })}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
          <span className="text-xs text-muted-foreground">
            Used by {inUse} placement{inUse === 1 ? "" : "s"}
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={remove}>
              <Trash2 className="w-4 h-4 mr-1" /> Delete
            </Button>
            <Button size="sm" className="gradient-primary" onClick={save} disabled={saving}>
              <Save className="w-4 h-4 mr-1" /> {saving ? "Saving…" : "Save provider"}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// Add provider dialog
// ============================================================
function AddProviderDialog({
  surface,
  available,
  onAdded,
}: {
  surface: Surface;
  available: CatalogProvider[];
  onAdded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState(available[0]?.slug || "");
  const [priority, setPriority] = useState("0");
  const [enabled, setEnabled] = useState(false);
  const [creds, setCreds] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const selected = available.find((p) => p.slug === slug) || available[0];

  const add = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await api.adminAdsCreateProvider({
        slug: selected.slug,
        name: selected.name,
        priority: Number(priority) || 0,
        enabled,
        test_mode: false,
        credentials: creds,
      });
      toast.success(`${selected.name} added`);
      setOpen(false);
      setCreds({});
      setEnabled(false);
      setSlug(available[0]?.slug || "");
      onAdded();
    } catch (error) {
      handleApiError(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" className="gradient-primary" onClick={() => setOpen(true)}>
        <Plus className="w-4 h-4 mr-2" /> Add {surface === "app" ? "app" : "web"} provider
      </Button>
      <DialogContent className="glass-card sm:max-w-[540px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add provider</DialogTitle>
          <DialogDescription>
            Choose the network, paste its identifier / key, then save. You can enable it and configure placements after
            it is added.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label className="text-xs">Provider</Label>
            <NativeSelect
              value={slug}
              onChange={(v) => {
                setSlug(v);
                setCreds({});
              }}
            >
              {available.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
            {selected && <p className="text-xs text-muted-foreground mt-1">{selected.description}</p>}
            {selected?.riskNote && (
              <div className="mt-2 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>
                  <span className="font-semibold">Content-quality warning: </span>
                  {selected.riskNote}
                </span>
              </div>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Priority</Label>
            <Input type="number" className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value)} />
          </div>
          {selected?.fields.map((field) => (
            <div key={field.key} className="space-y-1">
              <Label className="text-xs">
                {field.label} {field.required && <span className="text-destructive">*</span>}
              </Label>
              {field.type === "textarea" ? (
                <Textarea
                  className={`${inputCls} font-mono text-xs`}
                  value={creds[field.key] ?? ""}
                  placeholder={field.placeholder || ""}
                  onChange={(e) => setCreds({ ...creds, [field.key]: e.target.value })}
                />
              ) : (
                <Input
                  className={`${inputCls} font-mono text-xs`}
                  value={creds[field.key] ?? ""}
                  placeholder={field.placeholder || ""}
                  onChange={(e) => setCreds({ ...creds, [field.key]: e.target.value })}
                />
              )}
              {field.help && <p className="text-xs text-muted-foreground">{field.help}</p>}
            </div>
          ))}
          <div className="flex items-center justify-between rounded-lg border border-border/60 p-3">
            <div>
              <p className="text-sm font-medium">Enable immediately</p>
              <p className="text-xs text-muted-foreground">Required fields must be filled in.</p>
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button className="gradient-primary" onClick={add} disabled={saving || !selected}>
            {saving ? "Adding…" : "Add provider"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// Placements panel
// ============================================================
function PlacementsPanel({
  surface,
  overview,
  onChanged,
}: {
  surface: Surface;
  overview: Overview;
  onChanged: () => void;
}) {
  const { catalog, providers, placements } = overview;
  const surfaceProviders = providers.filter((p) => p.surface === surface);
  const surfacePlacements = placements.filter((p) => p.surface === surface);
  const missing = catalog.inventory.filter(
    (inv) => inv.surface === surface && !surfacePlacements.some((p) => p.placement_key === inv.key),
  );
  const [restoring, setRestoring] = useState<string | null>(null);

  const restore = async (item: InventoryItem) => {
    const provider = surfaceProviders.find((p) => p.enabled) || surfaceProviders[0];
    if (!provider) {
      toast.error("Add a provider for this surface first");
      return;
    }
    setRestoring(item.key);
    try {
      await api.adminAdsCreatePlacement({
        placement_key: item.key,
        name: item.name,
        format: item.format,
        provider_id: provider.id,
        enabled: false,
        device_targeting: "all",
        schedule: {},
        frequency: {},
        options: {},
        priority: 0,
      });
      toast.success(`${item.name} restored (disabled)`);
      onChanged();
    } catch (error) {
      handleApiError(error);
    } finally {
      setRestoring(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">
            {surface === "app" ? "App placements (Flutter anchors)" : "Web placements (website slots)"}
          </h3>
          <p className="text-xs text-muted-foreground">
            {surface === "app"
              ? "Each anchor maps to a real BannerAdWidget / interstitial / rewarded call in the app screens. Pick the provider and unit IDs per slot."
              : "Each slot is a fixed anchor in the website pages. Disabled slots render nothing and do not change the design. Auto ads controls the global AdSense script."}
          </p>
        </div>
        {surfaceProviders.length === 0 && (
          <Badge variant="destructive">No provider for this surface — add one in Providers & Keys</Badge>
        )}
      </div>

      {missing.length > 0 && (
        <Card className="border-dashed">
          <CardContent className="p-4 flex flex-wrap items-center gap-3">
            <span className="text-sm text-muted-foreground">Deleted slots can be restored:</span>
            {missing.map((item) => (
              <Button
                key={item.key}
                size="sm"
                variant="outline"
                disabled={restoring === item.key}
                onClick={() => restore(item)}
              >
                <Plus className="w-3 h-3 mr-1" /> {item.name}
              </Button>
            ))}
          </CardContent>
        </Card>
      )}

      {surfacePlacements.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-xl p-10 text-center text-muted-foreground">
          No placements exist for this surface yet.
        </div>
      ) : (
        <div className="space-y-3">
          {surfacePlacements.map((placement) => (
            <PlacementCard
              key={`${placement.id}-${placement.updated_at || 0}`}
              placement={placement}
              providers={surfaceProviders}
              catalog={catalog}
              onChanged={onChanged}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// Placement card (editor)
// ============================================================
function PlacementCard({
  placement,
  providers,
  catalog,
  onChanged,
}: {
  placement: AdPlacement;
  providers: AdProvider[];
  catalog: Catalog;
  onChanged: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState(placement.name);
  const [enabled, setEnabled] = useState(placement.enabled);
  const [providerId, setProviderId] = useState(placement.provider_id ? String(placement.provider_id) : "");
  const [testMode, setTestMode] = useState(
    placement.test_mode === null || placement.test_mode === undefined
      ? "inherit"
      : placement.test_mode
        ? "true"
        : "false",
  );
  const [unitAndroid, setUnitAndroid] = useState(placement.unit_id_android || "");
  const [unitIos, setUnitIos] = useState(placement.unit_id_ios || "");
  const [unitWeb, setUnitWeb] = useState(placement.unit_id_web || "");
  const [deviceTargeting, setDeviceTargeting] = useState(placement.device_targeting || "all");
  const [pageScope, setPageScope] = useState(placement.page_scope || "");
  const [priority, setPriority] = useState(String(placement.priority ?? 0));
  const [startAt, setStartAt] = useState(isoToLocalInput(placement.schedule?.startAt));
  const [endAt, setEndAt] = useState(isoToLocalInput(placement.schedule?.endAt));
  const [days, setDays] = useState<number[]>(
    placement.schedule?.days?.length ? placement.schedule.days : [0, 1, 2, 3, 4, 5, 6],
  );
  const [startHour, setStartHour] = useState(
    placement.schedule?.startHour === null || placement.schedule?.startHour === undefined
      ? ""
      : String(placement.schedule.startHour),
  );
  const [endHour, setEndHour] = useState(
    placement.schedule?.endHour === null || placement.schedule?.endHour === undefined
      ? ""
      : String(placement.schedule.endHour),
  );
  const [everyN, setEveryN] = useState(String(placement.frequency?.everyN ?? 0));
  const [perSession, setPerSession] = useState(String(placement.frequency?.perSession ?? 0));
  const [minIntervalSec, setMinIntervalSec] = useState(String(placement.frequency?.minIntervalSec ?? 0));
  const [maxPerPage, setMaxPerPage] = useState(String(placement.frequency?.maxPerPage ?? 0));
  const [options, setOptions] = useState<Record<string, any>>(placement.options || {});
  const [saving, setSaving] = useState(false);

  const selectedProvider = providers.find((p) => String(p.id) === providerId) || null;
  const providerSlug = selectedProvider?.slug;
  const optionDefs = useMemo(
    () => optionDefsFor(catalog, placement.surface, placement.format, providerSlug),
    [catalog, placement.surface, placement.format, providerSlug],
  );
  const effectiveOptions = useMemo(() => defaultOptionsFor(optionDefs, options), [optionDefs, options]);

  const onProviderChange = (value: string) => {
    setProviderId(value);
    const prov = providers.find((p) => String(p.id) === value);
    const nextDefs = optionDefsFor(catalog, placement.surface, placement.format, prov?.slug);
    setOptions(defaultOptionsFor(nextDefs, options));
  };

  const toggleDay = (value: number) => {
    setDays((prev) => {
      const next = prev.includes(value) ? prev.filter((d) => d !== value) : [...prev, value].sort();
      return next.length ? next : [value];
    });
  };

  const save = async () => {
    if (!providerId) {
      toast.error("Choose a provider for this placement first");
      return;
    }
    setSaving(true);
    try {
      await api.adminAdsUpdatePlacement(placement.id, {
        name,
        format: placement.format,
        provider_id: Number(providerId),
        unit_id_android: unitAndroid,
        unit_id_ios: unitIos,
        unit_id_web: unitWeb,
        enabled,
        test_mode: testMode === "inherit" ? null : testMode === "true",
        device_targeting: deviceTargeting,
        page_scope: pageScope,
        schedule: {
          startAt: localInputToIso(startAt),
          endAt: localInputToIso(endAt),
          days,
          startHour: startHour === "" ? null : Number(startHour),
          endHour: endHour === "" ? null : Number(endHour),
        },
        frequency: {
          everyN: Number(everyN) || 0,
          perSession: Number(perSession) || 0,
          minIntervalSec: Number(minIntervalSec) || 0,
          maxPerPage: Number(maxPerPage) || 0,
        },
        options: effectiveOptions,
        priority: Number(priority) || 0,
      });
      toast.success(`${name || placement.name} saved`);
      onChanged();
    } catch (error) {
      handleApiError(error);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!confirm(`Delete placement "${placement.name}" (${placement.placement_key})?`)) return;
    try {
      await api.adminAdsDeletePlacement(placement.id);
      toast.success("Placement deleted");
      onChanged();
    } catch (error) {
      handleApiError(error);
    }
  };

  const inputLabel = (label: string, extra?: string) =>
    `${label}${extra ? ` · ${extra}` : ""}`.trim();

  const unitPlaceholder = (platform: "android" | "ios" | "web") => {
    if (providerSlug === "admob") return platform === "web" ? "" : "ca-app-pub-xxxxxxxx/yyyyyyyy";
    if (providerSlug === "applovin") return "AppLovin ad unit ID";
    if (providerSlug === "adsense" && platform === "web") return "data-ad-slot (numeric ID)";
    if (providerSlug === "yandex_rtb" && platform === "web") return "R-A-xxxxxx-x";
    return "Unit ID";
  };

  return (
    <Card className="glass-card overflow-hidden">
      <div
        className="flex items-center justify-between gap-3 p-4 cursor-pointer hover:bg-muted/20"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex items-center gap-3 min-w-0">
          {expanded ? (
            <ChevronDown className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
          )}
          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${placement.enabled ? "bg-emerald-500" : "bg-muted-foreground/40"}`} />
          <div className="min-w-0">
            <div className="font-medium truncate flex items-center gap-2">
              {placement.name}
              <Badge variant="outline" className="text-[10px] uppercase">
                {placement.format}
              </Badge>
              {placement.warnings && placement.warnings.length > 0 && (
                <Badge variant="outline" className="text-[10px] text-amber-500 border-amber-500/30">
                  <AlertTriangle className="w-3 h-3 mr-1" /> {placement.warnings.length}
                </Badge>
              )}
            </div>
            <div className="text-xs text-muted-foreground font-mono truncate">
              {placement.placement_key}
              {selectedProvider ? ` → ${selectedProvider.name}` : " → no provider"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
          {/* Compact on-page location preview (AdSense-style thumbnail) */}
          <span
            className="relative hidden md:block h-14 w-28 overflow-hidden rounded-md border border-border/60 bg-muted/30"
            title="مكان ظهور الإعلان في الصفحة"
          >
            <span className="pointer-events-none absolute left-1/2 top-1 w-[180px] -translate-x-1/2 origin-top scale-[0.55] block">
              <PlacementPreview placementKey={placement.placement_key} surface={placement.surface} />
            </span>
            <span className="pointer-events-none absolute inset-0 flex items-end justify-center pb-0.5">
              <span className="rounded bg-amber-500/85 px-1 text-[7px] font-bold text-background">
                {placement.placement_key}
              </span>
            </span>
          </span>
          <span className="text-xs text-muted-foreground hidden md:inline">{placement.enabled ? "Enabled" : "Disabled"}</span>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </div>
      </div>

      {expanded && (
        <CardContent className="border-t border-border/50 pt-4 space-y-5">
          {placement.warnings && placement.warnings.length > 0 && (
            <div className="text-xs border border-amber-500/25 bg-amber-500/5 rounded-md p-3 text-amber-500">
              {placement.warnings.map((w, i) => (
                <div key={i}>⚠ {w}</div>
              ))}
            </div>
          )}

          {/* Full placement-location preview (AdSense-style) */}
          <div className="flex flex-col sm:flex-row gap-4 rounded-lg border border-border/60 bg-muted/20 p-3">
            <div className="shrink-0 self-center sm:self-start">
              <PlacementPreview placementKey={placement.placement_key} surface={placement.surface} />
            </div>
            <div className="min-w-0 text-xs text-muted-foreground space-y-1.5">
              <p className="text-sm font-medium text-foreground">مكان الظهور: {placement.name}</p>
              <p>
                {placement.surface === "app"
                  ? "المعاينة تمثّل شاشة التطبيق الفعلية التي يرتبط بها هذا المرساة (anchor) في كود Flutter — الإطار المتقطع يوضح أين يظهر الإعلان."
                  : "المعاينة تمثّل صفحة الموقع التي يحتوي هذا المرساة — الإطار المتقطع يوضح مكان ظهور الإعلان داخل التصميم."}
              </p>
              <p className="font-mono text-[11px] text-muted-foreground/80">{placement.placement_key}</p>
              {placement.surface === "web" && placement.page_scope && (
                <p>
                  نطاق الصفحات المقيد: <span className="font-mono">{placement.page_scope}</span>
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label className="text-xs">Display name</Label>
              <Input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Provider</Label>
              <NativeSelect value={providerId} onChange={onProviderChange}>
                <option value="">— select provider —</option>
                {providers.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name} {p.enabled ? "" : "(disabled)"}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Test mode</Label>
              <NativeSelect value={testMode} onChange={setTestMode}>
                <option value="inherit">Inherit from provider / global test switch</option>
                <option value="true">Force test mode ON</option>
                <option value="false">Force test mode OFF (live ads)</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">
                Device targeting{" "}
                <span className="text-muted-foreground">
                  (desktop/mobile decided in the browser or app platform)
                </span>
              </Label>
              <NativeSelect value={deviceTargeting} onChange={(v) => setDeviceTargeting(v as any)}>
                {catalog.deviceTargets
                  .filter((d) => !(placement.surface === "app" && d.id === "desktop"))
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
              </NativeSelect>
            </div>
          </div>

          {/* Unit IDs */}
          {placement.surface === "app" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs">{inputLabel("Android unit ID")}</Label>
                <Input
                  className={`${inputCls} font-mono text-xs`}
                  value={unitAndroid}
                  placeholder={unitPlaceholder("android")}
                  onChange={(e) => setUnitAndroid(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{inputLabel("iOS unit ID")}</Label>
                <Input
                  className={`${inputCls} font-mono text-xs`}
                  value={unitIos}
                  placeholder={unitPlaceholder("ios")}
                  onChange={(e) => setUnitIos(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <Label className="text-xs">
                {providerSlug === "yandex_rtb"
                  ? "Web block ID (R-A-xxxxxx-x)"
                  : providerSlug === "custom"
                    ? "Web unit ID (optional for custom HTML providers)"
                    : "Web unit ID (data-ad-slot)"}
              </Label>
              <Input
                className={`${inputCls} font-mono text-xs`}
                value={unitWeb}
                placeholder={unitPlaceholder("web")}
                onChange={(e) => setUnitWeb(e.target.value)}
              />
            </div>
          )}

          {placement.surface === "web" && (
            <div className="space-y-1">
              <Label className="text-xs">Page scope (optional, web only)</Label>
              <Input
                className={`${inputCls} font-mono text-xs`}
                value={pageScope}
                placeholder="/drug/, /blog/ — comma-separated path prefixes; empty = every page containing this slot"
                onChange={(e) => setPageScope(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                Extra restriction checked in the browser. The slot itself only exists on its own page type.
              </p>
            </div>
          )}

          {/* Schedule */}
          <div className="space-y-3 rounded-lg border border-border/60 p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Schedule & device-level targeting</p>
              <span className="text-[11px] text-muted-foreground">Checked in the visitor&apos;s local time</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Start date/time (optional)</Label>
                <Input
                  className={inputCls}
                  type="datetime-local"
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">End date/time (optional)</Label>
                <Input
                  className={inputCls}
                  type="datetime-local"
                  value={endAt}
                  onChange={(e) => setEndAt(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Days (local time)</Label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((d) => {
                  const on = days.includes(d.value);
                  return (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => toggleDay(d.value)}
                      className={`px-3 py-1.5 rounded-md text-xs border transition-colors ${
                        on
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Start hour (optional)</Label>
                <NativeSelect value={startHour} onChange={setStartHour}>
                  <option value="">No hour limit</option>
                  {HOURS.map((h) => (
                    <option key={h} value={String(h)}>
                      {String(h).padStart(2, "0")}:00
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">End hour (optional, exclusive)</Label>
                <NativeSelect value={endHour} onChange={setEndHour}>
                  <option value="">No hour limit</option>
                  {HOURS.map((h) => (
                    <option key={h} value={String(h)}>
                      {String(h).padStart(2, "0")}:00
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              If both hours are set the window is {startHour || "00"}:00–{endHour || "24"}:00. When the end hour is
              earlier than the start hour the window wraps past midnight (e.g. 22 → 04).
            </p>
          </div>

          {/* Frequency */}
          <div className="space-y-3 rounded-lg border border-border/60 p-3">
            <p className="text-sm font-medium">Frequency & caps</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Every N triggers</Label>
                <Input
                  className={inputCls}
                  type="number"
                  min={0}
                  value={everyN}
                  onChange={(e) => setEveryN(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">Interstitial: show after N triggers. 0 = every time.</p>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Max per session</Label>
                <Input
                  className={inputCls}
                  type="number"
                  min={0}
                  value={perSession}
                  onChange={(e) => setPerSession(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">0 = unlimited.</p>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Min interval (seconds)</Label>
                <Input
                  className={inputCls}
                  type="number"
                  min={0}
                  value={minIntervalSec}
                  onChange={(e) => setMinIntervalSec(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">Minimum gap between impressions. 0 = none.</p>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Max per page view</Label>
                <Input
                  className={inputCls}
                  type="number"
                  min={0}
                  value={maxPerPage}
                  onChange={(e) => setMaxPerPage(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">Web only; 0 = unlimited. Ignored in the app.</p>
              </div>
            </div>
          </div>

          {/* Display / provider options */}
          {optionDefs.length > 0 && (
            <div className="space-y-3 rounded-lg border border-border/60 p-3">
              <p className="text-sm font-medium">Display & format options</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {optionDefs.map((def) => {
                  const value = effectiveOptions[def.key];
                  return (
                    <div key={def.key} className="space-y-1">
                      <Label className="text-xs">{def.label}</Label>
                      {def.type === "switch" && (
                        <div className="flex items-center h-10">
                          <Switch
                            checked={Boolean(value)}
                            onCheckedChange={(checked) => setOptions({ ...effectiveOptions, [def.key]: checked })}
                          />
                        </div>
                      )}
                      {def.type === "number" && (
                        <Input
                          className={inputCls}
                          type="number"
                          min={def.min}
                          max={def.max}
                          value={value ?? 0}
                          onChange={(e) =>
                            setOptions({ ...effectiveOptions, [def.key]: e.target.value === "" ? 0 : Number(e.target.value) })
                          }
                        />
                      )}
                      {def.type === "select" && (
                        <NativeSelect
                          value={String(value ?? def.default ?? "")}
                          onChange={(v) => setOptions({ ...effectiveOptions, [def.key]: v })}
                        >
                          {(def.options || []).map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </NativeSelect>
                      )}
                      {def.type === "textarea" && (
                        <Textarea
                          className={`${inputCls} font-mono text-xs min-h-[90px]`}
                          value={String(value ?? "")}
                          placeholder={def.help || ""}
                          onChange={(e) => setOptions({ ...effectiveOptions, [def.key]: e.target.value })}
                        />
                      )}
                      {(def.type === "text" || !["switch", "number", "select", "textarea"].includes(def.type)) && (
                        <Input
                          className={`${inputCls} font-mono text-xs`}
                          value={String(value ?? "")}
                          onChange={(e) => setOptions({ ...effectiveOptions, [def.key]: e.target.value })}
                        />
                      )}
                      {def.type !== "textarea" && def.help && (
                        <p className="text-[11px] text-muted-foreground">{def.help}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              Priority
              <Input
                className={`${inputCls} w-20 h-8`}
                type="number"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={remove}>
                <Trash2 className="w-4 h-4 mr-1" /> Delete
              </Button>
              <Button size="sm" className="gradient-primary" onClick={save} disabled={saving}>
                <Save className="w-4 h-4 mr-1" /> {saving ? "Saving…" : "Save placement"}
              </Button>
            </div>
          </div>
        </CardContent>
      )}
    </Card>
  );
}

// ============================================================
// Preview & legacy
// ============================================================
function PreviewPanel() {
  const [surface, setSurface] = useState<Surface>("web");
  const [preview, setPreview] = useState<any | null>(null);
  const [legacy, setLegacy] = useState<Record<string, string> | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingLegacy, setLoadingLegacy] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const [galleryKey, setGalleryKey] = useState<string | null>(null);

  // Build the placement-gallery from the live overview so newly created
  // placements appear too; fall back to the catalog inventory.
  const galleryItems: { key: string; name: string; format: string; active?: boolean; provider?: string }[] =
    preview?.placements?.length
      ? preview.placements.map((p: any) => ({
          key: p.key,
          name: p.name,
          format: p.format,
          active: p.active,
          provider: p.provider,
        }))
      : [];

  const loadPreview = useCallback(async (s: Surface) => {
    setLoadingPreview(true);
    try {
      const data = await api.adminAdsPreview(s);
      setPreview(data);
    } catch (error) {
      handleApiError(error);
    } finally {
      setLoadingPreview(false);
    }
  }, []);

  const loadLegacy = useCallback(async () => {
    setLoadingLegacy(true);
    try {
      const data = await api.adminAdsLegacy();
      setLegacy(data);
    } catch (error) {
      handleApiError(error);
    } finally {
      setLoadingLegacy(false);
    }
  }, []);

  useEffect(() => {
    loadPreview(surface);
  }, [surface, loadPreview]);

  useEffect(() => {
    loadLegacy();
  }, [loadLegacy]);

  return (
    <div className="space-y-6">
      {/* ---- Visual placement gallery (AdSense-style previews) ---- */}
      <Card className="glass-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Eye className="w-4 h-4" /> معرض مواضع الإعلانات — {surface === "web" ? "الموقع" : "التطبيق"}
              </CardTitle>
              <CardDescription>
                تمثيل بصري لكل موضع إعلان داخل شاشته الفعلية. اختر موضعًا لعرضه مكبّرًا.
              </CardDescription>
            </div>
            <NativeSelect value={surface} onChange={(v) => setSurface(v as Surface)} className="w-36">
              <option value="web">Website (web)</option>
              <option value="app">Mobile app (app)</option>
            </NativeSelect>
          </div>
        </CardHeader>
        <CardContent>
          {galleryItems.length ? (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {galleryItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setGalleryKey(item.key)}
                  className={`group relative rounded-lg border p-2 text-right transition-colors ${
                    galleryKey === item.key
                      ? "border-amber-500/70 bg-amber-500/5"
                      : "border-border/60 hover:border-amber-500/40 hover:bg-muted/30"
                  }`}
                >
                  <div className="pointer-events-none flex justify-center">
                    <PlacementPreview placementKey={item.key} surface={surface} />
                  </div>
                  <div className="mt-2 space-y-0.5">
                    <div className="truncate text-xs font-medium">{item.name}</div>
                    <div className="truncate font-mono text-[10px] text-muted-foreground">{item.key}</div>
                    <div className="flex items-center gap-1">
                      {item.active ? (
                        <Badge className="text-[9px] px-1 py-0">active</Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[9px] px-1 py-0">off</Badge>
                      )}
                      <span className="text-[9px] uppercase text-muted-foreground">{item.format}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              لا توجد مواضع معروضة لهذه المنصة بعد — جرّب تحديث المعاينة بعد اختيار المنصة.
            </p>
          )}
        </CardContent>
        {galleryKey && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4"
            onClick={() => setGalleryKey(null)}
          >
            <div
              className="glass-card max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border-border/60 p-5"
              onClick={(e) => e.stopPropagation()}
            >
              {(() => {
                const item = galleryItems.find((g) => g.key === galleryKey);
                return (
                  <>
                    <div className="mb-3 flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-base font-semibold">{item?.name || galleryKey}</h4>
                        <p className="font-mono text-xs text-muted-foreground">{galleryKey}</p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => setGalleryKey(null)}>
                        ✕
                      </Button>
                    </div>
                    <div className="flex justify-center rounded-xl border border-border/60 bg-muted/20 p-4">
                      <PlacementPreview placementKey={galleryKey} surface={surface} />
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">
                      الإطار المتقطع الأصفر يوضح مكان ظهور الإعلان داخل الشاشة.{" "}
                      {item?.active ? (
                        <span className="font-semibold text-emerald-500">هذا الموضع مفعّل حاليًا.</span>
                      ) : (
                        <span>هذا الموضع غير مفعّل حاليًا.</span>
                      )}
                    </p>
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </Card>

      <Card className="glass-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Eye className="w-4 h-4" /> Public config preview
              </CardTitle>
              <CardDescription>
                Exactly what the website / app receives from <code>/api/ads/public?surface={surface}</code> right now
                (secrets removed, edge-cached 30 s). Use this to verify a change before testing live.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => loadPreview(surface)} disabled={loadingPreview}>
                <RefreshCw className={`w-4 h-4 mr-2 ${loadingPreview ? "animate-spin" : ""}`} /> Refresh
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {preview && (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant={preview.enabled ? "default" : "secondary"}>
                  Surface ads: {preview.enabled ? "ENABLED" : "DISABLED"}
                </Badge>
                {preview.testMode && <Badge variant="destructive">Global test mode ON</Badge>}
                <Badge variant="outline">version {preview.version}</Badge>
                <Badge variant="outline">
                  {preview.providers?.length || 0} public provider(s)
                </Badge>
                <Badge variant="outline">
                  {(preview.placements || []).filter((p: any) => p.active).length} / {preview.placements?.length || 0}{" "}
                  active placement(s)
                </Badge>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {preview.providers?.map((p: any) => (
                  <div key={p.id} className="rounded-lg border border-border/60 p-3 text-xs">
                    <div className="font-medium text-sm">
                      {p.name} <span className="font-mono text-muted-foreground">({p.slug})</span>{" "}
                      {p.testMode && <Badge variant="destructive" className="text-[10px]">test mode</Badge>}
                    </div>
                    <pre className="mt-2 text-[11px] whitespace-pre-wrap break-all text-muted-foreground">
                      {JSON.stringify(p.public, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-border/60 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="text-left p-2 font-medium">Placement</th>
                        <th className="text-left p-2 font-medium">Format</th>
                        <th className="text-left p-2 font-medium">Provider</th>
                        <th className="text-left p-2 font-medium">State</th>
                        <th className="text-left p-2 font-medium">Test</th>
                        <th className="text-left p-2 font-medium">Unit IDs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(preview.placements || []).map((p: any) => (
                        <tr key={p.id} className="border-t border-border/40">
                          <td className="p-2">
                            <div className="font-medium">{p.name}</div>
                            <div className="font-mono text-muted-foreground">{p.key}</div>
                          </td>
                          <td className="p-2 uppercase">{p.format}</td>
                          <td className="p-2">{p.provider || "—"}</td>
                          <td className="p-2">
                            {p.active ? (
                              <Badge className="text-[10px]">active</Badge>
                            ) : (
                              <Badge variant="secondary" className="text-[10px]">
                                {p.inactiveReason || "inactive"}
                              </Badge>
                            )}
                          </td>
                          <td className="p-2">{p.testMode ? "yes" : "no"}</td>
                          <td className="p-2 font-mono text-[11px] text-muted-foreground">
                            {[
                              p.unit?.android && `a:${p.unit.android}`,
                              p.unit?.ios && `i:${p.unit.ios}`,
                              p.unit?.web && `w:${p.unit.web}`,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <Button variant="ghost" size="sm" onClick={() => setShowRaw((v) => !v)}>
                  {showRaw ? "Hide" : "Show"} raw JSON
                </Button>
                {showRaw && (
                  <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-background/70 border border-border/60 p-3 text-[11px] font-mono">
                    {JSON.stringify(preview, null, 2)}
                  </pre>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg">Legacy compatibility mirror (app_config)</CardTitle>
              <CardDescription>
                These keys are regenerated automatically for old app builds that still call <code>/api/config</code>.
                Do not edit them manually in Configuration.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={loadLegacy} disabled={loadingLegacy}>
              <RefreshCw className={`w-4 h-4 mr-2 ${loadingLegacy ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <pre className="max-h-80 overflow-auto rounded-lg bg-background/70 border border-border/60 p-3 text-[11px] font-mono">
            {legacy ? JSON.stringify(legacy, null, 2) : "Loading…"}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
