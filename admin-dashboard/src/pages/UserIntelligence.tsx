import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { ColumnDef } from "@tanstack/react-table";
import { motion } from "framer-motion";
import {
    Activity,
    Download,
    Filter,
    Search,
    Shield,
    Users,
    UserCheck,
    UserX
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

interface UserData {
  id: string;
  email: string;
  name: string;
  status: string; // 'active' | 'suspended'
  created_at: number;
}

export default function UserIntelligence() {
    const [users, setUsers] = useState<UserData[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        try {
            setLoading(true);
            const response = await api.adminGetUsers();
            setUsers(response.data || []);
        } catch (error) {
            console.error("Error loading users:", error);
            toast.error("Failed to load user intelligence data");
        } finally {
            setLoading(false);
        }
    };

    const handleToggleStatus = async (user: UserData) => {
        const newStatus = user.status === 'active' ? 'suspended' : 'active';
        try {
            await api.adminUpdateUser(user.id, { status: newStatus });
            toast.success(`User is now ${newStatus}`);
            setUsers(prev =>
                prev.map(u => (u.id === user.id ? { ...u, status: newStatus } : u))
            );
        } catch (error) {
            toast.error("Failed to update user status");
        }
    };

    const filteredUsers = useMemo(() => {
        return users.filter(u =>
            (u.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
            (u.email || "").toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [users, searchTerm]);

    const formatDate = (timestamp: number) => {
        if (!timestamp) return 'N/A';
        // Handle millisecond vs second timestamps
        const date = timestamp > 9999999999 ? new Date(timestamp) : new Date(timestamp * 1000);
        return date.toLocaleDateString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
        });
    };

    const columns: ColumnDef<UserData>[] = [
        {
            accessorKey: "name",
            header: "User Identity",
            cell: ({ row }) => (
                <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center border bg-primary/10 border-primary/20 text-primary`}>
                        <Users className="w-4 h-4" />
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold text-sm text-foreground">{row.original.name || "Anonymous User"}</span>
                        <span className="text-xs text-muted-foreground">{row.original.email}</span>
                    </div>
                </div>
            )
        },
        {
            accessorKey: "id",
            header: "User Token / ID",
            cell: ({ row }) => <span className="font-mono text-xs text-muted-foreground">{row.original.id}</span>
        },
        {
            accessorKey: "created_at",
            header: "Registration Date",
            cell: ({ row }) => <span className="text-muted-foreground text-xs">{formatDate(row.original.created_at)}</span>
        },
        {
            accessorKey: "status",
            header: "Status",
            cell: ({ row }) => {
                const status = row.original.status || 'active';
                return (
                    <Badge className={
                        status === 'suspended' ? 'bg-destructive/15 text-destructive border-destructive/25' :
                        'bg-emerald-500/15 text-emerald-500 border-emerald-500/25'
                    }>
                        {status.toUpperCase()}
                    </Badge>
                );
            }
        },
        {
            id: "actions",
            header: () => <div className="text-right">Access Controls</div>,
            cell: ({ row }) => {
                const user = row.original;
                const isSuspended = user.status === 'suspended';
                return (
                    <div className="flex justify-end gap-2">
                        <Button
                            variant="ghost"
                            size="sm"
                            className={`h-8 text-xs flex items-center gap-1 ${isSuspended ? 'text-emerald-500 hover:bg-emerald-500/10' : 'text-destructive hover:bg-destructive/10'}`}
                            onClick={() => handleToggleStatus(user)}
                        >
                            {isSuspended ? (
                                <>
                                    <UserCheck className="w-3.5 h-3.5" />
                                    <span>Activate</span>
                                </>
                            ) : (
                                <>
                                    <UserX className="w-3.5 h-3.5" />
                                    <span>Suspend</span>
                                </>
                            )}
                        </Button>
                    </div>
                );
            }
        }
    ];

    return (
        <DashboardLayout
            title="User Intelligence"
            subtitle="Real-time clinical practitioner mapping and node connection auditing"
        >
            <div className="flex flex-col gap-6">
                {/* Executive Summary */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card className="glass-card border-l-4 border-l-primary">
                        <CardHeader className="p-4">
                            <CardTitle className="text-xs text-muted-foreground uppercase">Total Node Connectivity</CardTitle>
                            <div className="text-2xl font-bold mt-1">{users.length}</div>
                        </CardHeader>
                    </Card>
                    <Card className="glass-card border-l-4 border-l-emerald-500">
                        <CardHeader className="p-4">
                            <CardTitle className="text-xs text-muted-foreground uppercase">Active Clinical Accounts</CardTitle>
                            <div className="text-2xl font-bold text-emerald-500 mt-1">
                                {users.filter(u => u.status !== 'suspended').length}
                            </div>
                        </CardHeader>
                    </Card>
                    <Card className="glass-card border-l-4 border-l-destructive">
                        <CardHeader className="p-4">
                            <CardTitle className="text-xs text-muted-foreground uppercase">Suspended / Frozen Tiers</CardTitle>
                            <div className="text-2xl font-bold text-destructive mt-1">
                                {users.filter(u => u.status === 'suspended').length}
                            </div>
                        </CardHeader>
                    </Card>
                </div>

                {/* Operations Bar */}
                <div className="flex justify-between items-center gap-4 bg-muted/20 p-3 rounded-2xl border border-border/50">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                            placeholder="Identify node by name or email..."
                            className="pl-10 h-10 bg-background/50 border-none"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" className="h-10 px-4 rounded-xl border-border/50" onClick={fetchUsers}>
                            Refresh
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                    <div className="lg:col-span-3">
                        <Card className="glass-card overflow-hidden">
                            <CardContent className="p-0">
                                <DataTable
                                    columns={columns}
                                    data={filteredUsers}
                                    loading={loading}
                                />
                            </CardContent>
                        </Card>
                    </div>

                    <div className="space-y-6">
                        <Card className="glass-card bg-primary/5 border-primary/20">
                            <CardHeader>
                                <CardTitle className="text-sm font-bold flex items-center gap-2">
                                    <Activity className="w-4 h-4 text-primary" /> Retention Audit
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="flex flex-col items-center py-6">
                                <div className="w-32 h-32 rounded-full border-8 border-primary/20 flex items-center justify-center relative">
                                    <div className="text-2xl font-bold">
                                        {users.length > 0
                                            ? `${Math.round(((users.filter(u => u.status !== 'suspended').length) / users.length) * 100)}%`
                                            : "0%"}
                                    </div>
                                    <div className="absolute inset-0 border-8 border-primary border-t-transparent rounded-full animate-[spin_3s_linear_infinite]" />
                                </div>
                                <p className="text-[10px] text-center mt-4 text-muted-foreground uppercase tracking-widest font-bold">Active user ratio</p>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </DashboardLayout>
    );
}
