import Link from "next/link";
import {
  formatPrice,
  formatUpdateDate,
  priceChange,
  hasOldPrice,
  isTruthyFlag,
} from "../lib/format";
import { PillIcon, FlaskIcon, AlertTriangleIcon, TrendingUpIcon, TrendingDownIcon } from "./Icons";

/**
 * Web port of the Flutter app's ModernDrugCard (the exact card used on Home).
 */
export default function DrugCard({ drug }) {
  if (!drug) return null;
  const form = drug.dosage_form || drug.dosage_form_ar || "";
  const active = drug.active || "";
  const hasWarning =
    isTruthyFlag(drug.has_drug_interaction) ||
    isTruthyFlag(drug.has_food_interaction) ||
    isTruthyFlag(drug.has_disease_interaction);
  const oldPriceShown = hasOldPrice(drug.old_price);
  const delta = priceChange(drug.price, drug.old_price);
  const date = formatUpdateDate(drug.last_price_update);
  const arabic = drug.arabic_name && drug.arabic_name.trim() !== drug.trade_name?.trim()
    ? drug.arabic_name
    : "";

  return (
    <Link href={`/drug/${drug.id}`} className="drug-card-modern">
      <div className="title">{drug.trade_name}</div>
      {arabic ? <div className="ar-name">{arabic}</div> : null}

      {form || active || hasWarning ? (
        <div className="meta-row">
          {form ? (
            <span className="form-chip">
              <PillIcon size={12} />
              {form}
            </span>
          ) : null}
          {active ? (
            <span className="active-line">
              <FlaskIcon size={13} />
              <span>{active}</span>
            </span>
          ) : null}
          {hasWarning ? (
            <span className="warn-tile" title="Known interactions">
              <AlertTriangleIcon size={13} />
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="divider" />

      <div className="price-line">
        <span className="price">{formatPrice(drug.price)} EGP</span>
        {oldPriceShown ? <span className="old">{formatPrice(drug.old_price)}</span> : null}
        {delta ? (
          <span className={`delta ${delta.direction === "down" ? "down" : ""}`}>
            {delta.direction === "up" ? <TrendingUpIcon size={11} /> : <TrendingDownIcon size={11} />}
            {delta.pct}%
          </span>
        ) : null}
        {date ? <span className="date">{date}</span> : null}
      </div>
    </Link>
  );
}
