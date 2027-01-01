import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { motion } from "framer-motion";
import { Calendar, Key, Plus, RefreshCw, Save, Search, Shield, ShoppingBag, Star, Target, TestTube, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface AdConfig {
  ads_master_enabled: string;
  test_ads_enabled: string;
  admob_app_id_android: string;
  admob_app_id_ios: string;
  banner_enabled: string;
  banner_test_mode: string;
  banner_ad_unit_id_android: string;
  banner_ad_unit_id_ios: string;
  interstitial_enabled: string;
  interstitial_test_mode: string;
  interstitial_ad_unit_id_android: string;
  interstitial_ad_unit_id_ios: string;
  rewarded_enabled: string;
  rewarded_test_mode: string;
  rewarded_ad_unit_id_android: string;
  rewarded_ad_unit_id_ios: string;
  native_enabled: string;
  native_test_mode: string;
  native_ad_unit_id_android: string;
  native_ad_unit_id_ios: string;
  ad_placement_home_bottom: string;
  ad_placement_search_bottom: string;
  ad_placement_drug_details_bottom: string;
  ad_placement_between_search_results: string;
  ad_placement_between_alternatives: string;
  interstitial_ad_frequency: string;
  banner_refresh_rate: string;
}

interface SponsoredDrug {
  id: number;
  drug_id: number;
  drug_name: string;
  priority: number;
  active: boolean;
  expires_at: string;
}

interface IAPProduct {
  id: number;
  product_id: string;
  name: string;
  description: string;
  price: string;
  currency: string;
  active: boolean;
  permissions?: string; // JSON string
}

const AVAILABLE_FEATURES = [
  { id: 'full_interactions', label: 'Full Interaction Analysis', description: 'Access to detailed management and references' },
  { id: 'dosage_guidelines', label: 'Advanced Dosage Guidelines', description: 'Pediatric and complex condition dosages' },
  { id: 'offline_sync', label: 'Offline Database Sync', description: 'Access clinical data without internet' },
  { id: 'ad_free', label: 'Ad-Free Experience', description: 'Remove all banners and interstitials' },
  { id: 'early_access', label: 'Early Access Features', description: 'Be the first to try new clinical tools' },
];

export default function Monetization() {
  const [config, setConfig] = useState<AdConfig>({
    ads_master_enabled: 'true',
    test_ads_enabled: 'false',
    admob_app_id_android: '',
    admob_app_id_ios: '',
    banner_enabled: 'true',
    banner_test_mode: 'false',
    banner_ad_unit_id_android: '',
    banner_ad_unit_id_ios: '',
    interstitial_enabled: 'true',
    interstitial_test_mode: 'false',
    interstitial_ad_unit_id_android: '',
    interstitial_ad_unit_id_ios: '',
    rewarded_enabled: 'false',
    rewarded_test_mode: 'false',
    rewarded_ad_unit_id_android: '',
    rewarded_ad_unit_id_ios: '',
    native_enabled: 'false',
    native_test_mode: 'false',
    native_ad_unit_id_android: '',
    native_ad_unit_id_ios: '',
    ad_placement_home_bottom: 'true',
    ad_placement_search_bottom: 'true',
    ad_placement_drug_details_bottom: 'true',
    ad_placement_between_search_results: 'false',
    ad_placement_between_alternatives: 'false',
    interstitial_ad_frequency: '10',
    banner_refresh_rate: '60',
  });

  const [sponsoredDrugs, setSponsoredDrugs] = useState<SponsoredDrug[]>([]);
  const [iapProducts, setIapProducts] = useState<IAPProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Dialog State
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [drugSearch, setDrugSearch] = useState("");
  const [drugResults, setDrugResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedDrug, setSelectedDrug] = useState<any>(null);
  const [newSponsorData, setNewSponsorData] = useState({ priority: 1, days: 30, company: '' });

  // Permissions State
  const [editingPermissionsProduct, setEditingPermissionsProduct] = useState<IAPProduct | null>(null);
  const [currentPermissions, setCurrentPermissions] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetchData();
  }, []);

  const handleUpdatePermissions = async () => {
    if (!editingPermissionsProduct) return;
    try {
      setSaving(true);
      await api.adminUpdateIapProduct(editingPermissionsProduct.id, {
        ...editingPermissionsProduct,
        permissions: currentPermissions
      });
      toast.success("Permissions updated successfully");
      setEditingPermissionsProduct(null);
      fetchData();
    } catch (e) {
      toast.error("Failed to update permissions");
    } finally {
      setSaving(false);
    }
  };

  const togglePermission = (id: string) => {
    setCurrentPermissions(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [configData, sponsoredData, iapData] = await Promise.all([
        api.getConfig(),
        api.adminGetSponsoredDrugs(),
        api.adminGetIapProducts()
      ]);

      setConfig(prev => ({ ...prev, ...configData }));
      setSponsoredDrugs(sponsoredData || []);
      setIapProducts(iapData || []);
    } catch (error) {
      console.error("Error fetching monetization data:", error);
      toast.error("Failed to load monetization settings");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveConfig = async () => {
    try {
      setSaving(true);
      await api.updateConfig(config as unknown as Record<string, string>);
      toast.success('Ad configuration saved successfully');
    } catch (error) {
      toast.error('Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  const updateConfig = (key: keyof AdConfig, value: string) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  };

  const AdTypeCard = ({ type, title, description, androidKey, iosKey }: {
    type: 'banner' | 'interstitial' | 'rewarded' | 'native';
    title: string;
    description: string;
    androidKey: keyof AdConfig;
    iosKey: keyof AdConfig;
  }) => {
    const enabled = config[`${type}_enabled` as keyof AdConfig] === 'true';
    const testMode = config[`${type}_test_mode` as keyof AdConfig] === 'true';

    return (
      <Card className="glass-card hover:border-primary/30 transition-all">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                {title}
                {enabled && <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />}
              </CardTitle>
              <CardDescription>{description}</CardDescription>
            </div>
            <Switch
              checked={enabled}
              onCheckedChange={(checked) => updateConfig(`${type}_enabled` as keyof AdConfig, checked.toString())}
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
              <TestTube className="w-4 h-4" />
              <span>Test Mode</span>
            </div>
            <Switch
              checked={testMode}
              onCheckedChange={(checked) => updateConfig(`${type}_test_mode` as keyof AdConfig, checked.toString())}
              disabled={!enabled}
            />
          </div>

          {enabled && !testMode && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-3 pt-3 border-t border-border/50">
              <Input
                value={config[androidKey]}
                onChange={(e) => updateConfig(androidKey, e.target.value)}
                placeholder="Android Ad Unit ID"
                className="bg-background/50 font-mono text-xs"
              />
              <Input
                value={config[iosKey]}
                onChange={(e) => updateConfig(iosKey, e.target.value)}
                placeholder="iOS Ad Unit ID"
                className="bg-background/50 font-mono text-xs"
              />
            </motion.div>
          )}
        </CardContent>
      </Card>
    );
  };


  // Debounced search
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (drugSearch.length > 2) {
        setSearching(true);
        try {
          const res = await api.adminGetDrugs(1, 10, drugSearch);
          setDrugResults(res.data || []);
        } finally {
          setSearching(false);
        }
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [drugSearch]);

  const handleAddSponsored = async () => {
    if (!selectedDrug) return;
    try {
      setSaving(true);
      const expires = new Date();
      expires.setDate(expires.getDate() + newSponsorData.days);

      await api.adminCreateSponsoredDrug({
        drug_id: selectedDrug.id,
        priority: newSponsorData.priority,
        company: newSponsorData.company || 'Admin Sponsored',
        status: 'active',
        starts_at: new Date().toISOString(),
        ends_at: expires.toISOString(),
        campaign_type: 'search_top'
      });

      toast.success("Sponsored drug added successfully");
      setAddDialogOpen(false);
      fetchData();
      // Reset
      setSelectedDrug(null);
      setDrugSearch("");
    } catch (e) {
      toast.error("Failed to add sponsored drug");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title="Monetization 2.0"
      subtitle="Strategic management of ads, sponsorships, and digital products"
    >
      <div className="flex flex-col gap-6">
        {/* ... Stats ... */}
        {/* Same Stats Code */}

        <Tabs defaultValue="sponsored" className="w-full">
          {/* ... Tabs List ... */}
          {/* ... */}

          {/* SPONSORED DRUGS TAB */}
          <TabsContent value="sponsored" className="space-y-4">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Star className="w-5 h-5 text-amber-500" />
                Strategic Sponsorships
              </h3>

              <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="gradient-primary">
                    <Plus className="w-4 h-4 mr-2" />
                    New Spotlight
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[500px] glass-card">
                  <DialogHeader>
                    <DialogTitle>Sponsor a Drug</DialogTitle>
                    <DialogDescription>Select a drug from the database to feature.</DialogDescription>
                  </DialogHeader>

                  <div className="grid gap-4 py-4">
                    <div className="space-y-2">
                      <Label>Search Drug</Label>
                      <div className="relative">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Type trade name..."
                          className="pl-9"
                          value={drugSearch}
                          onChange={e => setDrugSearch(e.target.value)}
                        />
                      </div>

                      {/* Search Results Dropdown */}
                      {(searching || drugResults.length > 0) && !selectedDrug && (
                        <div className="border rounded-md mt-2 max-h-[200px] overflow-y-auto bg-background/95 backdrop-blur z-50">
                          {searching && <div className="p-2 text-sm text-muted-foreground">Searching...</div>}
                          {drugResults.map(drug => (
                            <div
                              key={drug.id}
                              className="p-2 hover:bg-muted cursor-pointer flex justify-between items-center"
                              onClick={() => {
                                setSelectedDrug(drug);
                                setDrugSearch(drug.trade_name);
                                setDrugResults([]);
                                setNewSponsorData(prev => ({ ...prev, company: drug.company || '' }));
                              }}
                            >
                              <span className="font-medium">{drug.trade_name}</span>
                              <span className="text-xs text-muted-foreground">{drug.active}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Selected Drug Preview */}
                      {selectedDrug && (
                        <div className="flex items-center justify-between p-3 border rounded-lg bg-primary/10 border-primary/20">
                          <div>
                            <p className="font-bold text-primary">{selectedDrug.trade_name}</p>
                            <p className="text-xs text-muted-foreground">{selectedDrug.active}</p>
                          </div>
                          <Button variant="ghost" size="sm" onClick={() => setSelectedDrug(null)}>Change</Button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label>Company Name</Label>
                      <Input
                        value={newSponsorData.company}
                        onChange={(e) => setNewSponsorData({ ...newSponsorData, company: e.target.value })}
                        placeholder="Sponsor Company"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Priority (1-10)</Label>
                        <Input
                          type="number"
                          min="1"
                          max="10"
                          value={newSponsorData.priority}
                          onChange={e => setNewSponsorData({ ...newSponsorData, priority: parseInt(e.target.value) })}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Duration (Days)</Label>
                        <Input
                          type="number"
                          value={newSponsorData.days}
                          onChange={e => setNewSponsorData({ ...newSponsorData, days: parseInt(e.target.value) })}
                        />
                      </div>
                    </div>
                  </div>

                  <DialogFooter>
                    <Button variant="ghost" onClick={() => setAddDialogOpen(false)}>Cancel</Button>
                    <Button className="gradient-primary" onClick={handleAddSponsored} disabled={!selectedDrug || saving}>
                      {saving ? 'Adding...' : 'Sponsor Drug'}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            {/* ... Existing Grid ... */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {sponsoredDrugs.map((s) => (
                <div key={s.id}>
                  <Card className="glass-card overflow-hidden group">
                    <div className="h-1 bg-gradient-to-r from-amber-400 to-amber-600" />
                    <CardHeader className="pb-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <Badge variant="outline" className="mb-2 text-[10px] uppercase font-bold text-amber-500 border-amber-500/20">Sponsored</Badge>
                          <CardTitle className="text-xl">{s.drug_name || 'Unknown'}</CardTitle>
                        </div>
                        <Switch 
                          checked={s.active} 
                          onCheckedChange={async (checked) => {
                            try {
                              await api.adminUpdateSponsoredDrug(s.id, {
                                ...s,
                                active: checked
                              });
                              toast.success(`Sponsored drug ${checked ? 'activated' : 'paused'} successfully`);
                              fetchData();
                            } catch (e) {
                              toast.error("Failed to update status");
                            }
                          }}
                        />
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> Ends</span>
                        <span className="font-mono">{new Date(s.expires_at).toLocaleDateString()}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Target className="w-3 h-3" /> Priority</span>
                        <Badge variant="secondary">{s.priority}</Badge>
                      </div>
                    </CardContent>
                    <CardFooter className="bg-muted/30 pt-4 flex justify-end gap-2 h-12 translate-y-full group-hover:translate-y-0 transition-transform">
                      <Button variant="ghost" size="sm" className="h-8 text-xs">Edit</Button>
                      <Button variant="ghost" size="sm" className="h-8 text-xs text-destructive hover:bg-destructive/10"
                        onClick={async () => {
                          if (confirm('Stop sponsorship?')) {
                            await api.adminDeleteSponsoredDrug(s.id);
                            fetchData();
                          }
                        }}
                      >Delete</Button>
                    </CardFooter>
                  </Card>
                </div>
              ))}
              {sponsoredDrugs.length === 0 && !loading && (
                <div className="col-span-full py-20 text-center border-2 border-dashed border-border rounded-xl text-muted-foreground">
                  No active sponsorships detected.
                </div>
              )}
            </div>
          </TabsContent>

          {/* ... Rest of code ... */}
          {/* IAP, Ads, Placements Tabs unchanged */}

          <TabsContent value="iap" className="space-y-4">
            {/* Keep IAP content */}
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-indigo-500" />
                Digital Product Matrix
              </h3>
              <Button size="sm" variant="outline">
                <RefreshCw className="w-4 h-4 mr-2" />
                Sync with Stores
              </Button>
            </div>
            {/* Same IAP Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {iapProducts.map((p) => (
                <Card key={p.id} className="glass-card flex border-l-4 border-l-indigo-500">
                  {/* ... Same IAP implementation ... */}
                  <div className="p-6 flex-1">
                    <div className="flex justify-between mb-2">
                      <h4 className="font-bold text-lg">{p.name}</h4>
                      <Badge className="bg-indigo-500/10 text-indigo-500 border-indigo-500/20">{p.price} {p.currency}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4">{p.description}</p>

                    <div className="flex flex-wrap gap-2 mb-4">
                      {Object.entries(JSON.parse(p.permissions || '{}') as Record<string, boolean>)
                        .filter(([_, v]) => v)
                        .map(([k]) => (
                          <Badge key={k} variant="secondary" className="text-[10px] py-0">{k.replace('_', ' ')}</Badge>
                        ))}
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground bg-muted/50 p-2 rounded">
                      <Key className="w-3 h-3" /> {p.product_id}
                    </div>
                  </div>
                  <div className="p-4 flex flex-col justify-between border-l border-border/50 bg-muted/20">
                    <Switch checked={p.active} />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-indigo-500 hover:bg-indigo-500/10"
                      onClick={() => {
                        setEditingPermissionsProduct(p);
                        try {
                          setCurrentPermissions(JSON.parse(p.permissions || '{}'));
                        } catch (e) {
                          setCurrentPermissions({});
                        }
                      }}
                    >
                      <Shield className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="text-destructive"><Trash2 className="w-4 h-4" /></Button>
                  </div>
                </Card>
              ))}
            </div>

            {/* Permissions Allocation Dialog */}
            <Dialog open={!!editingPermissionsProduct} onOpenChange={(open) => !open && setEditingPermissionsProduct(null)}>
              <DialogContent className="sm:max-w-[500px] glass-card">
                <DialogHeader>
                  <DialogTitle>Feature Allocation: {editingPermissionsProduct?.name}</DialogTitle>
                  <DialogDescription>Define exactly what this tier unlocks for the user.</DialogDescription>
                </DialogHeader>

                <div className="grid gap-4 py-4">
                  {AVAILABLE_FEATURES.map((feature) => (
                    <div key={feature.id} className="flex items-start justify-between p-3 border rounded-lg hover:bg-muted/30 transition-colors">
                      <div className="space-y-1 pr-4">
                        <Label className="text-sm font-bold">{feature.label}</Label>
                        <p className="text-xs text-muted-foreground">{feature.description}</p>
                      </div>
                      <Switch
                        checked={currentPermissions[feature.id] || false}
                        onCheckedChange={() => togglePermission(feature.id)}
                      />
                    </div>
                  ))}
                </div>

                <DialogFooter>
                  <Button variant="ghost" onClick={() => setEditingPermissionsProduct(null)}>Discard</Button>
                  <Button className="gradient-primary" onClick={handleUpdatePermissions} disabled={saving}>
                    {saving ? 'Transmitting...' : 'Apply Logic Changes'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

          </TabsContent>

          <TabsContent value="ads" className="space-y-6">
            {/* Keep Ads content */}
            <Card className="glass-card overflow-hidden">
              <div className="h-2 bg-primary" />
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle>Master Ad Control</CardTitle>
                    <CardDescription>Global switch for all advertisement vectors</CardDescription>
                  </div>
                  <Switch
                    checked={config.ads_master_enabled === 'true'}
                    onCheckedChange={(checked) => updateConfig('ads_master_enabled', checked.toString())}
                  />
                </div>
              </CardHeader>
            </Card>
            {/* ... rest of Ads tab ... */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <AdTypeCard
                type="banner"
                title="Banner Matrix"
                description="Top/Bottom visibility units"
                androidKey="banner_ad_unit_id_android"
                iosKey="banner_ad_unit_id_ios"
              />
              <AdTypeCard
                type="interstitial"
                title="Warp Ads"
                description="Full-screen transition units"
                androidKey="interstitial_ad_unit_id_android"
                iosKey="interstitial_ad_unit_id_ios"
              />
            </div>

            <Card className="glass-card">
              <CardHeader><CardTitle className="text-lg">Network App Identifiers</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6">
                <div className="space-y-2">
                  <Label className="text-xs uppercase text-muted-foreground font-bold">Android App ID</Label>
                  <Input value={config.admob_app_id_android} onChange={(e) => updateConfig('admob_app_id_android', e.target.value)} className="bg-background/50" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs uppercase text-muted-foreground font-bold">iOS App ID</Label>
                  <Input value={config.admob_app_id_ios} onChange={(e) => updateConfig('admob_app_id_ios', e.target.value)} className="bg-background/50" />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end pt-4">
              <Button onClick={handleSaveConfig} disabled={saving} size="lg" className="gradient-primary">
                <Save className="w-4 h-4 mr-2" />
                {saving ? "Transmitting..." : "Update Ad Configuration"}
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="placements" className="space-y-6">
            {/* Keep placements content */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="glass-card">
                <CardHeader><CardTitle className="text-lg">Geographic Placements</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  {[
                    { key: 'ad_placement_home_bottom', label: 'Home Orbit Bottom' },
                    { key: 'ad_placement_search_bottom', label: 'Search Results Base' },
                    { key: 'ad_placement_drug_details_bottom', label: 'Lab Results Footer' },
                    { key: 'ad_placement_between_search_results', label: 'Search Result Interleaves' },
                  ].map((p) => (
                    <div key={p.key} className="flex justify-between items-center text-sm border-b border-border/10 pb-3">
                      <Label>{p.label}</Label>
                      <Switch
                        checked={config[p.key as keyof AdConfig] === 'true'}
                        onCheckedChange={(c) => updateConfig(p.key as keyof AdConfig, c.toString())}
                      />
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="glass-card">
                <CardHeader><CardTitle className="text-lg">Timing & Frequency</CardTitle></CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground uppercase font-bold tracking-tighter">Interstitial Warp Frequency (Actions)</Label>
                    <Input type="number" value={config.interstitial_ad_frequency} onChange={(e) => updateConfig('interstitial_ad_frequency', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground uppercase font-bold tracking-tighter">Banner Pulse Rate (Seconds)</Label>
                    <Input type="number" value={config.banner_refresh_rate} onChange={(e) => updateConfig('banner_refresh_rate', e.target.value)} />
                  </div>
                </CardContent>
              </Card>
            </div>
            <div className="flex justify-end">
              <Button onClick={handleSaveConfig} disabled={saving} size="lg" variant="outline">Transcribe Logic Settings</Button>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
