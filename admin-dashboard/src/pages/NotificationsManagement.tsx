import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { formatRelativeTime } from "@/lib/dateUtils";
import { Send, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface Notification {
    id: number;
    title: string;
    message: string;
    type: string;
    target_audience: string;
    sent_at: string;
}

export default function NotificationsManagement() {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [sending, setSending] = useState(false);
    const [formData, setFormData] = useState({
        title: "",
        message: "",
        type: "info",
        target_audience: "all",
    });

    useEffect(() => {
        fetchNotifications();
    }, []);

    const fetchNotifications = async () => {
        try {
            setLoading(true);
            const data = await api.getNotifications();
            setNotifications(data || []);
        } catch (error) {
            console.error("Error fetching notifications:", error);
            toast.error("Failed to load notifications");
        } finally {
            setLoading(false);
        }
    };

    const handleSend = async () => {
        if (!formData.title || !formData.message) {
            toast.error("Title and message are required");
            return;
        }

        try {
            setSending(true);
            await api.sendNotification(formData);
            toast.success("Notification sent successfully");
            setDialogOpen(false);
            setFormData({
                title: "",
                message: "",
                type: "info",
                target_audience: "all",
            });
            fetchNotifications();
        } catch (error) {
            console.error("Error sending notification:", error);
            toast.error("Failed to send notification");
        } finally {
            setSending(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm("Are you sure you want to delete this notification history?")) return;

        try {
            await api.deleteNotification(id);
            toast.success("Notification deleted");
            fetchNotifications();
        } catch (error) {
            console.error("Error deleting notification:", error);
            toast.error("Failed to delete notification");
        }
    };

    const getTypeColor = (type: string) => {
        switch (type) {
            case 'warning': return 'bg-yellow-500/10 text-yellow-500';
            case 'price_change': return 'bg-green-500/10 text-green-500';
            case 'promotion': return 'bg-purple-500/10 text-purple-500';
            default: return 'bg-blue-500/10 text-blue-500';
        }
    };

    return (
        <DashboardLayout
            title="Notifications"
            subtitle="Manage and send push notifications to users"
        >
            <div className="flex justify-end mb-6">
                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                    <DialogTrigger asChild>
                        <Button>
                            <Send className="w-4 h-4 mr-2" />
                            Send New Notification
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Send Notification</DialogTitle>
                            <DialogDescription>
                                Create and broadcast a new notification to your users.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="grid gap-4 py-4">
                            <div className="grid gap-2">
                                <Label htmlFor="title">Title</Label>
                                <Input
                                    id="title"
                                    value={formData.title}
                                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                    placeholder="Notification title"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="type">Type</Label>
                                <Select
                                    value={formData.type}
                                    onValueChange={(value) => setFormData({ ...formData, type: value })}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="info">Information</SelectItem>
                                        <SelectItem value="price_change">Price Update</SelectItem>
                                        <SelectItem value="warning">Warning / Alert</SelectItem>
                                        <SelectItem value="promotion">Promotion / Offer</SelectItem>
                                        <SelectItem value="update">App Update</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="audience">Target Audience</Label>
                                <Select
                                    value={formData.target_audience}
                                    onValueChange={(value) => setFormData({ ...formData, target_audience: value })}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Users</SelectItem>
                                        <SelectItem value="active">Active Users</SelectItem>
                                        <SelectItem value="subscribers">Subscribers Only</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="message">Message</Label>
                                <Textarea
                                    id="message"
                                    value={formData.message}
                                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                                    placeholder="Enter your message here..."
                                    rows={4}
                                />
                            </div>
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                            <Button onClick={handleSend} disabled={sending}>
                                {sending ? "Sending..." : "Send Notification"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>

            <div className="glass-card rounded-xl overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Title</TableHead>
                            <TableHead>Message</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Audience</TableHead>
                            <TableHead>Sent At</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={6} className="text-center py-8">Loading...</TableCell>
                            </TableRow>
                        ) : notifications.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                                    No notifications found
                                </TableCell>
                            </TableRow>
                        ) : (
                            notifications.map((notification) => (
                                <TableRow key={notification.id}>
                                    <TableCell className="font-medium">{notification.title}</TableCell>
                                    <TableCell className="max-w-md truncate" title={notification.message}>
                                        {notification.message}
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="outline" className={getTypeColor(notification.type)}>
                                            {notification.type}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="capitalize">
                                        {notification.target_audience.replace('_', ' ')}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground text-sm">
                                        {formatRelativeTime(notification.sent_at)}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => handleDelete(notification.id)}
                                        >
                                            <Trash2 className="w-4 h-4 text-destructive" />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>
        </DashboardLayout>
    );
}
