"use client";

import { useMemo, useState } from "react";
import { calculate, parseConcentration } from "../lib/dosage";

function fmt(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  return Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/**
 * Port of the app's UniversalDosageCalculator.
 * pediatric: dose input (mg/kg) × weight (kg) → total mg → volume/units
 * adult:     dose input is the total mg → volume/units
 */
const CONC_PRESETS = ["250mg/5ml", "125mg/5ml", "100mg/1ml", "500mg", "1g"];
const WEIGHT_PRESETS = [5, 10, 15, 20, 25, 30];

export default function DosageCalculator({ defaultConcentration = "", medName }) {
  const [concentration, setConcentration] = useState(defaultConcentration || "");
  const [patientType, setPatientType] = useState("pediatric");
  const [weight, setWeight] = useState("");
  const [dose, setDose] = useState("10");

  const parsed = useMemo(() => parseConcentration(concentration), [concentration]);
  const result = useMemo(() => {
    if (!parsed) return null;
    return calculate({ patientType, doseInput: dose, weightKg: weight, concentration });
  }, [parsed, patientType, dose, weight, concentration]);

  function switchType(type) {
    setPatientType(type);
    setDose(type === "adult" ? "500" : "10");
  }

  return (
    <div>
      <div className="seg" role="tablist" aria-label="Patient type">
        <button
          type="button"
          className={patientType === "pediatric" ? "active" : ""}
          onClick={() => switchType("pediatric")}
        >
          طفل (مجم/كجم)
        </button>
        <button
          type="button"
          className={patientType === "adult" ? "active" : ""}
          onClick={() => switchType("adult")}
        >
          بالغ (جرعة كاملة)
        </button>
      </div>

      <div className="calc-card">
        <div className="step-title">١. تركيز الدواء</div>
        <div className="hint" style={{ fontFamily: "Cairo, sans-serif" }}>
          أمثلة: 250mg/5ml · 125mg/5ml · 100mg/1ml · 500mg
        </div>
        <div className="field">
          <input
            type="text"
            value={concentration}
            onChange={(e) => setConcentration(e.target.value)}
            placeholder="e.g. 250mg/5ml"
            dir="ltr"
            aria-label="Drug concentration"
          />
          {parsed ? (
            <div className="ok">
              ✓ Valid: {parsed.amount} {parsed.unit}
              {parsed.volume != null
                ? ` / ${parsed.volume} ${parsed.volumeUnit}`
                : " (tablet/capsule)"}
            </div>
          ) : concentration ? (
            <div className="bad">✕ صيغة غير مفهومة — جرّب شكل 250mg/5ml</div>
          ) : null}
        </div>

        <div className="calc-presets" aria-label="Quick concentrations">
          {CONC_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={concentration === preset ? "active" : ""}
              onClick={() => setConcentration(preset)}
              dir="ltr"
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="step-title" style={{ marginTop: 14 }}>
          ٢. بيانات المريض
        </div>
        {patientType === "pediatric" ? (
          <div className="field">
            <label htmlFor="calc-weight">
              وزن الطفل (كجم)
              {weight ? <span className="field-value">{weight} kg</span> : null}
            </label>
            <input
              id="calc-weight"
              type="number"
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="مثال: 18"
            />
            <div className="calc-presets" aria-label="Quick weights">
              {WEIGHT_PRESETS.map((kg) => (
                <button
                  key={kg}
                  type="button"
                  className={weight === String(kg) ? "active" : ""}
                  onClick={() => setWeight(String(kg))}
                >
                  {kg} كجم
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="calc-dose">
            {patientType === "pediatric"
              ? "الجرعة المطلوبة (مجم/كجم)"
              : "إجمالي الجرعة المطلوبة (مجم)"}
          </label>
          <input
            id="calc-dose"
            type="number"
            inputMode="decimal"
            value={dose}
            onChange={(e) => setDose(e.target.value)}
          />
        </div>
      </div>

      <div className="calc-card">
        <div className="step-title">٣. النتيجة</div>
        {result && !result.error && result.totalDoseMg != null ? (
          <div className="result-box">
            <div style={{ fontSize: 11.5, color: "var(--muted-foreground)", fontFamily: "Cairo, sans-serif" }}>
              الإجمالي المطلوب لـ {medName || "هذا الدواء"}
            </div>
            <div className="big">
              {fmt(result.totalDoseMg)} <span style={{ fontSize: 14 }}>mg</span>
            </div>
            {result.volumeMl != null ? (
              <div className="row">
                الحجم المطلوب: <strong>{fmt(result.volumeMl)} ml</strong>
              </div>
            ) : null}
            {result.units != null ? (
              <div className="row">
                عدد الأقراص / الكبسولات: <strong>{fmt(result.units)}</strong>
              </div>
            ) : null}
            {patientType === "pediatric" && weight ? (
              <div className="row" style={{ fontSize: 11.5, color: "var(--muted-foreground)" }}>
                {fmt(weight)} kg × {fmt(dose)} mg/kg
              </div>
            ) : null}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: "12px 0", fontFamily: "Cairo, sans-serif" }}>
            {result?.error === "invalid_weight"
              ? "أدخل وزن الطفل أولًا"
              : result?.error === "invalid_dose"
                ? "أدخل جرعة صحيحة"
                : "أدخل التركيز والجرعة لعرض النتيجة"}
          </div>
        )}
        <div className="disclaimer inline" style={{ fontFamily: "Cairo, sans-serif" }}>
          النتيجة إرشادية للصيادلة والأطباء — لا تُصرف دون مراجعة بشرية.
        </div>
      </div>
    </div>
  );
}
