import { DrugMasterModal } from "@/components/drug-master/DrugMasterModal";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { ColumnDef } from "@tanstack/react-table";
import { Download, Edit, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

interface Drug {
    id: number;
    trade_name: string;
    active: string;
    price: number;
    updated_at: number;
}

export default function DrugMaster() {
    const [drugs, setDrugs] = useState<Drug[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const limit = 50;

    // Modal State
    const [selectedDrugId, setSelectedDrugId] = useState<number | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);

    useEffect(() => {
        const timeOutId = setTimeout(() => fetchDrugs(), 300);
        return () => clearTimeout(timeOutId);
    }, [page, searchQuery]);

    const fetchDrugs = async () => {
        try {
            setLoading(true);
            const response = await api.adminGetDrugs(
                page,
                limit,
                searchQuery,
                "updated_at",
                "DESC"
            );
            setDrugs(response.data || []);
            setTotal(response.pagination?.total || 0);
        } catch (error) {
            console.error("Error fetching drugs:", error);
            toast.error("Failed to load drugs");
        } finally {
            setLoading(false);
        }
    };

    const handleExport = () => {
        try {
            const worksheet = XLSX.utils.json_to_sheet(drugs);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "Drugs");
            XLSX.writeFile(workbook, "Mediswitch_Drugs_Export.xlsx");
            toast.success("Export successful");
        } catch (error) {
            toast.error("Export failed");
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm("Are you sure you want to delete this drug? This will remove all related dosages and interactions.")) return;

        try {
            // Transaction-like deletion using raw queries for safety
            await api.executeDbQuery(`DELETE FROM drugs WHERE id = ?`, [id]);
            await api.executeDbQuery(`DELETE FROM med_ingredients WHERE med_id = ?`, [id]);
            await api.executeDbQuery(`DELETE FROM dosage_guidelines WHERE med_id = ?`, [id]);
            await api.executeDbQuery(`DELETE FROM drug_interactions WHERE med_id = ?`, [id]); // Note: check logic for interactions
            // Add more cleanup as needed

            toast.success("Drug deleted successfully");
            fetchDrugs();
        } catch (error) {
            toast.error("Failed to delete drug");
        }
    };

    const columns: ColumnDef<Drug>[] = [
        {
            accessorKey: "trade_name",
            header: "Trade Name",
            cell: ({ row }) => <span className="font-semibold text-primary">{row.getValue("trade_name")}</span>,
        },
        {
            accessorKey: "active",
            header: "Active Ingredients",
            cell: ({ row }) => <span className="text-muted-foreground">{row.getValue("active")}</span>,
        },
        {
            accessorKey: "price",
            header: "Price",
            cell: ({ row }) => <span className="font-mono">{row.getValue("price")} EGP</span>,
        },
        {
            id: "actions",
            cell: ({ row }) => {
                const drug = row.original;
                return (
                    <div className="flex justify-end gap-2">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                setSelectedDrugId(drug.id);
                                setIsModalOpen(true);
                            }}
                        >
                            <Edit className="w-4 h-4 text-blue-500" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(drug.id)}
                        >
                            <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                    </div>
                );
            },
        },
    ];

    return (
        <DashboardLayout
            title="Drug Master Management"
            subtitle="Comprehensive management of drugs, dosages, and interactions"
        >
            <div className="space-y-4">
                <div className="flex justify-between items-center gap-4 bg-muted/20 p-4 rounded-lg">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Search by name, ingredient, company..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-9 bg-background"
                        />
                    </div>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={handleExport}>
                            <Download className="w-4 h-4 mr-2" />
                            Export Excel
                        </Button>
                        <Button onClick={() => { setSelectedDrugId(null); setIsModalOpen(true); }}>
                            <Plus className="w-4 h-4 mr-2" />
                            Add New Drug
                        </Button>
                    </div>
                </div>

                <div className="glass-card rounded-xl overflow-hidden">
                    <DataTable
                        columns={columns}
                        data={drugs}
                        loading={loading}
                    />
                    {/* Pagination controls could go here */}
                </div>

                <DrugMasterModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    drugId={selectedDrugId}
                    onSave={() => {
                        setIsModalOpen(false);
                        fetchDrugs();
                    }}
                />
            </div>
        </DashboardLayout>
    );
}
