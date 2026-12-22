"use client";

/* Client-side stores for the app-parity tabs (History / Favorites). */

const FAV_KEY = "mediswitch_favorites";
const HIST_KEY = "mediswitch_history";

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}

function write(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(0, 100)));
  } catch {}
}

function snapshot(drug) {
  return {
    id: drug.id,
    trade_name: drug.trade_name,
    arabic_name: drug.arabic_name || "",
    active: drug.active || "",
    price: drug.price,
    old_price: drug.old_price,
    dosage_form: drug.dosage_form || "",
    dosage_form_ar: drug.dosage_form_ar || "",
    last_price_update: drug.last_price_update || "",
    has_drug_interaction: drug.has_drug_interaction || 0,
    has_food_interaction: drug.has_food_interaction || 0,
    has_disease_interaction: drug.has_disease_interaction || 0,
    company: drug.company || "",
  };
}

export function getFavorites() {
  if (typeof window === "undefined") return [];
  return read(FAV_KEY);
}

export function isFavorite(id) {
  return getFavorites().some((d) => String(d.id) === String(id));
}

export function toggleFavorite(drug) {
  const list = getFavorites();
  const exists = list.some((d) => String(d.id) === String(drug.id));
  const next = exists
    ? list.filter((d) => String(d.id) !== String(drug.id))
    : [snapshot(drug), ...list];
  write(FAV_KEY, next);
  return !exists;
}

export function getHistory() {
  if (typeof window === "undefined") return [];
  return read(HIST_KEY);
}

export function addToHistory(drug) {
  const list = getHistory().filter((d) => String(d.id) !== String(drug.id));
  write(HIST_KEY, [{ ...snapshot(drug), at: Date.now() }, ...list]);
}

export function clearHistory() {
  try {
    localStorage.removeItem(HIST_KEY);
  } catch {}
}
