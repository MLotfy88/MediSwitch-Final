import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { formatRelativeTime } from "@/lib/dateUtils";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, Layout, Megaphone, Send, Sparkles, Target, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface Campaign {
    id: number;
    title: string;
    message: string;
    type: string;
    target_audience: string;
    sent_at: string;
    metadata?: any;
}

export default function CampaignCommander() {
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [sending, setSending] = useState(false);
    const [stats, setStats] = useState({ total_users: 0 });
    const [previewCampaign, setPreviewCampaign] = useState<Campaign | null>(null);
    const [formData, setFormData] = useState({
        title: "",
        message: "",
        type: "promotion",
        target_audience: "all",
        action_type: "none",
        action_id: "",
    });

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            setLoading(true);
            const [campaignsData, statsData] = await Promise.all([
                api.getNotifications(),
                api.getStats()
            ]);
            setCampaigns(campaignsData || []);
            setStats(statsData);
        } catch (error) {
            console.error("Error fetching data:", error);
            toast.error("Failed to load data");
        } finally {
            setLoading(false);
        }
    };

    const fetchCampaigns = async () => {
        try {
            const data = await api.getNotifications();
            setCampaigns(data || []);
        } catch (error) {
            console.error("Error fetching campaigns:", error);
            toast.error("Failed to load campaigns");
        }
    };

    const handleSend = async () => {
        if (!formData.title || !formData.message) {
            toast.error("Title and message are required");
            return;
        }

        try {
            setSending(true);
            const metadata = formData.action_type !== 'none' ? {
                action: formData.action_type,
                id: formData.action_id
            } : undefined;

            await api.sendNotification({
                ...formData,
                metadata
            });

            toast.success("Campaign launched successfully! 🚀");
            setDialogOpen(false);
            setFormData({
                title: "",
                message: "",
                type: "promotion",
                target_audience: "all",
                action_type: "none",
                action_id: "",
            });
            fetchData();
        } catch (error) {
            console.error("Error launching campaign:", error);
            toast.error("Failed to launch campaign");
        } finally {
            setSending(false);
        }
    };

    const getStatusColor = (type: string) => {
        switch (type) {
            case 'warning': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
            case 'price_change': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
            case 'promotion': return 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20';
            case 'update': return 'bg-sky-500/10 text-sky-500 border-sky-500/20';
            default: return 'bg-slate-500/10 text-slate-500 border-slate-500/20';
        }
    };

    return (
        <DashboardLayout
            title="Campaign Commander"
            subtitle="Strategize and execute your push notifications and ad campaigns"
        >
            <div className="flex flex-col gap-6">
                {/* Stats Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card className="glass-card border-primary/20">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                                <Target className="w-4 h-4 text-primary" /> Reach
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{loading ? "..." : stats.total_users.toLocaleString()}</div>
                            <p className="text-xs text-muted-foreground mt-1">Active Users</p>
                        </CardContent>
                    </Card>
                    <Card className="glass-card">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-accent" /> Campaigns
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{loading ? "..." : campaigns.length}</div>
                            <p className="text-xs text-muted-foreground mt-1">Total Sent</p>
                        </CardContent>
                    </Card>
                    <Card className="glass-card border-none bg-gradient-to-br from-primary/20 to-accent/20">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2 text-primary">
                                <Megaphone className="w-4 h-4" /> Last Campaign
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{campaigns.length > 0 ? "Sent" : "None"}</div>
                            <p className="text-xs text-muted-foreground mt-1">
                                {campaigns.length > 0 ? formatRelativeTime(campaigns[0].sent_at) : "No campaigns yet"}
                            </p>
                        </CardContent>
                    </Card>
                </div>

                <div className="flex justify-between items-center bg-card p-4 rounded-xl border border-border/50">
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-2">
                            <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
                            System Live
                        </div>
                        <div className="w-px h-4 bg-border" />
                        <div>D1 Database Connected</div>
                    </div>
                    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                        <DialogTrigger asChild>
                            <Button size="lg" className="gradient-primary text-white shadow-lg shadow-primary/20 hover:scale-105 transition-all">
                                <Megaphone className="w-4 h-4 mr-2" />
                                Launch New Campaign
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-[550px] glass-card">
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    <Target className="w-5 h-5 text-primary" />
                                    Campaign Wizard
                                </DialogTitle>
                                <DialogDescription>
                                    Create a high-impact notification and link it to app content.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="grid gap-6 py-4">
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="title" className="text-right">Title</Label>
                                    <Input
                                        id="title"
                                        className="col-span-3"
                                        value={formData.title}
                                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                        placeholder="e.g. New Special Offer! 💊"
                                    />
                                </div>
                                <div className="grid grid-cols-4 items-start gap-4">
                                    <Label htmlFor="message" className="text-right pt-2">Message</Label>
                                    <Textarea
                                        id="message"
                                        className="col-span-3"
                                        rows={3}
                                        value={formData.message}
                                        onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                                        placeholder="Tell your users something important..."
                                    />
                                </div>
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="type" className="text-right">Campaign Type</Label>
                                    <Select
                                        value={formData.type}
                                        onValueChange={(val) => setFormData({ ...formData, type: val })}
                                    >
                                        <SelectTrigger className="col-span-3">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="promotion">Promotion (Featured)</SelectItem>
                                            <SelectItem value="price_change">Price Update (Direct)</SelectItem>
                                            <SelectItem value="update">App System Update</SelectItem>
                                            <SelectItem value="warning">Health Critical Alert</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="action" className="text-right">Landing Action</Label>
                                    <div className="col-span-3 grid grid-cols-2 gap-2">
                                        <Select
                                            value={formData.action_type}
                                            onValueChange={(val) => setFormData({ ...formData, action_type: val })}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="Action Type" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">No Action (Dismiss)</SelectItem>
                                                <SelectItem value="drug">Go to Drug Detail</SelectItem>
                                                <SelectItem value="search">Trigger Search</SelectItem>
                                                <SelectItem value="url">External Link</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <Input
                                            placeholder="ID / Query / URL"
                                            value={formData.action_id}
                                            onChange={(e) => setFormData({ ...formData, action_id: e.target.value })}
                                            disabled={formData.action_type === 'none'}
                                        />
                                    </div>
                                </div>
                            </div>
                            <DialogFooter>
                                <Button variant="ghost" onClick={() => setDialogOpen(false)}>Save Draft</Button>
                                <Button className="gradient-primary" onClick={handleSend} disabled={sending}>
                                    {sending ? "Launching..." : "Launch Campaign"}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>

                {/* History Table */}
                <Card className="glass-card overflow-hidden">
                    <CardHeader className="border-b border-border/50">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Calendar className="w-4 h-4" /> Campaign History
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader className="bg-muted/30">
                                <TableRow>
                                    <TableHead className="w-[200px]">Campaign</TableHead>
                                    <TableHead>Message Preview</TableHead>
                                    <TableHead>Target</TableHead>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <AnimatePresence mode='popLayout'>
                                    {loading ? (
                                        <TableRow>
                                            <TableCell colSpan={6} className="text-center py-20 text-muted-foreground animate-pulse underline-offset-4 decoration-primary">
                                                Scanning frequencies...
                                            </TableCell>
                                        </TableRow>
                                    ) : campaigns.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={6} className="text-center py-20 text-muted-foreground">
                                                No missions registered.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        campaigns.map((c, i) => (
                                            <motion.tr
                                                key={c.id}
                                                initial={{ opacity: 0, x: -10 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                transition={{ delay: i * 0.05 }}
                                                className="group hover:bg-muted/50 transition-colors"
                                            >
                                                <TableCell className="font-semibold">{c.title}</TableCell>
                                                <TableCell className="max-w-[300px] truncate text-muted-foreground text-sm">
                                                    {c.message}
                                                </TableCell>
                                                <TableCell>
                                                    <span className="text-xs px-2 py-1 bg-muted rounded-full font-mono">
                                                        {c.target_audience}
                                                    </span>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge className={getStatusColor(c.type)}>
                                                        {c.type}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex items-center gap-1.5 text-xs text-emerald-500 font-medium">
                                                        <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                                                        Delivered
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground mt-0.5">
                                                        {formatRelativeTime(c.sent_at)}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-primary hover:bg-primary/10"
                                                            onClick={() => setPreviewCampaign(c)}
                                                            title="Preview Campaign"
                                                        >
                                                            <Layout className="w-3.5 h-3.5" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-emerald-500 hover:text-emerald-600 hover:bg-emerald-500/10"
                                                            onClick={async () => {
                                                                if (confirm(`Are you sure you want to resend the notification "${c.title}"?`)) {
                                                                    try {
                                                                        let metadataParsed = null;
                                                                        if (c.metadata) {
                                                                            try {
                                                                                metadataParsed = typeof c.metadata === 'string' ? JSON.parse(c.metadata) : c.metadata;
                                                                            } catch (_) {}
                                                                        }
                                                                        await api.sendNotification({
                                                                            title: c.title,
                                                                            message: c.message,
                                                                            type: c.type,
                                                                            target_audience: c.target_audience,
                                                                            metadata: metadataParsed
                                                                        });
                                                                        toast.success("Notification resent successfully");
                                                                        fetchData();
                                                                    } catch (e) {
                                                                        toast.error("Failed to resend notification");
                                                                    }
                                                                }
                                                            }}
                                                            title="Resend Campaign"
                                                        >
                                                            <Send className="w-3.5 h-3.5" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                                                            onClick={async () => {
                                                                if (confirm("Are you sure you want to delete this notification campaign?")) {
                                                                    try {
                                                                        await api.deleteNotification(c.id);
                                                                        toast.success("Campaign deleted successfully");
                                                                        fetchData();
                                                                    } catch (e) {
                                                                        toast.error("Failed to delete campaign");
                                                                    }
                                                                }
                                                            }}
                                                            title="Delete Campaign"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </motion.tr>
                                        ))
                                    )}
                                </AnimatePresence>
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            {/* Campaign Preview Dialog */}
            <Dialog open={!!previewCampaign} onOpenChange={open => !open && setPreviewCampaign(null)}>
                <DialogContent className="sm:max-w-[400px] glass-card">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Layout className="w-5 h-5 text-primary" />
                            Campaign Dispatch Preview
                        </DialogTitle>
                        <DialogDescription>
                            Simulated device notification rendering.
                        </DialogDescription>
                    </DialogHeader>

                    {previewCampaign && (
                        <div className="py-6 flex justify-center">
                            {/* Simulated iPhone/Android Notification Card */}
                            <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl text-left relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-1 h-full bg-primary" />
                                <div className="flex justify-between items-start mb-2">
                                    <div className="flex items-center gap-2">
                                        <div className="w-5 h-5 rounded-md gradient-primary flex items-center justify-center text-[9px] font-bold text-white">M</div>
                                        <span className="text-[11px] font-semibold text-slate-400 tracking-wide uppercase">MediSwitch</span>
                                    </div>
                                    <span className="text-[10px] text-slate-500 font-mono">now</span>
                                </div>
                                <h4 className="font-bold text-sm text-slate-100">{previewCampaign.title}</h4>
                                <p className="text-xs text-slate-300 mt-1 leading-relaxed">{previewCampaign.message}</p>
                                
                                {previewCampaign.metadata && (
                                    <div className="mt-3 pt-2.5 border-t border-slate-800/60 flex items-center gap-1.5 text-[10px] text-primary font-semibold">
                                        <span className="bg-primary/10 px-1.5 py-0.5 rounded uppercase">
                                            Action: {typeof previewCampaign.metadata === 'string' ? JSON.parse(previewCampaign.metadata).action : previewCampaign.metadata.action || 'view'}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <Button className="w-full" onClick={() => setPreviewCampaign(null)}>Close Preview</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </DashboardLayout>
    );
}
