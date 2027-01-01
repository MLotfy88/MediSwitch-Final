import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface GeneralInfoTabProps {
    data: any;
    onChange: (data: any) => void;
}

export function GeneralInfoTab({ data, onChange }: GeneralInfoTabProps) {
    const handleChange = (field: string, value: any) => {
        onChange({ ...data, [field]: value });
    };

    // 1. Define fields we definitely want to show in specific groups
    const basicFields = ["trade_name", "arabic_name", "category", "company"];
    const pricingFields = ["price", "old_price", "last_price_update"];
    const formFields = ["dosage_form", "dosage_form_ar", "concentration", "unit", "active"];
    const codesFields = ["barcode", "qr_code", "atc_codes"];
    const clinicalFields = ["indication", "pharmacology", "mechanism_of_action", "pharmacodynamics", "usage"];
    const descFields = ["description", "external_links"];

    const allDefinedFields = [
        ...basicFields, ...pricingFields, ...formFields, ...codesFields, ...clinicalFields, ...descFields,
        "id", "created_at", "updated_at", "visits", "has_drug_interaction", "has_food_interaction", "has_disease_interaction"
    ];

    // 2. Find any "extra" fields in the data object that aren't in our lists
    const extraFields = Object.keys(data || {}).filter(key =>
        !allDefinedFields.includes(key) &&
        !key.startsWith("_") // Skip internal keys
    );

    const renderField = (field: string) => {
        const value = data[field] || "";
        const label = field.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase());
        const isLong = ["description", "indication", "mechanism_of_action", "pharmacology", "pharmacodynamics", "usage", "external_links"].includes(field) || (typeof value === "string" && value.length > 60);

        return (
            <div key={field} className={isLong ? "col-span-2" : "col-span-1"}>
                <Label className="text-sm font-medium text-foreground/80 mb-2 block capitalize">
                    {label}
                </Label>
                {isLong ? (
                    <Textarea
                        value={value}
                        onChange={e => handleChange(field, e.target.value)}
                        className="min-h-[100px] font-mono text-base p-3 resize-y"
                    />
                ) : (
                    <Input
                        value={value}
                        onChange={e => handleChange(field, e.target.value)}
                        type={field.includes('price') && field !== 'last_price_update' ? "number" : "text"}
                        className="h-10 text-base"
                    />
                )}
            </div>
        );
    };

    return (
        <div className="space-y-8 max-w-5xl mx-auto">
            <section>
                <h3 className="text-lg font-semibold mb-4 border-b pb-2">Basic Identification</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                    {basicFields.map(renderField)}
                </div>
            </section>

            <section>
                <h3 className="text-lg font-semibold mb-4 border-b pb-2">Pricing & Market</h3>
                <div className="grid grid-cols-3 gap-x-6 gap-y-4">
                    {pricingFields.map(renderField)}
                </div>
            </section>

            <section>
                <h3 className="text-lg font-semibold mb-4 border-b pb-2">Formulation & Strength</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                    {formFields.map(renderField)}
                </div>
            </section>

            <section>
                <h3 className="text-lg font-semibold mb-4 border-b pb-2">Codes & Reference</h3>
                <div className="grid grid-cols-3 gap-x-6 gap-y-4">
                    {codesFields.map(renderField)}
                </div>
            </section>

            <section>
                <h3 className="text-lg font-semibold mb-4 border-b pb-2">Clinical Pharmacology</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                    {clinicalFields.map(renderField)}
                </div>
            </section>

            <section>
                <h3 className="text-lg font-semibold mb-4 border-b pb-2">Additional Details</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                    {descFields.map(renderField)}
                </div>
            </section>

            {extraFields.length > 0 && (
                <section>
                    <h3 className="text-lg font-semibold mb-4 border-b pb-2 text-amber-600">Other Fields (Dynamic)</h3>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                        {extraFields.map(renderField)}
                    </div>
                </section>
            )}
        </div>
    );
}
