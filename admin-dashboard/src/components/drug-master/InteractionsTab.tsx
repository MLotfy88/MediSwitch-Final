import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Edit, Trash2 } from "lucide-react";
import { useState } from "react";
import { BlobViewer } from "./BlobViewer";

interface InteractionsTabProps {
    data: {
        drug: any[];
        food: any[];
        disease: any[];
    };
    medId: number;
    onRefresh: () => void;
    onDelete: (id: number, type: 'drug' | 'food' | 'disease') => Promise<void>;
    onUpdate: (id: number, type: 'drug' | 'food' | 'disease', data: any) => Promise<void>;
}

export function InteractionsTab({ data, medId, onRefresh, onDelete, onUpdate }: InteractionsTabProps) {
    const [selectedInteraction, setSelectedInteraction] = useState<any | null>(null);
    const [interactionType, setInteractionType] = useState<string>("");
    const [interactionCategory, setInteractionCategory] = useState<'drug' | 'food' | 'disease' | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState<any>({});
    const [saving, setSaving] = useState(false);

    // Explicit Schema Definitions
    const SCHEMAS = {
        drug: [
            'id', 'ingredient1', 'ingredient2', 'severity', 'effect', 'arabic_effect',
            'recommendation', 'arabic_recommendation', 'management_text', 'mechanism_text',
            'risk_level', 'ddinter_id', 'source', 'type', 'updated_at'
        ],
        food: [
            'id', 'med_id', 'trade_name', 'interaction', 'source'
        ],
        disease: [
            'id', 'med_id', 'trade_name', 'disease_name', 'interaction_text', 'source'
        ]
    };

    // Helper for severity color
    const getSeverityColor = (severity: string | undefined) => {
        const s = (severity || '').toLowerCase();
        if (s.includes('major') || s.includes('severe') || s === '3') return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200 border-red-200';
        if (s.includes('moderate') || s === '2') return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200 border-yellow-200';
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 border-blue-200';
    };

    const handleViewDetails = (item: any, type: string, category: 'drug' | 'food' | 'disease') => {
        setSelectedInteraction(item);
        setInteractionType(type);
        setInteractionCategory(category);
        setIsEditing(false);
        setEditForm({});
    };

    const handleEdit = (e: React.MouseEvent, item: any, type: string, category: 'drug' | 'food' | 'disease') => {
        e.stopPropagation();
        setSelectedInteraction(item);
        setInteractionType(type);
        setInteractionCategory(category);
        setEditForm({ ...item });
        setIsEditing(true);
    };

    const handleDelete = async (e: React.MouseEvent, id: number, category: 'drug' | 'food' | 'disease') => {
        e.stopPropagation();
        if (confirm("Are you sure you want to delete this interaction?")) {
            await onDelete(id, category);
        }
    };

    const handleSaveEdit = async () => {
        if (!selectedInteraction || !interactionCategory) return;
        setSaving(true);
        try {
            await onUpdate(selectedInteraction.id, interactionCategory, editForm);
            setIsEditing(false);
            onRefresh();
        } catch (error) {
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    const renderDetailValue = (key: string, value: any) => {
        if (value === null || value === undefined) return <span className="text-muted-foreground italic opacity-50">NULL</span>;
        if (typeof value === 'object') return <pre className="text-xs">{JSON.stringify(value, null, 2)}</pre>;
        // Check for long text or blobs
        if (typeof value === 'string' && (value.length > 500 || /^[a-zA-Z0-9+/=]+$/.test(value) && value.length > 50)) {
            return <BlobViewer data={value} label={`View ${key}`} />;
        }
        return <span className="font-medium text-base text-foreground break-words">{String(value)}</span>;
    };

    const renderEditField = (key: string, value: any) => {
        if (key === 'id' || key === 'created_at' || key === 'updated_at' || key === 'med_id') return null; // Skip non-editable
        if (typeof value === 'object' && value !== null) return null; // Skip complex objects for now

        const isLong = (typeof value === 'string' && value.length > 50) ||
            ['effect', 'recommendation', 'management_text', 'mechanism_text', 'interaction', 'interaction_text'].includes(key);

        return (
            <div key={key} className="space-y-2">
                <Label className="capitalize">{key.replace(/_/g, ' ')}</Label>
                {isLong ? (
                    <Textarea
                        value={editForm[key] || ''}
                        onChange={e => setEditForm({ ...editForm, [key]: e.target.value })}
                        className="min-h-[100px]"
                    />
                ) : (
                    <Input
                        value={editForm[key] || ''}
                        onChange={e => setEditForm({ ...editForm, [key]: e.target.value })}
                    />
                )}
            </div>
        );
    };

    // Get fields to render based on category
    const getRenderFields = (category: 'drug' | 'food' | 'disease') => {
        return SCHEMAS[category];
    };

    return (
        <div className="h-full flex flex-col">
            <Tabs defaultValue="drug" className="flex-1 flex flex-col">
                <TabsList className="w-full justify-start border-b rounded-none bg-transparent p-0 mb-4 h-auto">
                    <TabsTrigger value="drug" className="px-6 py-3 text-base border-b-2 border-transparent data-[state=active]:border-primary rounded-none">
                        Drug-Drug ({data.drug.length})
                    </TabsTrigger>
                    <TabsTrigger value="food" className="px-6 py-3 text-base border-b-2 border-transparent data-[state=active]:border-primary rounded-none">
                        Food ({data.food.length})
                    </TabsTrigger>
                    <TabsTrigger value="disease" className="px-6 py-3 text-base border-b-2 border-transparent data-[state=active]:border-primary rounded-none">
                        Disease ({data.disease.length})
                    </TabsTrigger>
                </TabsList>

                {/* Drug Interactions */}
                <TabsContent value="drug" className="flex-1 overflow-hidden m-0">
                    <ScrollArea className="h-full pr-4">
                        <div className="space-y-4">
                            {data.drug.length === 0 && <div className="text-center p-8 text-lg text-muted-foreground">No drug interactions found linked to ingredients.</div>}
                            {data.drug.map((item, idx) => (
                                <Card key={item.id || idx} className="overflow-hidden hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-primary/20" onClick={() => handleViewDetails(item, "Drug-Drug Interaction", 'drug')}>
                                    <div className="p-4 flex items-start gap-4">
                                        <div className="flex-1">
                                            <div className="flex items-center justify-between mb-2">
                                                <div className="flex items-center gap-3">
                                                    <Badge variant="outline" className={`${getSeverityColor(item.severity)} text-sm px-2 py-0.5`}>
                                                        {item.severity || 'Unknown Severity'}
                                                    </Badge>
                                                    <h4 className="font-bold text-lg text-primary">
                                                        {item.ingredient1} <span className="text-muted-foreground font-normal mx-1">↔</span> {item.ingredient2}
                                                    </h4>
                                                </div>
                                                <div className="flex gap-2">
                                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50" onClick={(e) => handleEdit(e, item, "Drug-Drug Interaction", 'drug')}>
                                                        <Edit className="w-4 h-4" />
                                                    </Button>
                                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50" onClick={(e) => handleDelete(e, item.id, 'drug')}>
                                                        <Trash2 className="w-4 h-4" />
                                                    </Button>
                                                </div>
                                            </div>
                                            <p className="text-sm text-foreground/80 line-clamp-2 mb-2">
                                                {item.reference_text || item.description || "No brief description available."}
                                            </p>
                                        </div>
                                    </div>
                                </Card>
                            ))}
                        </div>
                    </ScrollArea>
                </TabsContent>

                {/* Food Interactions */}
                <TabsContent value="food" className="flex-1 overflow-hidden m-0">
                    <ScrollArea className="h-full pr-4">
                        <div className="space-y-4">
                            {data.food.length === 0 && <div className="text-center p-8 text-lg text-muted-foreground">No food interactions found.</div>}
                            {data.food.map((item, idx) => (
                                <Card key={item.id || idx} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => handleViewDetails(item, "Food Interaction", 'food')}>
                                    <div className="p-4">
                                        <div className="flex items-center justify-between mb-2">
                                            <div className="flex items-center gap-3">
                                                <Badge variant="outline" className={`${getSeverityColor(item.severity)} text-sm px-2 py-0.5`}>
                                                    {item.severity || 'General'}
                                                </Badge>
                                                <span className="font-bold text-lg hover:underline decoration-primary">{item.trade_name || 'Drug'} Interaction</span>
                                            </div>
                                            <div className="flex gap-2">
                                                <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50" onClick={(e) => handleEdit(e, item, "Food Interaction", 'food')}>
                                                    <Edit className="w-4 h-4" />
                                                </Button>
                                                <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50" onClick={(e) => handleDelete(e, item.id, 'food')}>
                                                    <Trash2 className="w-4 h-4" />
                                                </Button>
                                            </div>
                                        </div>
                                        <p className="text-sm text-foreground/80 font-medium">
                                            {item.interaction}
                                        </p>
                                    </div>
                                </Card>
                            ))}
                        </div>
                    </ScrollArea>
                </TabsContent>

                {/* Disease Interactions */}
                <TabsContent value="disease" className="flex-1 overflow-hidden m-0">
                    <ScrollArea className="h-full pr-4">
                        <div className="space-y-4">
                            {data.disease.length === 0 && <div className="text-center p-8 text-lg text-muted-foreground">No disease interactions found.</div>}
                            {data.disease.map((item, idx) => (
                                <Card key={item.id || idx} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => handleViewDetails(item, "Disease Interaction", 'disease')}>
                                    <div className="p-4">
                                        <div className="flex items-center justify-between mb-2">
                                            <div className="flex items-center gap-3">
                                                <Badge variant="outline" className={`${getSeverityColor(item.severity)} text-sm px-2 py-0.5`}>
                                                    {item.disease_name}
                                                </Badge>
                                                <span className="text-sm text-muted-foreground bg-muted px-2 py-0.5 rounded">Source: {item.source}</span>
                                            </div>
                                            <div className="flex gap-2">
                                                <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50" onClick={(e) => handleEdit(e, item, "Disease Interaction", 'disease')}>
                                                    <Edit className="w-4 h-4" />
                                                </Button>
                                                <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50" onClick={(e) => handleDelete(e, item.id, 'disease')}>
                                                    <Trash2 className="w-4 h-4" />
                                                </Button>
                                            </div>
                                        </div>
                                        <div className="text-sm text-foreground/90 font-medium line-clamp-3">
                                            {item.interaction_text || "Click to view full details"}
                                        </div>
                                    </div>
                                </Card>
                            ))}
                        </div>
                    </ScrollArea>
                </TabsContent>
            </Tabs>

            {/* DETAIL / EDIT MODAL */}
            <Dialog open={!!selectedInteraction} onOpenChange={(open) => {
                if (!open && !saving) {
                    setSelectedInteraction(null);
                    setIsEditing(false);
                }
            }}>
                <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-bold flex items-center gap-2">
                            {isEditing ? 'Edit ' : ''}{interactionType} Details
                        </DialogTitle>
                        <DialogDescription>
                            {isEditing ? 'Update the details below.' : 'Full database record for this interaction.'}
                        </DialogDescription>
                    </DialogHeader>

                    <ScrollArea className="flex-1 pr-4 -mr-4">
                        {isEditing ? (
                            <div className="grid grid-cols-1 gap-y-4 py-4">
                                {interactionCategory && getRenderFields(interactionCategory).map(key => renderEditField(key, editForm[key]))}
                            </div>
                        ) : (
                            selectedInteraction && interactionCategory && (
                                <div className="grid grid-cols-1 gap-y-4 py-4">
                                    {getRenderFields(interactionCategory).map(key => (
                                        <div key={key} className="border-b pb-3 last:border-0">
                                            <h5 className="text-sm font-semibold text-muted-foreground mb-1 uppercase tracking-wide">
                                                {key.replace(/_/g, ' ')}
                                            </h5>
                                            <div className="text-base break-words">
                                                {renderDetailValue(key, selectedInteraction[key])}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )
                        )}
                    </ScrollArea>

                    {isEditing && (
                        <DialogFooter className="mt-4">
                            <Button variant="outline" onClick={() => setIsEditing(false)}>Cancel</Button>
                            <Button onClick={handleSaveEdit} disabled={saving}>
                                {saving ? "Saving..." : "Save Changes"}
                            </Button>
                        </DialogFooter>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
