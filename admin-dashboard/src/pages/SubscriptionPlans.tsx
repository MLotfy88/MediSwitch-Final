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
import { api } from "@/lib/api";
import { Key, Plus, RefreshCw, Save, Shield, ShoppingBag, Trash2, Edit2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface IAPProduct {
  id: number;
  product_id: string;
  name: string;
  description: string;
  price: string;
  currency: string;
  duration_days: number;
  status: string;
  active?: boolean;
  tier: string;
  permissions?: string; // JSON string
}

const AVAILABLE_FEATURES = [
  { id: 'full_interactions', label: 'Full Interaction Analysis', description: 'Access to detailed management and references' },
  { id: 'dosage_guidelines', label: 'Advanced Dosage Guidelines', description: 'Pediatric and complex condition dosages' },
  { id: 'offline_sync', label: 'Offline Database Sync', description: 'Access clinical data without internet' },
  { id: 'ad_free', label: 'Ad-Free Experience', description: 'Remove all banners and interstitials' },
  { id: 'early_access', label: 'Early Access Features', description: 'Be the first to try new clinical tools' },
];

export default function SubscriptionPlans() {
  const [iapProducts, setIapProducts] = useState<IAPProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Dialogs
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<IAPProduct | null>(null);
  const [editingPermissionsProduct, setEditingPermissionsProduct] = useState<IAPProduct | null>(null);
  const [currentPermissions, setCurrentPermissions] = useState<Record<string, boolean>>({});

  // Form State
  const [formData, setFormData] = useState({
    product_id: "",
    name: "",
    description: "",
    price: "",
    currency: "EGP",
    duration_days: 30,
    tier: "premium",
    status: "active"
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const iapData = await api.adminGetIapProducts();
      setIapProducts(iapData || []);
    } catch (error) {
      console.error("Error fetching subscription plans:", error);
      toast.error("Failed to load subscription plans");
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!formData.product_id || !formData.name || !formData.price) {
      toast.error("All basic fields are required");
      return;
    }
    try {
      setSaving(true);
      await api.adminCreateIapProduct({
        ...formData,
        permissions: {}
      });
      toast.success("Subscription plan created successfully");
      setAddDialogOpen(false);
      setFormData({
        product_id: "",
        name: "",
        description: "",
        price: "",
        currency: "EGP",
        duration_days: 30,
        tier: "premium",
        status: "active"
      });
      fetchData();
    } catch (e) {
      toast.error("Failed to create plan");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!editingProduct) return;
    try {
      setSaving(true);
      await api.adminUpdateIapProduct(editingProduct.id, editingProduct);
      toast.success("Subscription plan updated successfully");
      setEditingProduct(null);
      fetchData();
    } catch (e) {
      toast.error("Failed to update plan");
    } finally {
      setSaving(false);
    }
  };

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

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this subscription plan?")) return;
    try {
      await api.adminDeleteIapProduct(id);
      toast.success("Plan deleted successfully");
      fetchData();
    } catch (e) {
      toast.error("Failed to delete plan");
    }
  };

  const handleToggleActive = async (product: IAPProduct, active: boolean) => {
    try {
      const updatedStatus = active ? "active" : "inactive";
      await api.adminUpdateIapProduct(product.id, {
        ...product,
        status: updatedStatus
      });
      toast.success(`Plan marked as ${updatedStatus}`);
      setIapProducts(prev =>
        prev.map(p => (p.id === product.id ? { ...p, status: updatedStatus } : p))
      );
    } catch (e) {
      toast.error("Failed to update status");
    }
  };

  const togglePermission = (id: string) => {
    setCurrentPermissions(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <DashboardLayout
      title="Subscription Plans"
      subtitle="Configure paid subscription packages and permissions gating"
    >
      <div className="flex flex-col gap-6">
        <div className="flex justify-between items-center bg-card p-4 rounded-xl border border-border/50">
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-primary" />
              <span>Digital Store Matrix</span>
            </div>
            <div className="w-px h-4 bg-border" />
            <div>{iapProducts.length} Active Tiers</div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={fetchData}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>
            <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gradient-primary">
                  <Plus className="w-4 h-4 mr-2" />
                  New Package
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[500px] glass-card">
                <DialogHeader>
                  <DialogTitle>Create Subscription Package</DialogTitle>
                  <DialogDescription>Define a new package to be listed in app stores.</DialogDescription>
                </DialogHeader>

                <div className="grid gap-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="product_id">Product ID (Google Play / App Store ID)</Label>
                    <Input
                      id="product_id"
                      value={formData.product_id}
                      onChange={e => setFormData({ ...formData, product_id: e.target.value })}
                      placeholder="e.g. com.mediswitch.premium_monthly"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Plan Name</Label>
                      <Input
                        id="name"
                        value={formData.name}
                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                        placeholder="e.g. Premium Monthly"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="tier">Tier Key</Label>
                      <Input
                        id="tier"
                        value={formData.tier}
                        onChange={e => setFormData({ ...formData, tier: e.target.value })}
                        placeholder="e.g. premium"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Input
                      id="description"
                      value={formData.description}
                      onChange={e => setFormData({ ...formData, description: e.target.value })}
                      placeholder="What this tier offers..."
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="price">Price</Label>
                      <Input
                        id="price"
                        type="number"
                        value={formData.price}
                        onChange={e => setFormData({ ...formData, price: e.target.value })}
                        placeholder="e.g. 99"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="duration_days">Duration (Days)</Label>
                      <Input
                        id="duration_days"
                        type="number"
                        value={formData.duration_days}
                        onChange={e => setFormData({ ...formData, duration_days: parseInt(e.target.value) || 30 })}
                      />
                    </div>
                  </div>
                </div>

                <DialogFooter>
                  <Button variant="ghost" onClick={() => setAddDialogOpen(false)}>Cancel</Button>
                  <Button className="gradient-primary" onClick={handleCreate} disabled={saving}>
                    {saving ? 'Creating...' : 'Create Plan'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Packages Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {iapProducts.map((p) => {
            const isPlanActive = p.status === 'active';
            let permissionsObj: Record<string, boolean> = {};
            try {
              permissionsObj = JSON.parse(p.permissions || '{}');
            } catch (e) {}

            return (
              <Card key={p.id} className="glass-card flex flex-col border-l-4 border-l-primary hover:border-primary/50 transition-all group relative overflow-hidden">
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <CardTitle className="text-xl font-bold">{p.name}</CardTitle>
                      <CardDescription className="font-mono text-xs mt-1 flex items-center gap-1">
                        <Key className="w-3 h-3" /> {p.product_id}
                      </CardDescription>
                    </div>
                    <Switch
                      checked={isPlanActive}
                      onCheckedChange={(checked) => handleToggleActive(p, checked)}
                    />
                  </div>
                </CardHeader>

                <CardContent className="flex-1 space-y-4">
                  <div>
                    <span className="text-2xl font-black text-foreground">{p.price}</span>
                    <span className="text-xs text-muted-foreground ml-1">{p.currency || 'EGP'} / {p.duration_days} Days</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{p.description || 'No description provided'}</p>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">Unlocked Perks:</span>
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(permissionsObj)
                        .filter(([_, v]) => v)
                        .map(([k]) => (
                          <Badge key={k} variant="secondary" className="text-[10px] capitalize py-0">
                            {k.replace('_', ' ')}
                          </Badge>
                        ))}
                      {Object.entries(permissionsObj).filter(([_, v]) => v).length === 0 && (
                        <span className="text-xs text-muted-foreground italic">None (Baseline features only)</span>
                      )}
                    </div>
                  </div>
                </CardContent>

                <CardFooter className="border-t border-border/50 bg-muted/20 py-3 flex justify-between gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs flex items-center gap-1.5"
                    onClick={() => {
                      setEditingPermissionsProduct(p);
                      try {
                        setCurrentPermissions(JSON.parse(p.permissions || '{}'));
                      } catch (e) {
                        setCurrentPermissions({});
                      }
                    }}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Perks & Rules
                  </Button>

                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      onClick={() => setEditingProduct(p)}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:bg-destructive/10"
                      onClick={() => handleDelete(p.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            );
          })}

          {iapProducts.length === 0 && !loading && (
            <div className="col-span-full py-20 text-center border-2 border-dashed border-border rounded-xl text-muted-foreground bg-card">
              No packages configured. Click "New Package" to build one.
            </div>
          )}
        </div>
      </div>

      {/* Edit General Info Dialog */}
      <Dialog open={!!editingProduct} onOpenChange={open => !open && setEditingProduct(null)}>
        <DialogContent className="sm:max-w-[500px] glass-card">
          <DialogHeader>
            <DialogTitle>Edit Subscription Plan</DialogTitle>
            <DialogDescription>Modify plan basic configuration fields.</DialogDescription>
          </DialogHeader>

          {editingProduct && (
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="edit_product_id">Product ID</Label>
                <Input
                  id="edit_product_id"
                  value={editingProduct.product_id}
                  onChange={e => setEditingProduct({ ...editingProduct, product_id: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit_name">Plan Name</Label>
                  <Input
                    id="edit_name"
                    value={editingProduct.name}
                    onChange={e => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit_tier">Tier Key</Label>
                  <Input
                    id="edit_tier"
                    value={editingProduct.tier}
                    onChange={e => setEditingProduct({ ...editingProduct, tier: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit_description">Description</Label>
                <Input
                  id="edit_description"
                  value={editingProduct.description}
                  onChange={e => setEditingProduct({ ...editingProduct, description: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit_price">Price</Label>
                  <Input
                    id="edit_price"
                    type="number"
                    value={editingProduct.price}
                    onChange={e => setEditingProduct({ ...editingProduct, price: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit_duration">Duration (Days)</Label>
                  <Input
                    id="edit_duration"
                    type="number"
                    value={editingProduct.duration_days}
                    onChange={e => setEditingProduct({ ...editingProduct, duration_days: parseInt(e.target.value) || 30 })}
                  />
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditingProduct(null)}>Cancel</Button>
            <Button className="gradient-primary" onClick={handleUpdate} disabled={saving}>
              {saving ? 'Saving...' : 'Apply Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Permissions Dialog */}
      <Dialog open={!!editingPermissionsProduct} onOpenChange={open => !open && setEditingPermissionsProduct(null)}>
        <DialogContent className="sm:max-w-[500px] glass-card">
          <DialogHeader>
            <DialogTitle>Gating Controls: {editingPermissionsProduct?.name}</DialogTitle>
            <DialogDescription>Grant features and toggle security switches for this premium tier.</DialogDescription>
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
    </DashboardLayout>
  );
}
