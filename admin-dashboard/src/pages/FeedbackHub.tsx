import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/lib/api";
import { formatRelativeTime } from "@/lib/dateUtils";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Clock, Filter, Mail, Search, User } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface Feedback {
    id: number;
    user_id?: string;
    name?: string;
    email?: string;
    subject?: string;
    message: string;
    status: string;
    created_at: string;
}

export default function FeedbackHub() {
    const [feedback, setFeedback] = useState<Feedback[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState("all");
    const [search, setSearch] = useState("");

    useEffect(() => {
        fetchFeedback();
    }, []);

    const fetchFeedback = async () => {
        try {
            setLoading(true);
            const data = await api.adminGetFeedback();
            setFeedback(data || []);
        } catch (error) {
            console.error("Error fetching feedback:", error);
            toast.error("Failed to load feedback");
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateStatus = async (id: number, status: string) => {
        try {
            await api.adminUpdateFeedback(id, status);
            toast.success(`Feedback marked as ${status}`);
            setFeedback(feedback.map(f => f.id === id ? { ...f, status } : f));
        } catch (error) {
            toast.error("Failed to update status");
        }
    };

    const filteredFeedback = feedback.filter(
        f =>
            (filter === "all" || f.status === filter) &&
            (!search.trim() ||
                (f.message || "").toLowerCase().includes(search.toLowerCase()) ||
                (f.subject || "").toLowerCase().includes(search.toLowerCase()) ||
                (f.name || "").toLowerCase().includes(search.toLowerCase()) ||
                (f.email || "").toLowerCase().includes(search.toLowerCase())),
    );

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'resolved': return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
            case 'pending': return <Clock className="w-4 h-4 text-amber-500" />;
            case 'reviewed': return <AlertCircle className="w-4 h-4 text-sky-500" />;
            default: return <Clock className="w-4 h-4 text-slate-500" />;
        }
    };

    return (
        <DashboardLayout
            title="Feedback Hub"
            subtitle="Manage user requests, suggestions and bug reports"
        >
            <div className="flex flex-col gap-6">
                {/* Header Controls */}
                <div className="flex flex-col md:flex-row justify-between gap-4 bg-card p-4 rounded-xl border border-border/50">
                    <div className="flex items-center gap-2 bg-muted px-3 py-2 rounded-lg w-full md:w-96">
                        <Search className="w-4 h-4 text-muted-foreground" />
                        <input
                            placeholder="ابحث في الرسائل..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="bg-transparent border-none outline-none text-sm w-full"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-muted-foreground mr-2" />
                        {['all', 'pending', 'reviewed', 'resolved'].map((s) => (
                            <Button
                                key={s}
                                variant={filter === s ? "secondary" : "ghost"}
                                size="sm"
                                onClick={() => setFilter(s)}
                                className="capitalize"
                            >
                                {s}
                            </Button>
                        ))}
                    </div>
                </div>

                {/* Feedback List */}
                <div className="grid grid-cols-1 gap-4">
                    <AnimatePresence mode='popLayout'>
                        {loading ? (
                            <div className="text-center py-20 text-muted-foreground animate-pulse">
                                Tuning in to user frequencies...
                            </div>
                        ) : filteredFeedback.length === 0 ? (
                            <div className="text-center py-20 text-muted-foreground">
                                No feedback found for this filter.
                            </div>
                        ) : (
                            filteredFeedback.map((f, i) => (
                                <motion.div
                                    key={f.id}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: i * 0.05 }}
                                >
                                    <Card className="glass-card hover:border-primary/30 transition-all group">
                                        <CardContent className="p-6">
                                            <div className="flex flex-col md:flex-row justify-between gap-6">
                                                <div className="flex-1 space-y-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                                                            <User className="w-5 h-5" />
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <h3 className="font-semibold text-foreground">{f.name || 'Anonymous'}</h3>
                                                                <Badge variant="outline" className="text-[10px] font-mono">
                                                                    ID: {f.user_id || 'guest'}
                                                                </Badge>
                                                            </div>
                                                            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                                                                <span className="flex items-center gap-1"><Mail className="w-3 h-3" /> {f.email || 'No email'}</span>
                                                                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {formatRelativeTime(f.created_at)}</span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="space-y-2">
                                                        {f.subject && <h4 className="font-medium text-sm text-primary">{f.subject}</h4>}
                                                        <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
                                                            {f.message}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="flex flex-row md:flex-col justify-between items-end gap-4 min-w-[150px]">
                                                    <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-muted text-xs font-medium">
                                                        {getStatusIcon(f.status)}
                                                        <span className="capitalize">{f.status}</span>
                                                    </div>

                                                    <div className="flex gap-2">
                                                        {f.status !== 'resolved' && (
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-8 hover:bg-emerald-500/10 hover:text-emerald-500 hover:border-emerald-500/30"
                                                                onClick={() => handleUpdateStatus(f.id, 'resolved')}
                                                            >
                                                                Resolve
                                                            </Button>
                                                        )}
                                                        {f.status === 'pending' && (
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                className="h-8"
                                                                onClick={() => handleUpdateStatus(f.id, 'reviewed')}
                                                            >
                                                                Mark Reviewed
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>
                                </motion.div>
                            ))
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </DashboardLayout>
    );
}
