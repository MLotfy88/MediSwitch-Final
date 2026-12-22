/* Deterministic formatting helpers shared by server (edge) and client components. */

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function formatPrice(value) {
  if (value === null || value === undefined || value === "") return "—";
  const raw = String(value).replace(/,/g, "").trim();
  const num = Number(raw);
  if (!Number.isFinite(num)) return String(value);
  const rounded = Math.round(num * 100) / 100;
  const [intPart, decPart] = rounded.toFixed(2).split(".");
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const dec = decPart.replace(/0+$/, "");
  return dec ? `${withCommas}.${dec}` : withCommas;
}

export function formatCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatEGP(value) {
  const price = formatPrice(value);
  return price === "—" ? price : `${price} EGP`;
}

/** "2026-12-20" or "20/12/2026" -> "20/12/2026" (the app card date format). */
export function formatUpdateDate(value) {
  if (!value) return "";
  const s = String(value).trim();
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (m) return `${pad2(m[3])}/${pad2(m[2])}/${m[1]}`;
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(s);
  if (m) return `${pad2(m[1])}/${pad2(m[2])}/${m[3]}`;
  return s.slice(0, 10);
}

/** ISO timestamp / date -> "Dec 22, 2026" (deterministic, UTC). */
export function formatShortDate(value) {
  if (!value) return "";
  const s = String(value).trim();
  let y, mo, d;
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (m) {
    y = Number(m[1]);
    mo = Number(m[2]);
    d = Number(m[3]);
  } else {
    const dt = new Date(s);
    if (Number.isNaN(dt.getTime())) return "";
    y = dt.getUTCFullYear();
    mo = dt.getUTCMonth() + 1;
    d = dt.getUTCDate();
  }
  if (!y || !mo || !d || mo < 1 || mo > 12) return "";
  return `${MONTHS[mo - 1]} ${d}, ${y}`;
}

export function priceChange(price, oldPrice) {
  const p = Number(String(price ?? "").replace(/,/g, ""));
  const o = Number(String(oldPrice ?? "").replace(/,/g, ""));
  if (!Number.isFinite(p) || !Number.isFinite(o) || o <= 0 || p === o) return null;
  const pct = Math.round(((p - o) / o) * 100);
  if (pct === 0) return null;
  return { pct: Math.abs(pct), direction: pct > 0 ? "up" : "down" };
}

export function hasOldPrice(value) {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

export function isTruthyFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    return v === "1" || v === "true" || v === "yes";
  }
  return false;
}
