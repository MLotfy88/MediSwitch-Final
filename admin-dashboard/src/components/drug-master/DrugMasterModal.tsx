// Force re-index
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { Loader2, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DosageTab } from "./DosageTab";
import { GeneralInfoTab } from "./GeneralInfoTab";
import { IngredientsTab } from "./IngredientsTab";
import { InteractionsTab } from "./InteractionsTab";

interface DrugMasterModalProps {
    isOpen: boolean;
    onClose: () => void;
    drugId: number | null; // null for creating new
    onSave: () => void;
}

export function DrugMasterModal({ isOpen, onClose, drugId, onSave }: DrugMasterModalProps) {
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    // Data State
    const [drugData, setDrugData] = useState<any>({});
    const [ingredients, setIngredients] = useState<any[]>([]);
    const [dosages, setDosages] = useState<any[]>([]);
    const [interactions, setInteractions] = useState<{
        drug: any[];
        food: any[];
        disease: any[];
    }>({ drug: [], food: [], disease: [] });

    useEffect(() => {
        if (isOpen && drugId) {
            fetchFullDrugData(drugId);
        } else if (isOpen && !drugId) {
            // Reset for new drug
            setDrugData({});
            setIngredients([]);
            setDosages([]);
            setInteractions({ drug: [], food: [], disease: [] });
        }
    }, [isOpen, drugId]);

    const fetchFullDrugData = async (id: number) => {
        setLoading(true);
        try {
            // Parallel fetch for maximum speed
            // Sequential fetch to avoid potential concurrency limits on backend
            const drugsRes = await api.executeDbQuery("SELECT * FROM drugs WHERE id = ?", [String(id)]);
            const ingredientsRes = await api.executeDbQuery("SELECT * FROM med_ingredients WHERE med_id = ?", [String(id)]);
            const dosagesRes = await api.executeDbQuery("SELECT * FROM dosage_guidelines WHERE med_id = ?", [String(id)]);
            const foodRes = await api.executeDbQuery("SELECT * FROM food_interactions WHERE med_id = ?", [String(id)], 'interactions');
            const diseaseRes = await api.executeDbQuery("SELECT * FROM disease_interactions WHERE med_id = ?", [String(id)], 'interactions');

            const drug = drugsRes[0] || {};
            const ingList = ingredientsRes || [];

            // Now fetch drug-drug interactions based on ingredients
            let drugInteractions: any[] = [];
            if (ingList.length > 0) {
                const placeholders = ingList.map(() => '?').join(',');
                const ingNames = ingList.map((i: any) => i.ingredient);
                // Note: We need to check both ingredient1 and ingredient2 columns if bidirectional
                // But usually we check ingredient1 as the 'source' or match simply.
                // Assuming 'drug_interactions' structure: ingredient1, ingredient2, severity...
                const diRes = await api.executeDbQuery(
                    `SELECT * FROM drug_interactions WHERE ingredient1 IN (${placeholders}) OR ingredient2 IN (${placeholders}) LIMIT 100`, // Limit for performance
                    [...ingNames, ...ingNames],
                    'interactions'
                );
                drugInteractions = diRes || [];
            }

            setDrugData(drug);
            setIngredients(ingList);
            const dosages = dosagesRes || [];
            setDosages(dosages);
            setInteractions({
                drug: drugInteractions,
                food: foodRes || [],
                disease: diseaseRes || [],
            });

            // Smart Merge: Populate missing Drug info from primary Dosage/Clinical record
            if (dosages.length > 0) {
                const clinical = dosages[0];
                const updatedDrug = { ...drug };
                let requestUpdate = false;

                if (!updatedDrug.indication && clinical.ncbi_indications) {
                    updatedDrug.indication = clinical.ncbi_indications;
                    requestUpdate = true;
                }
                if (!updatedDrug.mechanism_of_action && clinical.ncbi_mechanism) {
                    updatedDrug.mechanism_of_action = clinical.ncbi_mechanism;
                    requestUpdate = true;
                }
                if (!updatedDrug.usage && clinical.ncbi_administration) {
                    updatedDrug.usage = clinical.ncbi_administration;
                    requestUpdate = true;
                }
                if (!updatedDrug.pharmacology && clinical.ncbi_mechanism) {
                    // Fallback for pharmacology if mechanism is available
                    updatedDrug.pharmacology = clinical.ncbi_mechanism;
                    requestUpdate = true;
                }

                if (requestUpdate) {
                    setDrugData(updatedDrug);
                }
            }

        } catch (error) {
            console.error("Error fetching drug details:", error);
            toast.error("Failed to load drug details");
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            // 1. Upsert Drug
            // We need a helper to construct dynamic UPDATE/INSERT queries
            if (drugId) {
                // UPDATE
                const keys = Object.keys(drugData).filter(k => k !== 'id');
                const setClause = keys.map(k => `${k} = ?`).join(', ');
                const values = keys.map(k => drugData[k]);
                await api.executeDbQuery(`UPDATE drugs SET ${setClause} WHERE id = ?`, [...values, drugId]);
            } else {
                // INSERT (handle creation logic separately later)
                toast.error("Creation not fully implemented in this demo");
                return;
            }

            // 2. Ingredients (Replace strategy is safest for relationships)
            // But deleting all might break IDs if used elsewhere. 
            // For ingredients, it's (med_id, ingredient) PK, so replace is fine.
            if (drugId) {
                await api.executeDbQuery("DELETE FROM med_ingredients WHERE med_id = ?", [drugId]);
                for (const ing of ingredients) {
                    await api.executeDbQuery(
                        "INSERT INTO med_ingredients (med_id, ingredient) VALUES (?, ?)",
                        [drugId, ing.ingredient]
                    );
                }
            }

            // 3. Dosages & Interactions
            // These usually have their own IDs, so we handle them in their respective tabs 
            // via sub-components or save them here if we tracking dirty state.
            // For now, let's assume the tabs update structure and we just refresh here?
            // Or better: Each tab manages its own save logic via the API, 
            // and this Main Save handles the core Drug Data.

            toast.success("Changes saved successfully");
            onSave();
        } catch (error) {
            console.error("Save error:", error);
            toast.error("Failed to save changes");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-[95vw] w-[1200px] h-[90vh] flex flex-col p-0 gap-0">
                <DialogHeader className="px-6 py-4 border-b bg-muted/40">
                    <div className="flex justify-between items-center">
                        <div>
                            <DialogTitle className="text-xl">
                                {drugId ? `Edit Drug: ${drugData.trade_name || 'Loading...'}` : 'Create New Drug'}
                            </DialogTitle>
                            <DialogDescription>
                                ID: {drugId || 'NEW'} | Updated: {new Date().toLocaleDateString()}
                            </DialogDescription>
                        </div>
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={onClose}>Cancel</Button>
                            <Button onClick={handleSave} disabled={saving} className="bg-green-600 hover:bg-green-700">
                                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                                Save Master Record
                            </Button>
                        </div>
                    </div>
                </DialogHeader>

                {loading ? (
                    <div className="flex-1 flex items-center justify-center">
                        <Loader2 className="w-8 h-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <Tabs defaultValue="info" className="flex-1 flex flex-col overflow-hidden">
                        <div className="px-6 border-b bg-background">
                            <TabsList className="h-12 w-full justify-start bg-transparent p-0 gap-6">
                                <TabsTrigger value="info" className="data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none h-12 px-2 bg-transparent">
                                    General Info
                                </TabsTrigger>
                                <TabsTrigger value="ingredients" className="data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none h-12 px-2 bg-transparent">
                                    Ingredients ({ingredients.length})
                                </TabsTrigger>
                                <TabsTrigger value="dosages" className="data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none h-12 px-2 bg-transparent">
                                    Dosages ({dosages.length})
                                </TabsTrigger>
                                <TabsTrigger value="interactions" className="data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none h-12 px-2 bg-transparent">
                                    Interactions ({interactions.drug.length + interactions.food.length + interactions.disease.length})
                                </TabsTrigger>
                            </TabsList>
                        </div>

                        <div className="flex-1 overflow-auto bg-muted/10">
                            <TabsContent value="info" className="h-full m-0 p-6">
                                <GeneralInfoTab data={drugData} onChange={setDrugData} />
                            </TabsContent>

                            <TabsContent value="ingredients" className="h-full m-0 p-6">
                                <IngredientsTab
                                    ingredients={ingredients}
                                    onChange={setIngredients}
                                    medId={drugId!}
                                />
                            </TabsContent>

                            <TabsContent value="dosages" className="h-full m-0 p-6">
                                <DosageTab
                                    dosages={dosages}
                                    medId={drugId!}
                                    onRefresh={() => drugId && fetchFullDrugData(drugId)}
                                />
                            </TabsContent>

                            <TabsContent value="interactions" className="h-full m-0 p-6">
                                <InteractionsTab
                                    data={interactions}
                                    medId={drugId!}
                                    onRefresh={() => drugId && fetchFullDrugData(drugId)}

                                    onDelete={async (id: number, type: 'drug' | 'food' | 'disease') => {
                                        try {
                                            const table = type === 'drug' ? 'drug_interactions' : type === 'food' ? 'food_interactions' : 'disease_interactions';
                                            await api.executeDbQuery(`DELETE FROM ${table} WHERE id = ?`, [id], 'interactions');
                                            toast.success('Interaction deleted');
                                            if (drugId) fetchFullDrugData(drugId);
                                        } catch (e) {
                                            console.error(e);
                                            toast.error('Failed to delete interaction');
                                        }
                                    }}

                                    onUpdate={async (id: number, type: 'drug' | 'food' | 'disease', data: any) => {
                                        try {
                                            const table = type === 'drug' ? 'drug_interactions' : type === 'food' ? 'food_interactions' : 'disease_interactions';
                                            // Dynamic Update
                                            const keys = Object.keys(data).filter(k => k !== 'id' && k !== 'created_at' && k !== 'updated_at' && data[k] !== null);
                                            const setClause = keys.map(k => `${k} = ?`).join(', ');
                                            const values = keys.map(k => data[k]);

                                            // Remove ID validation temporarily if needed, but safe to assume ID exists
                                            await api.executeDbQuery(`UPDATE ${table} SET ${setClause} WHERE id = ?`, [...values, id], 'interactions');
                                            toast.success('Interaction updated');
                                            // Refresh handled by tab
                                        } catch (e) {
                                            console.error(e);
                                            toast.error('Failed to update interaction');
                                        }
                                    }}
                                />
                            </TabsContent>
                        </div>
                    </Tabs>
                )}
            </DialogContent>
        </Dialog>
    );
}
