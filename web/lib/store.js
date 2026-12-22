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
    : [{ id: drug.id, trade_name: drug.trade_name, arabic_name: drug.arabic_name, price: drug.price }, ...list];
  write(FAV_KEY, next);
  return !exists;
}

export function getHistory() {
  if (typeof window === "undefined") return [];
  return read(HIST_KEY);
}

export function addToHistory(drug) {
  const list = getHistory().filter((d) => String(d.id) !== String(drug.id));
  write(HIST_KEY, [
    { id: drug.id, trade_name: drug.trade_name, arabic_name: drug.arabic_name, price: drug.price, at: Date.now() },
    ...list,
  ]);
}

export function clearHistory() {
  try {
    localStorage.removeItem(HIST_KEY);
  } catch {}
}
