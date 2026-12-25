"use client";

import { useMemo, useState } from "react";
import { calculate, parseConcentration } from "../lib/dosage";
import {
  CalculatorIcon,
  CheckIcon,
  DropletIcon,
  FlaskIcon,
  PillIcon,
  RepeatIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "./Icons";

function fmt(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  return Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

const CONC_PRESETS = ["250mg/5ml", "125mg/5ml", "100mg/1ml", "500mg", "1g"];
const WEIGHT_PRESETS = [5, 10, 15, 20, 25, 30, 40, 50];
const CHILD_DOSE_PRESETS = [5, 10, 15, 20];
const ADULT_DOSE_PRESETS = [250, 500, 1000];

function ChildGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="7.5" r="3.1" />
      <path d="M6.6 21v-2.8a5.4 5.4 0 0 1 10.8 0V21" />
      <path d="M9.7 21v-2.6M14.3 21v-2.6" />
    </svg>
  );
}

function AdultGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="6.5" r="3.3" />
      <path d="M4.8 21v-4.1a7.2 7.2 0 0 1 14.4 0V21" />
    </svg>
  );
}

function CopyGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2.5" />
      <path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" />
    </svg>
  );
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
  const [copied, setCopied] = useState(false);

  const parsed = useMemo(() => parseConcentration(concentration), [concentration]);
  const result = useMemo(() => {
    if (!parsed) return null;
    return calculate({ patientType, doseInput: dose, weightKg: weight, concentration });
  }, [parsed, patientType, dose, weight, concentration]);

  const hasResult = Boolean(result && !result.error && result.totalDoseMg != null);
  const isLiquid = hasResult && result.volumeMl != null;
  const dosePresets = patientType === "pediatric" ? CHILD_DOSE_PRESETS : ADULT_DOSE_PRESETS;

  function switchType(type) {
    if (type === patientType) return;
    setPatientType(type);
    setDose(type === "adult" ? "500" : "10");
    setCopied(false);
  }

  function pickConcentration(value) {
    setConcentration(value);
    setCopied(false);
  }

  async function copyResult() {
    if (!hasResult) return;
    const lines = [
      "نتيجة حاسبة الجرعات — MediSwitch",
      `نوع المريض: ${patientType === "pediatric" ? "طفل" : "بالغ"}`,
      `تركيز الدواء: ${concentration}`,
      patientType === "pediatric" && weight ? `الوزن: ${fmt(weight)} كجم` : null,
      `الجرعة: ${fmt(dose)} ${patientType === "pediatric" ? "مجم/كجم" : "مجم"}`,
      `إجمالي الجرعة: ${fmt(result.totalDoseMg)} مجم`,
      result.volumeMl != null ? `الحجم المطلوب: ${fmt(result.volumeMl)} مل` : null,
      result.units != null ? `عدد الأقراص/الكبسولات: ${fmt(result.units)}` : null,
      "النتيجة إرشادية — راجع الصيدلي قبل الصرف.",
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  let emptyMessage = "أكمل البيانات لعرض النتيجة";
  if (!parsed) emptyMessage = "أدخل تركيز الدواء أولًا (مثل 250mg/5ml)";
  else if (result?.error === "invalid_weight") emptyMessage = "أدخل وزن الطفل لحساب الجرعة";
  else if (result?.error === "invalid_dose") emptyMessage = "أدخل جرعة صحيحة أكبر من صفر";

  return (
    <div className="calc-layout">
      <div className="calc-form-col">
        <section className="calc-panel" aria-label="نوع المريض">
          <div className="calc-panel-head">
            <span className="calc-step">١</span>
            <div>
              <h2>نوع المريض</h2>
              <p>اختر الفئة العمرية لتحديد طريقة حساب الجرعة</p>
            </div>
          </div>
          <div className="patient-seg" role="tablist" aria-label="نوع المريض">
            <button
              type="button"
              role="tab"
              aria-selected={patientType === "pediatric"}
              className={patientType === "pediatric" ? "active" : ""}
              onClick={() => switchType("pediatric")}
            >
              <span className="p-icon"><ChildGlyph /></span>
              <span>
                <strong>طفل</strong>
                <small>الجرعة حسب الوزن (مجم/كجم)</small>
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={patientType === "adult"}
              className={patientType === "adult" ? "active" : ""}
              onClick={() => switchType("adult")}
            >
              <span className="p-icon"><AdultGlyph /></span>
              <span>
                <strong>بالغ</strong>
                <small>إجمالي الجرعة (مجم)</small>
              </span>
            </button>
          </div>
        </section>

        <section className="calc-panel" aria-label="تركيز الدواء">
          <div className="calc-panel-head">
            <span className="calc-step">٢</span>
            <div>
              <h2>تركيز الدواء</h2>
              <p>اكتب التركيز كما هو على العلبة أو اختر من الأمثلة</p>
            </div>
          </div>
          <div className="field">
            <label htmlFor="calc-concentration">التركيز (مجم لكل مل أو وحدة)</label>
            <div className="calc-input has-icon">
              <FlaskIcon size={17} />
              <input
                id="calc-concentration"
                type="text"
                value={concentration}
                onChange={(e) => {
                  setConcentration(e.target.value);
                  setCopied(false);
                }}
                placeholder="250mg/5ml"
                dir="ltr"
                autoComplete="off"
                spellCheck="false"
                aria-label="تركيز الدواء"
              />
            </div>
            {parsed ? (
              <div className="calc-status ok">
                <CheckIcon size={14} />
                <span>
                  صيغة صحيحة:{" "}
                  <bdi dir="ltr">
                    {parsed.amount} {parsed.unit}
                    {parsed.volume != null
                      ? ` / ${parsed.volume} ${parsed.volumeUnit}`
                      : " (قرص / كبسولة)"}
                  </bdi>
                </span>
              </div>
            ) : concentration ? (
              <div className="calc-status bad">
                <span>✕</span>
                <span>
                  صيغة غير مفهومة — جرّب <bdi dir="ltr">250mg/5ml</bdi> أو{" "}
                  <bdi dir="ltr">500mg</bdi>
                </span>
              </div>
            ) : null}
          </div>
          <div className="calc-preset-row">
            <span className="calc-preset-label">أمثلة سريعة:</span>
            <div className="calc-presets" aria-label="تركيزات شائعة">
              {CONC_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={concentration === preset ? "active" : ""}
                  aria-pressed={concentration === preset}
                  onClick={() => pickConcentration(preset)}
                  dir="ltr"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="calc-panel" aria-label="بيانات المريض والجرعة">
          <div className="calc-panel-head">
            <span className="calc-step">٣</span>
            <div>
              <h2>{patientType === "pediatric" ? "بيانات الطفل" : "الجرعة المطلوبة"}</h2>
              <p>
                {patientType === "pediatric"
                  ? "أدخل وزن الطفل والجرعة الموصوفة لكل كجم"
                  : "أدخل إجمالي الجرعة الموصوفة للمريض"}
              </p>
            </div>
          </div>

          {patientType === "pediatric" ? (
            <div className="field">
              <label htmlFor="calc-weight">وزن الطفل (كجم)</label>
              <div className="calc-input has-icon has-suffix">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 21h14l-1.6-13.5a2 2 0 0 0-2-1.8H8.6a2 2 0 0 0-2 1.8L5 21Z" />
                  <path d="M9.5 10.5a2.5 2.5 0 0 0 5 0" />
                  <path d="M12 5.7V4" />
                </svg>
                <input
                  id="calc-weight"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.1"
                  value={weight}
                  onChange={(e) => {
                    setWeight(e.target.value);
                    setCopied(false);
                  }}
                  placeholder="مثال: 18"
                  dir="ltr"
                />
                <span className="suffix">kg</span>
              </div>
              <div className="calc-presets" aria-label="أوزان شائعة">
                {WEIGHT_PRESETS.map((kg) => (
                  <button
                    key={kg}
                    type="button"
                    className={weight === String(kg) ? "active" : ""}
                    aria-pressed={weight === String(kg)}
                    onClick={() => {
                      setWeight(String(kg));
                      setCopied(false);
                    }}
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
                ? "الجرعة الموصوفة (مجم لكل كجم)"
                : "إجمالي الجرعة الموصوفة (مجم)"}
            </label>
            <div className="calc-input has-suffix">
              <input
                id="calc-dose"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.1"
                value={dose}
                onChange={(e) => {
                  setDose(e.target.value);
                  setCopied(false);
                }}
                dir="ltr"
              />
              <span className="suffix">{patientType === "pediatric" ? "mg/kg" : "mg"}</span>
            </div>
            <div className="calc-presets" aria-label="جرعات شائعة">
              {dosePresets.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={dose === String(value) ? "active" : ""}
                  aria-pressed={dose === String(value)}
                  onClick={() => {
                    setDose(String(value));
                    setCopied(false);
                  }}
                >
                  {value} {patientType === "pediatric" ? "مجم/كجم" : "مجم"}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      <aside className="calc-result-col">
        <section
          className={`calc-result-card ${hasResult ? "has-result" : ""} ${
            isLiquid ? "mode-liquid" : "mode-solid"
          }`}
          aria-live="polite"
          aria-label="نتيجة الحساب"
        >
          <div className="calc-result-head">
            <div className="calc-panel-head" style={{ marginBottom: 0 }}>
              <span className="calc-step">٤</span>
              <div>
                <h2>النتيجة</h2>
                <p>تتحدّث تلقائيًا مع كل تغيير</p>
              </div>
            </div>
            <span className={`calc-live ${hasResult ? "on" : ""}`}>
              {hasResult ? "جاهزة" : "بانتظار البيانات"}
            </span>
          </div>

          {hasResult ? (
            <>
              <div className="calc-result-hero">
                <span>إجمالي الجرعة المطلوبة{medName ? ` — ${medName}` : ""}</span>
                <div className="num" dir="ltr">
                  {fmt(result.totalDoseMg)} <small>mg</small>
                </div>
              </div>

              <div className="calc-stat-grid">
                {result.volumeMl != null ? (
                  <>
                    <div className="calc-stat">
                      <div className="k">الحجم المطلوب</div>
                      <div className="v">{fmt(result.volumeMl)} مل</div>
                    </div>
                    <div className="calc-stat">
                      <div className="k">التركيز المستخدم</div>
                      <div className="v small">{concentration}</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="calc-stat">
                      <div className="k">عدد الأقراص / الكبسولات</div>
                      <div className="v">{fmt(result.units)}</div>
                    </div>
                    <div className="calc-stat">
                      <div className="k">تركيز الوحدة</div>
                      <div className="v small">
                        {parsed.amount} {parsed.unit}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {isLiquid && patientType === "pediatric" ? (
                <div className="calc-split">
                  <span>
                    <RepeatIcon size={14} /> لو الجرعة مقسمة على اليوم:
                  </span>
                  <span>
                    مرتين <strong>{fmt(result.volumeMl / 2)} مل</strong>
                  </span>
                  <span>
                    ٣ مرات <strong>{fmt(result.volumeMl / 3)} مل</strong>
                  </span>
                </div>
              ) : null}

              <div className="calc-formula">
                <span>المعادلة:</span>
                <code dir="ltr">
                  {patientType === "pediatric"
                    ? `${fmt(weight)} kg × ${fmt(dose)} mg/kg = ${fmt(result.totalDoseMg)} mg`
                    : `${fmt(dose)} mg`}
                </code>
              </div>

              <button
                type="button"
                className={`calc-copy-btn ${copied ? "copied" : ""}`}
                onClick={copyResult}
              >
                {copied ? <CheckIcon size={15} /> : <CopyGlyph />}
                {copied ? "تم نسخ النتيجة" : "نسخ النتيجة"}
              </button>
            </>
          ) : (
            <div className="calc-result-empty">
              <span className="icon" aria-hidden="true">
                <CalculatorIcon size={26} />
              </span>
              <strong>{emptyMessage}</strong>
              <p>النتيجة تظهر تلقائيًا بمجرد إدخال التركيز والجرعة والوزن (للأطفال).</p>
            </div>
          )}

          <div className="disclaimer inline calc-disclaimer">
            النتيجة إرشادية للصيادلة والأطباء — لا تُصرف دون مراجعة بشرية.
          </div>
        </section>

        <div className="calc-tips">
          <h3>
            <ShieldCheckIcon size={16} />
            تذكير سريع قبل الصرف
          </h3>
          <ul>
            <li>تأكد أن الجرعة المكتوبة بوحدة مجم/كجم مناسبة لعمر ووزن الطفل.</li>
            <li>في الشراب: رجّ الزجاجة جيدًا واستخدم سرنجة القياس المرفقة.</li>
            <li>راجع الصيدلي أو الطبيب قبل تبديل شكل الدواء أو تركيزه.</li>
          </ul>
        </div>

        <div className="calc-feature-row" aria-hidden="true">
          <span><DropletIcon size={14} /> شراب</span>
          <span><PillIcon size={14} /> أقراص وكبسولات</span>
          <span><SparklesIcon size={14} /> حساب فوري</span>
        </div>
      </aside>
    </div>
  );
}
