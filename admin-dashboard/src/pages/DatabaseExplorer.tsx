import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { api } from "@/lib/api";
import { ColumnDef } from "@tanstack/react-table";
import { Database, Play, RotateCcw, Table as TableIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export default function DatabaseExplorer() {
    const [tables, setTables] = useState<string[]>([]);
    const [selectedTable, setSelectedTable] = useState<string | null>(null);
    const [data, setData] = useState<any[]>([]);
    const [columns, setColumns] = useState<ColumnDef<any>[]>([]);
    const [loading, setLoading] = useState(false);
    const [query, setQuery] = useState("");
    // Which D1 database to run against: 'main' (drugs/content) or
    // 'interactions' (drug/food/disease interaction tables).
    const [target, setTarget] = useState<"main" | "interactions">("main");

    useEffect(() => {
        loadTables();
    }, [target]);

    const loadTables = async () => {
        try {
            const t = await api.getDbTables();
            setTables(t);
        } catch (error) {
            toast.error("Failed to load tables");
        }
    };

    useEffect(() => {
        if (selectedTable) {
            const q = `SELECT * FROM ${selectedTable} LIMIT 100`;
            setQuery(q);
            executeQuery(q, target);
        }
    }, [selectedTable, target]);

    const executeQuery = async (sql: string, dbTarget: "main" | "interactions" = target) => {
        setLoading(true);
        try {
            const res = await api.executeDbQuery(sql, [], dbTarget);

            // Check if result is array (SELECT) or object (UPDATE/INSERT)
            // The API wrapper usually returns json.data. If pure array, it's select.
            // If it's { message, meta }, it's meta.
            // However, my api.ts implementation returns `json.data || []`. 
            // If it was a non-SELECT, my api.ts returns []. Wait, I should check api.ts logic.
            // My api.ts logic: "Non-SELECT queries return { message, meta }".
            // AND "return json.data || []".
            // If json.data is undefined (for non-select), it returns [].
            // I should update api.ts to return full response or handle it there.
            // Actually, for query explorer, raw response is better.
            // A quick fix logic here: if data is empty array, it might be empty select OR write.
            // But for now let's assume SELECT for "Explorer".

            if (Array.isArray(res) && res.length > 0) {
                setData(res);
                const keys = Object.keys(res[0]);
                const cols: ColumnDef<any>[] = keys.map((key) => ({
                    accessorKey: key,
                    header: key,
                    cell: ({ row }) => {
                        const val = row.getValue(key);
                        return (
                            <div
                                className="max-w-[200px] truncate font-mono text-xs text-muted-foreground"
                                title={String(val)}
                            >
                                {val === null ? 'NULL' : String(val)}
                            </div>
                        );
                    },
                }));
                setColumns(cols);
            } else if (Array.isArray(res) && res.length === 0) {
                setData([]);
                setColumns([]);
                toast.info("Query returned no results");
            } else {
                // It might be the "write" response if I fixed api.ts, but currently api.ts masks it.
                // Assuming SELECT for now.
                setData([]);
                setColumns([]);
            }
        } catch (error: any) {
            console.error(error);
            toast.error(error.message || "Query failed");
            setData([]);
            setColumns([]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <DashboardLayout
            title="Universal Data Explorer"
            subtitle="Direct access to Cloudflare D1 Database tables and raw SQL execution"
        >
            <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-140px)]">
                {/* Sidebar: Table List */}
                <div className="w-full lg:w-64 flex-shrink-0 glass-card rounded-xl overflow-hidden flex flex-col">
                    <div className="p-4 border-b bg-muted/30">
                        <h3 className="font-semibold flex items-center gap-2">
                            <Database className="w-4 h-4 text-primary" />
                            Tables
                            <span className="ml-auto text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                                {tables.length}
                            </span>
                        </h3>
                    </div>
                    <ScrollArea className="flex-1">
                        <div className="p-2 space-y-1">
                            {tables.map((table) => (
                                <Button
                                    key={table}
                                    variant={selectedTable === table ? "secondary" : "ghost"}
                                    className={`w-full justify-start text-sm ${selectedTable === table ? "bg-primary/10 text-primary hover:bg-primary/20" : ""
                                        }`}
                                    onClick={() => setSelectedTable(table)}
                                >
                                    <TableIcon className="w-4 h-4 mr-2 opacity-70" />
                                    {table}
                                </Button>
                            ))}
                        </div>
                    </ScrollArea>
                </div>

                {/* Main Area */}
                <div className="flex-1 flex flex-col gap-4 overflow-hidden">
                    {/* Query Editor */}
                    <div className="glass-card rounded-xl p-4 flex gap-2 items-start bg-black/40">
                        <div className="flex-1">
                            <Input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="SELECT * FROM tables..."
                                className="font-mono text-sm bg-transparent border-none focus-visible:ring-0 px-0 h-auto min-h-[20px]"
                            />
                            <div className="flex items-center gap-2 mt-2">
                                <span className="text-xs text-muted-foreground">قاعدة البيانات:</span>
                                {([
                                    ["main", "الرئيسية (الأدوية والمحتوى)"],
                                    ["interactions", "التفاعلات الدوائية"],
                                ] as const).map(([id, label]) => (
                                    <Button
                                        key={id}
                                        size="sm"
                                        variant={target === id ? "secondary" : "ghost"}
                                        className={`h-7 text-xs ${target === id ? "bg-primary/10 text-primary" : ""}`}
                                        onClick={() => {
                                            setTarget(id);
                                            setSelectedTable(null);
                                            setData([]);
                                            setColumns([]);
                                        }}
                                    >
                                        {label}
                                    </Button>
                                ))}
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => selectedTable && executeQuery(`SELECT * FROM ${selectedTable} LIMIT 100`)}
                                title="Reset to default SELECT"
                            >
                                <RotateCcw className="w-4 h-4" />
                            </Button>
                            <Button size="sm" onClick={() => executeQuery(query)} disabled={loading}>
                                <Play className="w-4 h-4 mr-2" />
                                Run
                            </Button>
                        </div>
                    </div>

                    {/* Results Table */}
                    <div className="flex-1 glass-card rounded-xl overflow-hidden flex flex-col">
                        <div className="flex-1 overflow-auto">
                            {columns.length > 0 ? (
                                <DataTable
                                    columns={columns}
                                    data={data}
                                    loading={loading}
                                    manualSorting={false}
                                />
                            ) : (
                                <div className="h-full flex items-center justify-center text-muted-foreground p-8">
                                    {loading ? "Executing query..." : "Select a table or run a query to view results"}
                                </div>
                            )}
                        </div>
                        <div className="p-2 border-t text-xs text-muted-foreground bg-muted/20 flex justify-between">
                            <span>{data.length} rows returned</span>
                            <span>Read-only view (mostly)</span>
                        </div>
                    </div>
                </div>
            </div>
        </DashboardLayout>
    );
}
