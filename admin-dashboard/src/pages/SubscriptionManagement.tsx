import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { BarChart3, Crown, DollarSign, Search, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface Subscription {
    id: number;
    user_id: string;
    tier: 'free' | 'premium';
    platform: string;
    transaction_id?: string;
    starts_at: number;
    expires_at: number;
    status: 'active' | 'canceled' | 'expired' | 'trial';
    auto_renew: boolean;
    created_at: number;
}

export default function SubscriptionManagement() {
    const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [tierFilter, setTierFilter] = useState('all');
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    // Analytics
    const [analytics, setAnalytics] = useState({
        activeSubscriptions: 0,
        mrr: 0,
        newThisMonth: 0,
        churnRate: 0,
    });

    useEffect(() => {
        fetchSubscriptions();
        fetchAnalytics();
    }, [page, statusFilter, tierFilter]);

    const fetchSubscriptions = async () => {
        try {
            setLoading(true);
            const params = new URLSearchParams({
                page: String(page),
                limit: '50',
            });

            if (statusFilter !== 'all') params.append('status', statusFilter);

            const response = await api.adminGetSubscriptions(params.toString());
            setSubscriptions(response.data || []);
            setTotalPages(response.pagination?.totalPages || 1);
        } catch (error) {
            console.error("Error fetching subscriptions:", error);
            toast.error("Failed to load subscriptions");
        } finally {
            setLoading(false);
        }
    };

    const fetchAnalytics = async () => {
        try {
            const stats = await api.getStats();
            const activeCount = stats.active_subscriptions || 0;
            const newCount = stats.new_subscriptions_30d || 0;
            const canceledCount = stats.canceled_subscriptions || 0;
            
            const totalCount = activeCount + canceledCount;
            const churn = totalCount > 0 ? (canceledCount / totalCount) * 100 : 0;
            
            setAnalytics({
                activeSubscriptions: activeCount,
                mrr: activeCount * 99, // 99 EGP average price
                newThisMonth: newCount,
                churnRate: parseFloat(churn.toFixed(1)),
            });
        } catch (error) {
            console.error("Error fetching analytics:", error);
        }
    };

    const handleCancelSubscription = async (id: number) => {
        if (!confirm('Are you sure you want to cancel this subscription?')) return;

        try {
            await api.cancelSubscription(id);
            toast.success('Subscription canceled successfully');
            fetchSubscriptions();
        } catch (error) {
            console.error("Error canceling subscription:", error);
            toast.error('Failed to cancel subscription');
        }
    };

    const handleGrantPremium = async (userId: string) => {
        const days = prompt('Enter number of days for premium access:');
        if (!days) return;

        try {
            await api.grantPremium(userId, parseInt(days));
            toast.success(`Granted ${days} days of premium access`);
            fetchSubscriptions();
        } catch (error) {
            console.error("Error granting premium:", error);
            toast.error('Failed to grant premium');
        }
    };

    const formatDate = (timestamp: number) => {
        return new Date(timestamp * 1000).toLocaleDateString();
    };

    const filteredSubscriptions = subscriptions.filter(sub => {
        const matchesSearch = sub.user_id.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesTier = tierFilter === 'all' || sub.tier === tierFilter;
        return matchesSearch && matchesTier;
    });

    return (
        <DashboardLayout
            title="Subscription Management"
            subtitle="Manage user subscriptions and premium access"
        >
            <Tabs defaultValue="overview" className="space-y-6">
                <TabsList>
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="subscriptions">Subscriptions</TabsTrigger>
                    <TabsTrigger value="analytics">Analytics</TabsTrigger>
                </TabsList>

                {/* OVERVIEW TAB */}
                <TabsContent value="overview" className="space-y-6">
                    {/* Stats Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">Active Subscriptions</CardTitle>
                                <Crown className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">{analytics.activeSubscriptions}</div>
                                <p className="text-xs text-muted-foreground">
                                    Premium users
                                </p>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">MRR</CardTitle>
                                <DollarSign className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">${analytics.mrr.toFixed(2)}</div>
                                <p className="text-xs text-muted-foreground">
                                    Monthly Recurring Revenue
                                </p>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">New This Month</CardTitle>
                                <TrendingUp className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">{analytics.newThisMonth}</div>
                                <p className="text-xs text-muted-foreground">
                                    New subscriptions
                                </p>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-sm font-medium">Churn Rate</CardTitle>
                                <BarChart3 className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">{analytics.churnRate}%</div>
                                <p className="text-xs text-muted-foreground">
                                    Cancellations this month
                                </p>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Quick Actions */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Quick Actions</CardTitle>
                            <CardDescription>Common administrative tasks</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex gap-4">
                                <Input
                                    placeholder="User ID"
                                    className="max-w-xs"
                                    id="grant-user-id"
                                />
                                <Button onClick={() => {
                                    const userId = (document.getElementById('grant-user-id') as HTMLInputElement)?.value;
                                    if (userId) handleGrantPremium(userId);
                                }}>
                                    <Crown className="w-4 h-4 mr-2" />
                                    Grant Premium Access
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* SUBSCRIPTIONS TAB */}
                <TabsContent value="subscriptions" className="space-y-6">
                    {/* Filters */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Filters</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="space-y-2">
                                    <Label>Search User ID</Label>
                                    <div className="relative">
                                        <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            placeholder="Search..."
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className="pl-8"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label>Status</Label>
                                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">All Status</SelectItem>
                                            <SelectItem value="active">Active</SelectItem>
                                            <SelectItem value="trial">Trial</SelectItem>
                                            <SelectItem value="canceled">Canceled</SelectItem>
                                            <SelectItem value="expired">Expired</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-2">
                                    <Label>Tier</Label>
                                    <Select value={tierFilter} onValueChange={setTierFilter}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">All Tiers</SelectItem>
                                            <SelectItem value="free">Free</SelectItem>
                                            <SelectItem value="premium">Premium</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Subscriptions Table */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Subscriptions ({filteredSubscriptions.length})</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {loading ? (
                                <div className="text-center py-8 text-muted-foreground">Loading...</div>
                            ) : filteredSubscriptions.length === 0 ? (
                                <div className="text-center py-8 text-muted-foreground">
                                    No subscriptions found
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full">
                                        <thead>
                                            <tr className="border-b">
                                                <th className="text-left p-2">User ID</th>
                                                <th className="text-left p-2">Tier</th>
                                                <th className="text-left p-2">Platform</th>
                                                <th className="text-left p-2">Status</th>
                                                <th className="text-left p-2">Expires</th>
                                                <th className="text-left p-2">Auto-Renew</th>
                                                <th className="text-right p-2">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredSubscriptions.map((sub) => (
                                                <tr key={sub.id} className="border-b hover:bg-muted/50">
                                                    <td className="p-2 font-mono text-sm">{sub.user_id}</td>
                                                    <td className="p-2">
                                                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${sub.tier === 'premium' ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-800'
                                                            }`}>
                                                            {sub.tier === 'premium' && <Crown className="w-3 h-3 mr-1" />}
                                                            {sub.tier}
                                                        </span>
                                                    </td>
                                                    <td className="p-2 capitalize">{sub.platform}</td>
                                                    <td className="p-2">
                                                        <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${sub.status === 'active' ? 'bg-green-100 text-green-800' :
                                                                sub.status === 'trial' ? 'bg-blue-100 text-blue-800' :
                                                                    sub.status === 'canceled' ? 'bg-orange-100 text-orange-800' :
                                                                        'bg-gray-100 text-gray-800'
                                                            }`}>
                                                            {sub.status}
                                                        </span>
                                                    </td>
                                                    <td className="p-2 text-sm">{formatDate(sub.expires_at)}</td>
                                                    <td className="p-2 text-sm">{sub.auto_renew ? '✓' : '✗'}</td>
                                                    <td className="p-2">
                                                        <div className="flex justify-end gap-2">
                                                            {sub.status === 'active' && (
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    onClick={() => handleCancelSubscription(sub.id)}
                                                                >
                                                                    Cancel
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* Pagination */}
                            {totalPages > 1 && (
                                <div className="flex justify-center gap-2 mt-4">
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={page === 1}
                                        onClick={() => setPage(p => p - 1)}
                                    >
                                        Previous
                                    </Button>
                                    <span className="flex items-center px-4">
                                        Page {page} of {totalPages}
                                    </span>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={page === totalPages}
                                        onClick={() => setPage(p => p + 1)}
                                    >
                                        Next
                                    </Button>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ANALYTICS TAB */}
                <TabsContent value="analytics" className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Subscription Analytics</CardTitle>
                            <CardDescription>Coming soon: Charts and detailed analytics</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="text-center py-12 text-muted-foreground">
                                💡 Advanced analytics dashboard will be available here
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </DashboardLayout>
    );
}
