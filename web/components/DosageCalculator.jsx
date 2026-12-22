"use client";

import { useMemo, useState } from "react";
import { calculate, parseConcentration } from "../lib/dosage";

/**
 * Port of the app's UniversalDosageCalculator.
 * pediatric: dose input (mg/kg) × weight (kg) → total mg → volume/units
 * adult:     dose input is the total mg → volume/units
 */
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

  const fmt = (n) =>
    n == null ? "—" : Number(n).toLocaleString("ar-EG", { maximumFractionDigits: 2 });

  return (
    <div>
      <div className="seg">
        <button className={patientType === "pediatric" ? "active" : ""} onClick={() => switchType("pediatric")}>
          👶 طفل (مجم/كجم)
        </button>
        <button className={patientType === "adult" ? "active" : ""} onClick={() => switchType("adult")}>
          🧑 بالغ (مجم)
        </button>
      </div>

      <div className="calc-card">
        <div className="step-title">1️⃣ تركيز الدواء</div>
        <div className="hint">أمثلة: 250mg/5ml — 125mg/5ml — 100mg/1ml — 500mg</div>
        <div className="field">
          <input
            type="text"
            value={concentration}
            onChange={(e) => setConcentration(e.target.value)}
            placeholder="مثال: 250mg/5ml"
            dir="ltr"
          />
          {parsed ? (
            <div style={{ color: "var(--success)", fontSize: 12, marginTop: 4 }}>
              ✅ صحيح: {parsed.amount} {parsed.unit}
              {parsed.volume != null ? ` / ${parsed.volume} ${parsed.volumeUnit}` : " (قرص/كبسولة)"}
            </div>
          ) : concentration ? (
            <div style={{ color: "var(--danger)", fontSize: 12, marginTop: 4 }}>
              ❌ صيغة غير مفهومة — جرّب مثل 250mg/5ml
            </div>
          ) : null}
        </div>

        <div className="step-title">2️⃣ بيانات المريض</div>
        {patientType === "pediatric" ? (
          <div className="field">
            <label>وزن الطفل (كجم)</label>
            <input
              type="number"
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="مثال: 18"
            />
          </div>
        ) : null}
        <div className="field">
          <label>
            {patientType === "pediatric"
              ? "الجرعة المطلوبة (مجم/كجم)"
              : "الجرعة الكلية المطلوبة (مجم)"}
          </label>
          <input
            type="number"
            inputMode="decimal"
            value={dose}
            onChange={(e) => setDose(e.target.value)}
          />
        </div>
      </div>

      <div className="calc-card">
        <div className="step-title">3️⃣ النتيجة</div>
        {result && !result.error && result.totalDoseMg != null ? (
          <div className="result-box">
            <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>
              الجرعة الكلية لـ {medName || "الدواء"}
            </div>
            <div className="big">
              {fmt(result.totalDoseMg)} <span style={{ fontSize: 14 }}>مجم</span>
            </div>
            {result.volumeMl != null ? (
              <div className="row">
                🧪 الحجم المطلوب:{" "}
                <strong>{fmt(result.volumeMl)} مل</strong>
              </div>
            ) : null}
            {result.units != null ? (
              <div className="row">
                💊 عدد الأقراص/الكبسولات: <strong>{fmt(result.units)}</strong>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: "12px 0" }}>
            {result?.error === "invalid_weight"
              ? "أدخل وزن الطفل أولًا"
              : result?.error === "invalid_dose"
                ? "أدخل جرعة صحيحة"
                : "أدخل التركيز والبيانات لعرض النتيجة"}
          </div>
        )}
        <div className="disclaimer" style={{ margin: "10px 0 0" }}>
          ⚕️ نتيجة الحساب استرشادية للصيدلي/الطبيب — لا تُستخدم لصرف دواء بدون مراجعة بشرية.
        </div>
      </div>
    </div>
  );
}
