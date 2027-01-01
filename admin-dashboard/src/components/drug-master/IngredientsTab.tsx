import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

interface IngredientsTabProps {
    ingredients: any[];
    onChange: (ingredients: any[]) => void;
    medId: number;
}

export function IngredientsTab({ ingredients, onChange, medId }: IngredientsTabProps) {
    const [newIng, setNewIng] = useState("");

    const handleAdd = () => {
        if (!newIng.trim()) return;
        // Check duplicate
        if (ingredients.some(i => i.ingredient.toLowerCase() === newIng.trim().toLowerCase())) {
            return;
        }

        const newItem = {
            med_id: medId,
            ingredient: newIng.trim()
        };

        onChange([...ingredients, newItem]);
        setNewIng("");
    };

    const handleRemove = (index: number) => {
        const next = [...ingredients];
        next.splice(index, 1);
        onChange(next);
    };

    return (
        <div className="max-w-2xl mx-auto space-y-6">
            <div className="flex gap-2">
                <Input
                    placeholder="Type ingredient name (e.g. Paracetamol)..."
                    value={newIng}
                    onChange={e => setNewIng(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleAdd()}
                />
                <Button onClick={handleAdd}>
                    <Plus className="w-4 h-4 mr-2" /> Add
                </Button>
            </div>

            <div className="bg-muted/10 rounded-lg border">
                {ingredients.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">
                        No ingredients linked yet.
                    </div>
                ) : (
                    <div className="divide-y">
                        {ingredients.map((ing, idx) => (
                            <div key={idx} className="p-3 flex items-center justify-between group hover:bg-muted/20 transition-colors">
                                <span className="font-medium">{ing.ingredient}</span>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="opacity-0 group-hover:opacity-100 text-red-500 hover:text-red-600 hover:bg-red-50"
                                    onClick={() => handleRemove(idx)}
                                >
                                    <Trash2 className="w-4 h-4" />
                                </Button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <p className="text-xs text-muted-foreground text-center">
                Tip: Ingredients are key for linking interactions. Make sure spelling matches standard database names.
            </p>
        </div>
    );
}
