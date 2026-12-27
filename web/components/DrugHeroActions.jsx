"use client";

import { useEffect, useRef, useState } from "react";
import { isFavorite, toggleFavorite } from "../lib/store";
import { cleanField } from "../lib/drugDisplay";
import { HeartIcon, ShareIcon, CheckIcon } from "./Icons";

/** Favorite + share actions shown in the drug hero header. */
export default function DrugHeroActions({ drug }) {
  const [fav, setFav] = useState(false);
  const [toast, setToast] = useState("");
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  const copyTimer = useRef(null);

  useEffect(() => {
    setFav(isFavorite(drug.id));
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, [drug.id]);

  function flash(message) {
    setToast(message);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 2200);
  }

  function flashCopied(message) {
    setCopied(true);
    flash(message);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 2200);
  }

  function onFav() {
    const next = toggleFavorite(drug);
    setFav(next);
    flash(next ? "تمت الإضافة إلى المفضلة" : "تمت الإزالة من المفضلة");
  }

  async function onShare() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const name = cleanField(drug.arabic_name) || cleanField(drug.trade_name) || "MediSwitch";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: `${name} — MediSwitch`, text: name, url });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        flashCopied("تم نسخ رابط الدواء");
        return;
      }
    } catch (e) {
      // User cancelled the share sheet or the clipboard is blocked — stay quiet.
      if (e && e.name === "AbortError") return;
    }
    flash("انسخ الرابط من شريط المتصفح");
  }

  return (
    <div className="drug-hero-actions-group">
      <button
        type="button"
        className={`drug-icon-btn drug-fav-btn ${fav ? "on" : ""}`}
        onClick={onFav}
        aria-pressed={fav}
        aria-label={fav ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}
        title={fav ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}
      >
        <HeartIcon size={19} filled={fav} />
      </button>
      <button
        type="button"
        className="drug-icon-btn"
        onClick={onShare}
        aria-label="مشاركة الدواء"
        title="مشاركة الدواء"
      >
        {copied ? <CheckIcon size={18} /> : <ShareIcon size={18} />}
      </button>
      <span className={`drug-action-toast ${toast ? "show" : ""}`} role="status" aria-live="polite">
        {toast}
      </span>
    </div>
  );
}
