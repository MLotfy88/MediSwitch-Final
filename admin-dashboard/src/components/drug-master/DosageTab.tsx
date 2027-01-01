import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BlobViewer } from "./BlobViewer";

interface DosageTabProps {
    dosages: any[];
    medId: number;
    onRefresh: () => void;
}

export function DosageTab({ dosages, medId, onRefresh }: DosageTabProps) {
    const [loading, setLoading] = useState(false);

    const handleDelete = async (id: number) => {
        if (!confirm("Delete this dosage record?")) return;
        setLoading(true);
        try {
            await api.deleteDosage(id.toString());
            toast.success("Dosage deleted");
            onRefresh();
        } catch (error) {
            toast.error("Failed to delete");
        } finally {
            setLoading(false);
        }
    };

    // Note: Full Editing of abstract dosage BLOBs is hard. 
    // We offer creating structured items or deleting bad ones.
    // Deep editing of BLOB content usually requires a totally different UI.
    // For now, we allow viewing BLOBs and editing standard fields.

    return (
        <div className="space-y-6 max-w-6xl mx-auto">
            <div className="flex justify-end">
                {/* Placeholder for Add, but maybe focus on viewing/cleaning for now */}
                <Button variant="outline" disabled>+ Add Dosage (Coming Soon)</Button>
            </div>

            <div className="grid grid-cols-1 gap-4">
                {dosages.map((dosage) => (
                    <Card key={dosage.id} className="overflow-hidden border-l-4 border-l-primary">
                        <CardHeader className="bg-muted/10 pb-2 pt-3 px-4 flex flex-row items-center justify-between">
                            <div className="flex gap-2 items-center">
                                <Badge variant="outline">{dosage.source || 'Unknown Source'}</Badge>
                                <span className="font-semibold text-sm text-primary">
                                    {(dosage.route || dosage.wikem_route || 'Unknown Route').toUpperCase()}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    Category: {dosage.patient_category || dosage.wikem_patient_category || 'General'}
                                </span>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0"
                                onClick={() => handleDelete(dosage.id)}
                            >
                                <Trash2 className="w-4 h-4 text-red-500" />
                            </Button>
                        </CardHeader>
                        <CardContent className="p-4 grid grid-cols-12 gap-4">
                            {/* Standard Fields */}
                            <div className="col-span-12 md:col-span-4 space-y-3 border-r pr-4">
                                <Label className="text-xs uppercase font-bold text-muted-foreground">Standard Data</Label>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <Label className="text-[10px]">Min Dose</Label>
                                        <Input value={dosage.min_dose || ''} readOnly className="h-7 text-xs" />
                                    </div>
                                    <div>
                                        <Label className="text-[10px]">Max Dose</Label>
                                        <Input value={dosage.max_dose || ''} readOnly className="h-7 text-xs" />
                                    </div>
                                    <div>
                                        <Label className="text-[10px]">Unit</Label>
                                        <Input value={dosage.dose_unit || ''} readOnly className="h-7 text-xs" />
                                    </div>
                                    <div>
                                        <Label className="text-[10px]">Frequency</Label>
                                        <Input value={dosage.frequency || ''} readOnly className="h-7 text-xs" />
                                    </div>
                                </div>
                            </div>

                            {/* WikEM Data */}
                            <div className="col-span-12 md:col-span-4 space-y-3 border-r pr-4">
                                <Label className="text-xs uppercase font-bold text-muted-foreground">WikEM Source Checked</Label>
                                <div className="grid grid-cols-2 gap-2 mb-2">
                                    <div>
                                        <Label className="text-[10px]">Min</Label>
                                        <div className="text-xs h-7 flex items-center">{dosage.wikem_min_dose || '-'}</div>
                                    </div>
                                    <div>
                                        <Label className="text-[10px]">Max</Label>
                                        <div className="text-xs h-7 flex items-center">{dosage.wikem_max_dose || '-'}</div>
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <BlobViewer data={dosage.wikem_instructions} label="WikEM Instructions (BLOB)" />
                                    <BlobViewer data={dosage.wikem_json_blob} label="WikEM Raw JSON" />
                                </div>
                            </div>

                            {/* NCBI Data */}
                            <div className="col-span-12 md:col-span-4 space-y-2">
                                <Label className="text-xs uppercase font-bold text-muted-foreground">NCBI Data (Rich Text)</Label>
                                <div className="space-y-1">
                                    <BlobViewer data={dosage.ncbi_indications} label="Indications" />
                                    <BlobViewer data={dosage.ncbi_administration} label="Administration" />
                                    <BlobViewer data={dosage.ncbi_contraindications} label="Contraindications" />
                                    <BlobViewer data={dosage.ncbi_json_blob} label="Full NCBI JSON" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                ))}

                {dosages.length === 0 && (
                    <div className="p-8 text-center text-muted-foreground border rounded bg-muted/5">
                        No dosage records found for this drug.
                    </div>
                )}
            </div>
        </div>
    );
}
