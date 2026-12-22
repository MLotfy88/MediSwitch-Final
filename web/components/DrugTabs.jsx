"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import DosageCalculator from "./DosageCalculator";
import DrugCard from "./DrugCard";
import AdSlot from "./AdSlot";
import { addToHistory, isFavorite, toggleFavorite } from "../lib/store";
import { formatPrice, formatUpdateDate } from "../lib/format";
import {
  InfoIcon,
  DropletsIcon,
  CompareIcon,
  RepeatIcon,
  AlertTriangleIcon,
  HeartIcon,
  ChevronRightIcon,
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
    <div className="ix-card">
      <div className="ix-top">
        <div className="ix-name">
          {item.ingredient1} <span style={{ color: "var(--muted-foreground)" }}>+</span> {item.ingredient2}
        </div>
        <span className={`badge ${severityBadge(item.severity)}`}>{item.severity || "Unknown"}</span>
      </div>
      {effect ? (
        <div className="ix-body">
          <strong>Effect: </strong>
          {effect}
        </div>
      ) : null}
      {recommendation ? (
        <div className="ix-body">
          <strong>Recommendation: </strong>
          {recommendation}
        </div>
      ) : null}
    </div>
  );
}

export default function DrugTabs({ drug, alternatives = [], interactions = [] }) {
  const tabs = [
    { id: "info", label: "Info", Icon: InfoIcon },
    { id: "dosage", label: "Dosage", Icon: DropletsIcon },
    { id: "similarities", label: "Similar", Icon: CompareIcon },
    { id: "alternatives", label: "Alternatives", Icon: RepeatIcon },
    { id: "interactions", label: "Interactions", Icon: AlertTriangleIcon },
  ];
  const [active, setActive] = useState("info");
  const [fav, setFav] = useState(false);

  useEffect(() => {
    setFav(isFavorite(drug.id));
    addToHistory(drug);
  }, [drug]);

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

  const updated = formatUpdateDate(drug.last_price_update);

  return (
    <>
      <div className="tabs-bar" role="tablist" aria-label="Medicine details">
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={active === id}
            className={`tab-btn ${active === id ? "active" : ""}`}
            onClick={() => setActive(id)}
          >
            <Icon size={14} />
            {label}
            {id === "interactions" && interactions.length ? (
              <span className={`badge ${severityBadge(interactions[0].severity)}`} style={{ padding: "0 6px" }}>
                {interactions.length}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* ============ Info ============ */}
      {active === "info" ? (
        <div className="tab-panel">
          <div className="price-card">
            <div>
              <div className="price-label">Current Price</div>
              <div className="price-big">
                {formatPrice(drug.price)} <span className="egp">EGP</span>
              </div>
            </div>
            {drug.old_price !== null && drug.old_price !== undefined && String(drug.old_price).trim() !== "" ? (
              <div>
                <div className="price-label">Old Price</div>
                <div className="price-old-big">{formatPrice(drug.old_price)} EGP</div>
              </div>
            ) : null}
            {updated ? (
              <div>
                <div className="price-label">Last Update</div>
                <div className="updated">{updated}</div>
              </div>
            ) : null}
            <button
              onClick={onFav}
              className={`fav-btn ${fav ? "on" : ""}`}
              aria-label={fav ? "Remove from favorites" : "Add to favorites"}
              title={fav ? "Remove from favorites" : "Add to favorites"}
            >
              <HeartIcon size={19} filled={fav} />
            </button>
          </div>

          <div className="info-grid">
            {drug.active ? (
              <div className="info-item">
                <div className="label">Active Ingredient</div>
                <div className="value">{drug.active}</div>
              </div>
            ) : null}
            {drug.company ? (
              <div className="info-item">
                <div className="label">Manufacturer</div>
                <div className="value">{drug.company}</div>
              </div>
            ) : null}
            {drug.category ? (
              <div className="info-item">
                <div className="label">Category</div>
                <div className="value">{drug.category}</div>
              </div>
            ) : null}
            {drug.dosage_form ? (
              <div className="info-item">
                <div className="label">Dosage Form</div>
                <div className="value">
                  {drug.dosage_form}
                  {drug.dosage_form_ar ? ` (${drug.dosage_form_ar})` : ""}
                </div>
              </div>
            ) : null}
            {drug.unit ? (
              <div className="info-item">
                <div className="label">Units</div>
                <div className="value">{drug.unit}</div>
              </div>
            ) : null}
            {drug.concentration ? (
              <div className="info-item">
                <div className="label">Concentration</div>
                <div className="value">{drug.concentration}</div>
              </div>
            ) : null}
            {drug.barcode ? (
              <div className="info-item">
                <div className="label">Barcode</div>
                <div className="value" style={{ fontSize: 11.5 }} dir="ltr">
                  {drug.barcode}
                </div>
              </div>
            ) : null}
          </div>

          {drug.usage ? (
            <div className="prose-box">
              <h3>Uses</h3>
              <p>{drug.usage}</p>
            </div>
          ) : null}
          {drug.description ? (
            <div className="prose-box">
              <h3>Description</h3>
              <p>{drug.description}</p>
            </div>
          ) : null}

          <AdSlot placement="drugDetailsBottom" />
        </div>
      ) : null}

      {/* ============ Dosage ============ */}
      {active === "dosage" ? (
        <div className="tab-panel" style={{ padding: 0 }}>
          <div className="calc-wrap" style={{ paddingTop: 15 }}>
            <DosageCalculator
              defaultConcentration={drug.concentration || ""}
              medName={drug.trade_name}
            />
          </div>
          <AdSlot placement="drugDetailsBottom" />
        </div>
      ) : null}

      {/* ============ Similar (cheapest same active ingredient) ============ */}
      {active === "similarities" ? (
        <div className="tab-panel">
          {similarSorted.length ? (
            <>
              <div className="result-meta" style={{ padding: "0 0 10px" }}>
                All medicines with the same active ingredient — sorted from the lowest price.
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Company</th>
                    <th>Price</th>
                  </tr>
                </thead>
                <tbody>
                  {similarSorted.slice(0, 20).map((alt, index) => (
                    <Fragment key={alt.id}>
                      <tr>
                        <td>
                          <Link href={`/drug/${alt.id}`}>{alt.trade_name}</Link>
                          {alt.arabic_name ? (
                            <div className="sub ar" style={{ fontFamily: "Cairo, sans-serif" }}>
                              {alt.arabic_name}
                            </div>
                          ) : null}
                        </td>
                        <td className="sub" style={{ color: "var(--muted-foreground)" }}>
                          {alt.company || "—"}
                        </td>
                        <td className="price-cell">{formatPrice(alt.price)}</td>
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
            <div className="empty-state">No similar medicines recorded for this drug.</div>
          )}
          <AdSlot placement="drugDetailsBottom" />
        </div>
      ) : null}

      {/* ============ Alternatives ============ */}
      {active === "alternatives" ? (
        <div className="tab-panel" style={{ padding: 0 }}>
          <div className="result-meta" style={{ padding: "15px 16px 10px" }}>
            {alternatives.length
              ? `${alternatives.length} alternative${alternatives.length === 1 ? "" : "s"} with the same active ingredient.`
              : ""}
          </div>
          {alternatives.length ? (
            <div className="cards-col">
              {alternatives.map((alt) => (
                <DrugCard key={alt.id} drug={alt} />
              ))}
            </div>
          ) : (
            <div className="empty-state">No alternatives recorded for this drug.</div>
          )}
          <AdSlot placement="drugDetailsBottom" />
        </div>
      ) : null}

      {/* ============ Interactions ============ */}
      {active === "interactions" ? (
        <div className="tab-panel">
          {interactions.length ? (
            <>
              <div className="result-meta" style={{ padding: "0 0 10px" }}>
                Recorded interactions for {drug.active || drug.trade_name} with other medicines:
              </div>
              {interactions.map((item) => (
                <InteractionRow key={item.id} item={item} />
              ))}
            </>
          ) : (
            <div className="empty-state">
              {drug.active
                ? "No recorded interactions for this medicine's active ingredient."
                : "No active ingredient recorded for this medicine to check interactions."}
            </div>
          )}
          <div className="disclaimer inline">
            Interaction lists are for reference only — treatment decisions belong to your doctor.
          </div>
          <Link
            href="/interactions"
            className="ix-card pair"
            style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}
          >
            <span className="warn-tile">
              <AlertTriangleIcon size={14} />
            </span>
            <span style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>
              Check interactions between multiple medicines
            </span>
            <ChevronRightIcon size={17} />
          </Link>
          <AdSlot placement="drugDetailsBottom" />
        </div>
      ) : null}
    </>
  );
}
