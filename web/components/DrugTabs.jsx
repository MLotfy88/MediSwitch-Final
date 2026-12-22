"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import DosageCalculator from "./DosageCalculator";
import AdSlot from "./AdSlot";
import { addToHistory, isFavorite, toggleFavorite } from "../lib/store";
import { formatPrice } from "../lib/site";
import {
  InfoIcon,
  DropletsIcon,
  CompareIcon,
  RepeatIcon,
  AlertTriangleIcon,
  HeartIcon,
} from "./Icons";

function severityBadge(severity) {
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
async function decompressBlob(blob) {
  try {
    const bytes = Uint8Array.from(JSON.parse(blob));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
    const text = await new Response(stream).text();
    return text;
  } catch {
    return "";
  }
}

function InteractionRow({ item }) {
  const [effect, setEffect] = useState("");
  const [recommendation, setRecommendation] = useState("");

  useEffect(() => {
    let alive = true;
    if (item.effect_blob) {
      decompressBlob(item.effect_blob).then((t) => alive && setEffect(t));
    } else if (item.arabic_effect && item.arabic_effect !== "None") {
      setEffect(item.arabic_effect);
    }
    if (item.recommendation_blob) {
      decompressBlob(item.recommendation_blob).then((t) => alive && setRecommendation(t));
    } else if (item.arabic_recommendation && item.arabic_recommendation !== "None") {
      setRecommendation(item.arabic_recommendation);
    }
    return () => {
      alive = false;
    };
  }, [item]);

  return (
    <div className="drug-card" style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
        <div className="name" style={{ fontSize: 13.5 }}>
          {item.ingredient1} <span style={{ color: "var(--muted-foreground)" }}>+</span> {item.ingredient2}
        </div>
        <span className={`badge ${severityBadge(item.severity)}`}>{item.severity || "غير محدد"}</span>
      </div>
      {effect ? (
        <div style={{ fontSize: 13, marginTop: 6 }}>
          <strong>التأثير: </strong>
          <span style={{ color: "var(--muted-foreground)" }}>{effect}</span>
        </div>
      ) : null}
      {recommendation ? (
        <div style={{ fontSize: 13, marginTop: 4 }}>
          <strong>التوصية: </strong>
          <span style={{ color: "var(--muted-foreground)" }}>{recommendation}</span>
        </div>
      ) : null}
    </div>
  );
}

export default function DrugTabs({ drug, alternatives = [], interactions = [] }) {
  const tabs = [
    { id: "info", label: "معلومات", Icon: InfoIcon },
    { id: "dosage", label: "جرعات", Icon: DropletsIcon },
    { id: "similarities", label: "المثائل", Icon: CompareIcon },
    { id: "alternatives", label: "البدائل", Icon: RepeatIcon },
    { id: "interactions", label: "التفاعلات", Icon: AlertTriangleIcon },
  ];
  const [active, setActive] = useState("info");
  const [fav, setFav] = useState(false);

  useEffect(() => {
    setFav(isFavorite(drug.id));
    addToHistory(drug);
  }, [drug.id]);

  const similarSorted = useMemo(
    () =>
      [...alternatives].sort(
        (a, b) => (parseFloat(a.price) || 1e9) - (parseFloat(b.price) || 1e9),
      ),
    [alternatives],
  );

  function onFav() {
    setFav(toggleFavorite(drug));
  }

  return (
    <>
      {/* Tabs bar — same order as the app: معلومات، جرعات، المثائل، البدائل، التفاعلات */}
      <div className="tabs-bar">
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`tab-btn ${active === id ? "active" : ""}`}
            onClick={() => setActive(id)}
          >
            <Icon size={15} />
            {label}
            {id === "interactions" && interactions.length ? (
              <span className={`badge ${severityBadge(interactions[0].severity)}`} style={{ padding: "0 6px" }}>
                {interactions.length}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* ============ معلومات ============ */}
      {active === "info" ? (
        <div className="tab-panel">
          <div className="price-card">
            <div>
              <div className="price-label">السعر الحالي</div>
              <div className="price-big">
                {formatPrice(drug.price)} <span className="egp">ج.م</span>
              </div>
            </div>
            {drug.old_price && Number(drug.old_price) > 0 ? (
              <div>
                <div className="price-label">السعر القديم</div>
                <div className="price-old" style={{ fontSize: 18 }}>
                  {formatPrice(drug.old_price)} ج.م
                </div>
              </div>
            ) : null}
            {drug.last_price_update ? (
              <div>
                <div className="price-label">آخر تحديث</div>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{drug.last_price_update}</div>
              </div>
            ) : null}
            <button
              onClick={onFav}
              className="icon-btn"
              style={{
                marginLeft: "auto",
                background: fav ? "var(--danger-soft)" : "var(--muted)",
                color: fav ? "var(--danger)" : "var(--muted-foreground)",
                borderRadius: 12,
              }}
              aria-label="إضافة للمفضلة"
            >
              <HeartIcon size={20} filled={fav} />
            </button>
          </div>

          <div className="info-grid">
            {drug.active ? (
              <div className="info-item">
                <div className="label">المادة الفعالة</div>
                <div className="value">{drug.active}</div>
              </div>
            ) : null}
            {drug.company ? (
              <div className="info-item">
                <div className="label">الشركة المنتجة</div>
                <div className="value">{drug.company}</div>
              </div>
            ) : null}
            {drug.category ? (
              <div className="info-item">
                <div className="label">التصنيف</div>
                <div className="value">{drug.category}</div>
              </div>
            ) : null}
            {drug.dosage_form ? (
              <div className="info-item">
                <div className="label">الشكل الدوائي</div>
                <div className="value">
                  {drug.dosage_form}
                  {drug.dosage_form_ar ? ` (${drug.dosage_form_ar})` : ""}
                </div>
              </div>
            ) : null}
            {drug.unit ? (
              <div className="info-item">
                <div className="label">عدد الوحدات</div>
                <div className="value">{drug.unit}</div>
              </div>
            ) : null}
            {drug.concentration ? (
              <div className="info-item">
                <div className="label">التركيز</div>
                <div className="value">{drug.concentration}</div>
              </div>
            ) : null}
            {drug.barcode ? (
              <div className="info-item">
                <div className="label">الباركود</div>
                <div className="value" style={{ fontSize: 12 }} dir="ltr">
                  {drug.barcode}
                </div>
              </div>
            ) : null}
          </div>

          {drug.usage ? (
            <div className="prose-box">
              <h3>استخدامات الدواء</h3>
              <p>{drug.usage}</p>
            </div>
          ) : null}
          {drug.description ? (
            <div className="prose-box">
              <h3>نبذة</h3>
              <p>{drug.description}</p>
            </div>
          ) : null}

          <AdSlot placement="drugDetailsBottom" />
        </div>
      ) : null}

      {/* ============ جرعات ============ */}
      {active === "dosage" ? (
        <div className="tab-panel">
          <DosageCalculator
            defaultConcentration={drug.concentration || ""}
            medName={drug.trade_name}
          />
          <AdSlot placement="drugDetailsBottom" />
        </div>
      ) : null}

      {/* ============ المثائل (أرخص نسخة لنفس المادة الفعالة) ============ */}
      {active === "similarities" ? (
        <div className="tab-panel">
          {similarSorted.length ? (
            <>
              <div style={{ fontSize: 12.5, color: "var(--muted-foreground)", marginBottom: 10 }}>
                كل الأدوية التي تحمل نفس المادة الفعالة — مرتبة من الأرخص.
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>الدواء</th>
                    <th>الشركة</th>
                    <th>السعر</th>
                  </tr>
                </thead>
                <tbody>
                  {similarSorted.slice(0, 20).map((alt, index) => (
                    <Fragment key={alt.id}>
                      <tr>
                        <td>
                          <Link href={`/drug/${alt.id}`}>{alt.trade_name}</Link>
                          <div style={{ fontSize: 11.5, color: "var(--muted-foreground)" }}>
                            {alt.arabic_name}
                          </div>
                        </td>
                        <td style={{ fontSize: 12 }}>{alt.company || "—"}</td>
                        <td style={{ fontWeight: 700, color: "var(--success)" }}>
                          {formatPrice(alt.price)}
                        </td>
                      </tr>
                      {index === 9 ? (
                        <tr>
                          <td colSpan={3} style={{ padding: 0, borderBottom: "none" }}>
                            <AdSlot placement="betweenAlternatives" />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <div className="empty-state">لا توجد مثائل مسجلة لهذا الدواء.</div>
          )}
        </div>
      ) : null}

      {/* ============ البدائل ============ */}
      {active === "alternatives" ? (
        <div className="tab-panel">
          {alternatives.length ? (
            <>
              <div style={{ fontSize: 12.5, color: "var(--muted-foreground)", marginBottom: 10 }}>
                {alternatives.length} بديل بنفس المادة الفعالة.
              </div>
              <div className="cards-col">
                {alternatives.map((alt) => (
                  <Link key={alt.id} href={`/drug/${alt.id}`} className="drug-card">
                    <div className="name">{alt.trade_name}</div>
                    <div className="ar-name">{alt.arabic_name}</div>
                    <div className="price-row">
                      <span className="price-now">
                        {formatPrice(alt.price)} <span className="egp">ج.م</span>
                      </span>
                      {alt.old_price && Number(alt.old_price) > 0 ? (
                        <span className="price-old">{formatPrice(alt.old_price)}</span>
                      ) : null}
                    </div>
                  </Link>
                ))}
              </div>
            </>
          ) : (
            <div className="empty-state">لا توجد بدائل مسجلة لهذا الدواء.</div>
          )}
          <AdSlot placement="drugDetailsBottom" />
        </div>
      ) : null}

      {/* ============ التفاعلات ============ */}
      {active === "interactions" ? (
        <div className="tab-panel">
          {interactions.length ? (
            <>
              <div style={{ fontSize: 12.5, color: "var(--muted-foreground)", marginBottom: 10 }}>
                تفاعلات مادة {drug.active || drug.trade_name} مع أدوية أخرى:
              </div>
              {interactions.map((item) => (
                <InteractionRow key={item.id} item={item} />
              ))}
            </>
          ) : (
            <div className="empty-state">
              {drug.active
                ? "لا توجد تفاعلات مسجلة لمادة هذا الدواء."
                : "لا توجد مادة فعالة مسجلة لهذا الدواء لفحص التفاعلات."}
            </div>
          )}
          <div className="disclaimer" style={{ margin: "10px 0" }}>
            ⚠️ قائمة التفاعلات مرجعية — القرار العلاجي للطبيب وحده.
          </div>
          <Link href="/interactions" className="drug-card" style={{ display: "block" }}>
            <div className="name">⚠️ فاحص التفاعلات بين عدة أدوية ←</div>
          </Link>
          <AdSlot placement="drugDetailsBottom" />
        </div>
      ) : null}
    </>
  );
}
