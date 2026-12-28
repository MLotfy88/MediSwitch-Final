"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import DosageCalculator from "./DosageCalculator";
import DrugCard from "./DrugCard";
import AdSlot from "./AdSlot";
import { API_BASE } from "../lib/site";
import { addToHistory } from "../lib/store";
import { formatPrice, formatUpdateDate, priceChange } from "../lib/format";
import {
  alternativesCountText,
  cleanField,
  cleanPrice,
  displayNames,
  formatCompany,
  getDosageForm,
  splitActive,
  splitCategory,
  splitParagraphs,
  validOldPrice,
} from "../lib/drugDisplay";
import {
  AlertTriangleIcon,
  BarcodeIcon,
  BookOpenIcon,
  BuildingIcon,
  ChevronLeftIcon,
  CompareIcon,
  DropletsIcon,
  FlaskIcon,
  HeartPulseIcon,
  InfoIcon,
  PillIcon,
  RepeatIcon,
  ShieldCheckIcon,
  TagIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from "./Icons";

const SEVERITY_ORDER = ["major", "moderate", "minor", "unknown"];
const SEVERITY_BADGE_LABEL = {
  major: "تداخل خطير",
  moderate: "تداخل متوسط",
  minor: "تداخل بسيط",
  unknown: "تداخل غير محدد",
};
const SEVERITY_STAT_LABEL = {
  major: "خطير",
  moderate: "متوسط",
  minor: "بسيط",
  unknown: "غير محدد",
};

function severityKey(severity) {
  const s = String(severity || "").toLowerCase();
  if (s.includes("major") || s.includes("contraindicated")) return "major";
  if (s.includes("moderate")) return "moderate";
  if (s.includes("minor")) return "minor";
  return "unknown";
}

/**
 * Decompress the app's zlib text blobs (array of byte values) using the
 * browser's native DecompressionStream — same data the Flutter app decodes.
 */
async function inflateOnce(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function decompressBlob(blob) {
  try {
    let bytes = null;
    if (Array.isArray(blob)) {
      bytes = Uint8Array.from(blob);
    } else if (typeof blob === "string") {
      let parsed = null;
      try {
        parsed = JSON.parse(blob);
      } catch {}
      if (Array.isArray(parsed)) bytes = Uint8Array.from(parsed);
      else if (parsed && Array.isArray(parsed.data)) bytes = Uint8Array.from(parsed.data);
    }
    if (!bytes || bytes.length < 2) return "";
    // Some rows are nested zlib streams (same recursive decoding as the app).
    let out = bytes;
    for (let layer = 0; layer < 3; layer += 1) {
      out = await inflateOnce(out);
      const nested =
        out.length >= 2 &&
        out[0] === 0x78 &&
        (out[1] === 0x01 || out[1] === 0x5e || out[1] === 0x9c || out[1] === 0xda);
      if (!nested) break;
    }
    return new TextDecoder("utf-8").decode(out);
  } catch {
    return "";
  }
}

function InteractionRow({ item }) {
  const severity = severityKey(item.severity);
  const [effect, setEffect] = useState(() => cleanField(item.arabic_effect));
  const [recommendation, setRecommendation] = useState(() =>
    cleanField(item.arabic_recommendation),
  );

  useEffect(() => {
    let alive = true;
    async function hydrate() {
      let nextEffect = "";
      if (item.effect_blob) nextEffect = cleanField(await decompressBlob(item.effect_blob));
      if (!nextEffect) nextEffect = cleanField(item.arabic_effect);
      let nextRecommendation = "";
      if (item.recommendation_blob) {
        nextRecommendation = cleanField(await decompressBlob(item.recommendation_blob));
      }
      if (!nextRecommendation) nextRecommendation = cleanField(item.arabic_recommendation);
      if (alive) {
        setEffect(nextEffect);
        setRecommendation(nextRecommendation);
      }
    }
    if (item.effect_blob || item.recommendation_blob) hydrate();
    return () => {
      alive = false;
    };
  }, [item]);

  const ingredient1 = cleanField(item.ingredient1);
  const ingredient2 = cleanField(item.ingredient2);

  return (
    <div className={`drug-ix-card sev-${severity}`}>
      <div className="drug-ix-head">
        <span className="drug-ix-icon">
          <AlertTriangleIcon size={16} />
        </span>
        <div className="drug-ix-names" dir="ltr">
          <span>{ingredient1 || "—"}</span>
          <span className="drug-ix-plus">+</span>
          <span>{ingredient2 || "—"}</span>
        </div>
        <span className={`badge ${severity} drug-ix-badge`}>
          {SEVERITY_BADGE_LABEL[severity]}
        </span>
      </div>
      {effect || recommendation ? (
        <div className="drug-ix-bodies">
          {effect ? (
            <div className="drug-ix-body">
              <strong>التأثير المحتمل</strong>
              <p dir="auto">{effect}</p>
            </div>
          ) : null}
          {recommendation ? (
            <div className="drug-ix-body">
              <strong>التوصية</strong>
              <p dir="auto">{recommendation}</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function DrugTabs({
  drug,
  alternatives = [],
  interactions: initialInteractions = [],
  medId,
}) {
  const tabs = [
    { id: "info", label: "معلومات", Icon: InfoIcon },
    { id: "dosage", label: "الجرعات", Icon: DropletsIcon },
    { id: "similarities", label: "المثائل", Icon: CompareIcon },
    { id: "alternatives", label: "البدائل", Icon: RepeatIcon },
    { id: "interactions", label: "التفاعلات", Icon: AlertTriangleIcon },
  ];
  const [active, setActive] = useState("info");
  const [interactions, setInteractions] = useState(initialInteractions);

  useEffect(() => {
    if (drug && drug.id !== undefined && drug.id !== null) addToHistory(drug);
  }, [drug]);

  // Interactions load on the client instead of during SSR: the DDInter
  // json_each lookup is the heaviest D1 read in the whole drug page, and
  // running it for every crawler hit burned the free-tier daily row-read
  // quota. The endpoint is CDN-cached for 6h, so real users still get it
  // cheaply after hydration.
  useEffect(() => {
    if (!medId) return;
    let alive = true;
    const cacheKey = `mediswitch_ix_v2_${medId}`;
    try {
      const raw = sessionStorage.getItem(cacheKey);
      if (raw) setInteractions(JSON.parse(raw));
    } catch {}
    fetch(`${API_BASE}/api/interactions?med_id=${encodeURIComponent(medId)}&limit=50&v=2`, {
      headers: { Accept: "application/json" },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        const list = payload && Array.isArray(payload.data) ? payload.data : [];
        if (!alive) return;
        setInteractions(list);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(list));
        } catch {}
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [medId]);

  const sortedAlternatives = useMemo(
    () =>
      [...alternatives].sort(
        (a, b) =>
          (cleanPrice(a.price) ?? Number.MAX_SAFE_INTEGER) -
          (cleanPrice(b.price) ?? Number.MAX_SAFE_INTEGER),
      ),
    [alternatives],
  );

  const severityCounts = useMemo(() => {
    const counts = { major: 0, moderate: 0, minor: 0, unknown: 0 };
    for (const item of interactions) counts[severityKey(item.severity)] += 1;
    return counts;
  }, [interactions]);

  const topSeverity =
    SEVERITY_ORDER.find((key) => severityCounts[key] > 0) || "unknown";

  const names = displayNames(drug);
  const displayName = names.display;
  const activeName = cleanField(drug.active);
  const form = getDosageForm(drug);
  const actives = splitActive(drug.active);
  const categoryParts = splitCategory(drug.category);
  const company = formatCompany(drug.company);
  const concentration = cleanField(drug.concentration);
  const barcode = cleanField(drug.barcode);
  const updated = formatUpdateDate(drug.last_price_update);
  const priceNum = cleanPrice(drug.price);
  const descriptionParas = splitParagraphs(drug.description);
  const usageParas = splitParagraphs(drug.usage);
  const similarTop = sortedAlternatives.slice(0, 20);
  const altCount = sortedAlternatives.length;

  const facts = [];
  if (actives.length) {
    facts.push({
      key: "active",
      label: "المادة الفعالة",
      tone: "blue",
      icon: <FlaskIcon size={17} />,
      value: (
        <span className="drug-chip-row">
          {actives.map((item, index) => (
            <span key={`${item}-${index}`} className="drug-mini-chip" dir="auto">
              {item}
            </span>
          ))}
        </span>
      ),
    });
  }
  if (company) {
    facts.push({
      key: "company",
      label: "الشركة المنتجة",
      tone: "violet",
      icon: <BuildingIcon size={17} />,
      value: (
        <bdi className="drug-ltr-inline" dir="auto">
          {company}
        </bdi>
      ),
    });
  }
  if (categoryParts.length) {
    facts.push({
      key: "category",
      label: "التصنيف الدوائي",
      tone: "teal",
      icon: <TagIcon size={17} />,
      value: (
        <span className="drug-chip-row">
          {categoryParts.map((item, index) => (
            <span key={`${item}-${index}`} className="drug-mini-chip" dir="auto">
              {item}
            </span>
          ))}
        </span>
      ),
    });
  }
  if (form.primary) {
    facts.push({
      key: "form",
      label: "الشكل الصيدلي",
      tone: "green",
      icon: <PillIcon size={17} />,
      value: (
        <>
          <span>{form.primary}</span>
          {form.secondary ? (
            <span className="drug-fact-sub" dir="ltr" lang="en">
              {form.secondary}
            </span>
          ) : null}
        </>
      ),
    });
  }
  if (concentration) {
    facts.push({
      key: "concentration",
      label: "التركيز",
      tone: "amber",
      icon: <DropletsIcon size={17} />,
      value: (
        <bdi className="drug-ltr-inline" dir="ltr">
          {concentration}
        </bdi>
      ),
    });
  }
  if (barcode) {
    facts.push({
      key: "barcode",
      label: "الباركود",
      tone: "slate",
      icon: <BarcodeIcon size={17} />,
      value: (
        <bdi className="drug-ltr-inline drug-barcode" dir="ltr">
          {barcode}
        </bdi>
      ),
    });
  }

  const hasInfo = facts.length > 0 || descriptionParas.length > 0 || usageParas.length > 0;
  const interactionCountLabel = `${interactions.length} ${
    interactions.length === 1 ? "تفاعل" : "تفاعلات"
  }`;

  return (
    <>
      <div className="drug-tabs" role="tablist" aria-label="أقسام معلومات الدواء">
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`drug-tab-${id}`}
            aria-selected={active === id}
            aria-controls="drug-tabpanel"
            className={`drug-tab ${active === id ? "active" : ""}`}
            onClick={() => setActive(id)}
          >
            <Icon size={18} />
            <span>{label}</span>
            {id === "interactions" && interactions.length ? (
              <span className={`drug-tab-count sev-${topSeverity}`}>{interactions.length}</span>
            ) : null}
          </button>
        ))}
      </div>

      <div
        className="drug-tabpanel"
        id="drug-tabpanel"
        role="tabpanel"
        aria-labelledby={`drug-tab-${active}`}
        tabIndex={0}
      >
        {/* ============ Info ============ */}
        {active === "info" ? (
          <div className="drug-panel drug-info-panel">
            {facts.length ? (
              <section className="drug-info-block" aria-label="المعلومات الأساسية">
                <header className="drug-panel-head">
                  <span className="drug-panel-icon tone-blue">
                    <InfoIcon size={18} />
                  </span>
                  <div>
                    <h2>المعلومات الأساسية</h2>
                    <p>بيانات الدواء المسجلة في دليل MediSwitch</p>
                  </div>
                </header>
                <div className="drug-facts-grid">
                  {facts.map((fact) => (
                    <div className="drug-fact" key={fact.key}>
                      <div className="drug-fact-top">
                        <span className={`drug-fact-icon tone-${fact.tone}`}>{fact.icon}</span>
                        <span className="drug-fact-label">{fact.label}</span>
                      </div>
                      <div className="drug-fact-value">{fact.value}</div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {descriptionParas.length || usageParas.length ? (
              <div className="drug-prose-list">
                {descriptionParas.length ? (
                  <article className="drug-prose-card">
                    <div className="drug-prose-head">
                      <span className="drug-fact-icon tone-blue">
                        <BookOpenIcon size={17} />
                      </span>
                      <h3>الوصف</h3>
                    </div>
                    <div className="drug-prose-body" dir="auto">
                      {descriptionParas.map((paragraph, index) => (
                        <p key={index}>{paragraph}</p>
                      ))}
                    </div>
                  </article>
                ) : null}
                {usageParas.length ? (
                  <article className="drug-prose-card">
                    <div className="drug-prose-head">
                      <span className="drug-fact-icon tone-green">
                        <HeartPulseIcon size={17} />
                      </span>
                      <h3>الاستخدامات</h3>
                    </div>
                    <div className="drug-prose-body" dir="auto">
                      {usageParas.map((paragraph, index) => (
                        <p key={index}>{paragraph}</p>
                      ))}
                    </div>
                  </article>
                ) : null}
              </div>
            ) : null}

            {!hasInfo ? (
              <div className="drug-empty">
                <span className="drug-empty-icon tone-blue">
                  <InfoIcon size={22} />
                </span>
                <strong>لا توجد تفاصيل إضافية مسجلة</strong>
                <p>
                  هذا الدواء متوفر في الدليل بالاسم والسعر، ولم تُسجل له تفاصيل إضافية بعد.
                </p>
              </div>
            ) : null}

            <AdSlot placement="drugDetailsBottom" />
          </div>
        ) : null}

        {/* ============ Dosage ============ */}
        {active === "dosage" ? (
          <div className="drug-panel drug-dosage-panel">
            <div className="drug-dosage-intro">
              <span className="drug-panel-icon tone-teal">
                <DropletsIcon size={18} />
              </span>
              <div>
                <h2>حاسبة الجرعات</h2>
                <p>
                  احسب الجرعة حسب نوع المريض والوزن والتركيز. النتيجة إرشادية وتُراجع مع الطبيب
                  أو الصيدلي.
                </p>
              </div>
            </div>
            <div className="drug-dosage-calc">
              <DosageCalculator defaultConcentration={concentration} medName={displayName} />
            </div>
            <AdSlot placement="drugDetailsBottom" />
          </div>
        ) : null}

        {/* ============ Similar (same active ingredient, cheapest first) ============ */}
        {active === "similarities" ? (
          <div className="drug-panel drug-sim-panel">
            <header className="drug-panel-head">
              <span className="drug-panel-icon tone-teal">
                <CompareIcon size={18} />
              </span>
              <div>
                <h2>أدوية بنفس المادة الفعالة</h2>
                <p>مرتبة من الأرخص إلى الأعلى حسب السعر في مصر.</p>
              </div>
              {altCount ? (
                <span className="drug-count-pill">{alternativesCountText(altCount)}</span>
              ) : null}
            </header>

            {similarTop.length ? (
              <ol className="drug-sim-list">
                {similarTop.map((alt, index) => {
                  const altName = cleanField(alt.trade_name) || "دواء";
                  const altArabic = cleanField(alt.arabic_name);
                  const altCompany = formatCompany(alt.company);
                  const altForm = getDosageForm(alt);
                  const altPrice = cleanPrice(alt.price);
                  const altOld = altPrice !== null ? validOldPrice(alt.old_price, alt.price) : null;
                  const altDelta = altOld !== null ? priceChange(altPrice, altOld) : null;
                  const saving =
                    priceNum !== null && altPrice !== null && altPrice < priceNum
                      ? priceNum - altPrice
                      : null;
                  return (
                    <Fragment key={alt.id}>
                      <li>
                        <Link
                          href={`/drug/${alt.id}`}
                          className={`drug-sim-row ${index === 0 ? "is-best" : ""}`}
                        >
                          <span className="drug-sim-rank">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className="drug-sim-main">
                            <span className="drug-sim-name-row">
                              <span className="drug-sim-name" dir="auto">
                                {altName}
                              </span>
                              {index === 0 ? (
                                <span className="drug-sim-best">الأرخص</span>
                              ) : null}
                            </span>
                            {altArabic && altArabic !== altName ? (
                              <span className="drug-sim-ar">{altArabic}</span>
                            ) : null}
                            <span className="drug-sim-meta">
                              {altCompany ? (
                                <span>
                                  <BuildingIcon size={12} />
                                  <bdi dir="auto">{altCompany}</bdi>
                                </span>
                              ) : null}
                              {altForm.primary ? (
                                <span>
                                  <PillIcon size={12} />
                                  {altForm.primary}
                                </span>
                              ) : null}
                              {saving !== null ? (
                                <span className="drug-sim-save">
                                  <TrendingDownIcon size={11} />
                                  توفير {formatPrice(saving)} جنيه
                                </span>
                              ) : null}
                            </span>
                          </span>
                          <span className="drug-sim-price-wrap">
                            <span className="drug-sim-price">
                              <bdi dir="ltr">
                                {altPrice !== null ? formatPrice(altPrice) : "—"}
                              </bdi>{" "}
                              <small>جنيه</small>
                            </span>
                            {altOld !== null ? (
                              <span className="drug-sim-old">
                                <bdi dir="ltr">{formatPrice(altOld)}</bdi>
                              </span>
                            ) : null}
                            {altDelta ? (
                              <span className={`drug-sim-trend ${altDelta.direction}`}>
                                {altDelta.direction === "up" ? (
                                  <TrendingUpIcon size={10} />
                                ) : (
                                  <TrendingDownIcon size={10} />
                                )}
                                {altDelta.pct}%
                              </span>
                            ) : null}
                          </span>
                        </Link>
                      </li>
                      {index === 9 && index < similarTop.length - 1 ? (
                        <li className="drug-sim-ad">
                          <AdSlot placement="betweenAlternatives" />
                        </li>
                      ) : null}
                    </Fragment>
                  );
                })}
              </ol>
            ) : (
              <div className="drug-empty">
                <span className="drug-empty-icon tone-teal">
                  <CompareIcon size={22} />
                </span>
                <strong>لا توجد أدوية أخرى مسجلة</strong>
                <p>
                  {activeName ? (
                    <>
                      لم نجد أدوية أخرى مسجلة بنفس المادة الفعالة (<bdi dir="auto">{activeName}</bdi>)
                      حاليًا.
                    </>
                  ) : (
                    "لا توجد مادة فعالة مسجلة لهذا الدواء لمطابقة الأدوية المثيلة."
                  )}
                </p>
              </div>
            )}
            <AdSlot placement="drugDetailsBottom" />
          </div>
        ) : null}

        {/* ============ Alternatives ============ */}
        {active === "alternatives" ? (
          <div className="drug-panel drug-alt-panel">
            <header className="drug-panel-head">
              <span className="drug-panel-icon tone-violet">
                <RepeatIcon size={18} />
              </span>
              <div>
                <h2>بدائل الدواء</h2>
                <p>أدوية أخرى مسجلة بنفس المادة الفعالة. راجع الطبيب أو الصيدلي قبل تغيير الدواء.</p>
              </div>
              {altCount ? (
                <span className="drug-count-pill">{alternativesCountText(altCount)}</span>
              ) : null}
            </header>

            {altCount ? (
              <div className="drug-alt-grid">
                {sortedAlternatives.map((alt) => (
                  <DrugCard key={alt.id} drug={alt} />
                ))}
              </div>
            ) : (
              <div className="drug-empty">
                <span className="drug-empty-icon tone-violet">
                  <RepeatIcon size={22} />
                </span>
                <strong>لا توجد بدائل مسجلة</strong>
                <p>
                  {activeName ? (
                    <>
                      لم نجد بدائل أخرى مسجلة بنفس المادة الفعالة (<bdi dir="auto">{activeName}</bdi>)
                      حاليًا.
                    </>
                  ) : (
                    "لا توجد مادة فعالة مسجلة لهذا الدواء لمطابقة البدائل."
                  )}
                </p>
                {activeName ? (
                  <Link
                    href={`/search?q=${encodeURIComponent(activeName)}`}
                    className="drug-empty-link"
                  >
                    <span>
                      ابحث عن أدوية تحتوي على <bdi dir="auto">{activeName}</bdi>
                    </span>
                    <ChevronLeftIcon size={15} />
                  </Link>
                ) : null}
              </div>
            )}
            <AdSlot placement="drugDetailsBottom" />
          </div>
        ) : null}

        {/* ============ Interactions ============ */}
        {active === "interactions" ? (
          <div className="drug-panel drug-ix-panel">
            <header className="drug-panel-head">
              <span className="drug-panel-icon tone-amber">
                <AlertTriangleIcon size={18} />
              </span>
              <div>
                <h2>التفاعلات الدوائية</h2>
                <p>تفاعلات مسجلة بين المادة الفعالة لهذا الدواء وأدوية أخرى.</p>
              </div>
              {interactions.length ? (
                <span className="drug-count-pill">{interactionCountLabel}</span>
              ) : null}
            </header>

            {interactions.length ? (
              <>
                <div className="drug-ix-summary">
                  {SEVERITY_ORDER.filter((key) => severityCounts[key] > 0).map((key) => (
                    <span key={key} className={`drug-ix-stat sev-${key}`}>
                      <b>{severityCounts[key]}</b> {SEVERITY_STAT_LABEL[key]}
                    </span>
                  ))}
                </div>
                <div className="drug-ix-list">
                  {interactions.map((item) => (
                    <InteractionRow key={item.id} item={item} />
                  ))}
                </div>
              </>
            ) : (
              <div className="drug-empty">
                <span
                  className={`drug-empty-icon tone-${activeName ? "green" : "amber"}`}
                >
                  <ShieldCheckIcon size={22} />
                </span>
                <strong>
                  {activeName ? "لا توجد تفاعلات مسجلة" : "المادة الفعالة غير مسجلة"}
                </strong>
                <p>
                  {activeName ? (
                    <>
                      لم تُسجل تفاعلات دوائية لهذا الدواء بناءً على المادة الفعالة (
                      <bdi dir="auto">{activeName}</bdi>).
                    </>
                  ) : (
                    "لا يمكن فحص التفاعلات الدوائية لهذا الدواء لعدم تسجيل مادته الفعالة."
                  )}
                </p>
              </div>
            )}

            <div className="drug-ix-footer">
              <div className="drug-safety-note">
                <ShieldCheckIcon size={16} />
                <span>
                  قائمة التفاعلات للاسترشاد فقط — قرارات العلاج وتعديل الجرعات مسؤولية الطبيب
                  أو الصيدلي.
                </span>
              </div>
              <Link href="/interactions" className="drug-cta-link">
                <span className="drug-cta-icon tone-amber">
                  <AlertTriangleIcon size={18} />
                </span>
                <span className="drug-cta-copy">
                  <strong>افحص التفاعلات بين أكثر من دواء</strong>
                  <small>أضف أدويتك وشاهد التداخلات المحتملة قبل الاستخدام.</small>
                </span>
                <ChevronLeftIcon size={18} />
              </Link>
            </div>

            <AdSlot placement="drugDetailsBottom" />
          </div>
        ) : null}
      </div>
    </>
  );
}
