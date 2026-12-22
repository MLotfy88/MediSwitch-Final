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
          Child (mg/kg)
        </button>
        <button
          type="button"
          className={patientType === "adult" ? "active" : ""}
          onClick={() => switchType("adult")}
        >
          Adult (total dose)
        </button>
      </div>

      <div className="calc-card">
        <div className="step-title">1. Drug concentration</div>
        <div className="hint">Examples: 250mg/5ml · 125mg/5ml · 100mg/1ml · 500mg</div>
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
            <div className="bad">✕ Unrecognized format — try something like 250mg/5ml</div>
          ) : null}
        </div>

        <div className="step-title" style={{ marginTop: 14 }}>
          2. Patient data
        </div>
        {patientType === "pediatric" ? (
          <div className="field">
            <label htmlFor="calc-weight">Child weight (kg)</label>
            <input
              id="calc-weight"
              type="number"
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="e.g. 18"
            />
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="calc-dose">
            {patientType === "pediatric"
              ? "Required dose (mg/kg)"
              : "Total required dose (mg)"}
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
        <div className="step-title">3. Result</div>
        {result && !result.error && result.totalDoseMg != null ? (
          <div className="result-box">
            <div style={{ fontSize: 11.5, color: "var(--muted-foreground)" }}>
              Total dose for {medName || "this medicine"}
            </div>
            <div className="big">
              {fmt(result.totalDoseMg)} <span style={{ fontSize: 14 }}>mg</span>
            </div>
            {result.volumeMl != null ? (
              <div className="row">
                Required volume: <strong>{fmt(result.volumeMl)} ml</strong>
              </div>
            ) : null}
            {result.units != null ? (
              <div className="row">
                Tablets / capsules: <strong>{fmt(result.units)}</strong>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: "12px 0" }}>
            {result?.error === "invalid_weight"
              ? "Enter the child's weight first"
              : result?.error === "invalid_dose"
                ? "Enter a valid dose"
                : "Enter concentration and dose to see the result"}
          </div>
        )}
        <div className="disclaimer inline">
          Result is a guide for pharmacists and doctors — never dispense without human review.
        </div>
      </div>
    </div>
  );
}
