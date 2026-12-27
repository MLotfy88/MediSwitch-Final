/* Display helpers for the drug detail page (pure — safe on server and client). */

const PLACEHOLDERS = new Set([
  "",
  "none",
  "null",
  "undefined",
  "n/a",
  "na",
  "-",
  "--",
  "unknown",
  "غير محدد",
  "غير معروف",
]);

/** Clean a catalog text field and turn placeholders like "''" / "None" into "". */
export function cleanField(value) {
  if (value === null || value === undefined) return "";
  let text = String(value).trim();
  if (!text) return "";
  while (
    text.length >= 2 &&
    ((text.startsWith("'") && text.endsWith("'")) ||
      (text.startsWith('"') && text.endsWith('"')))
  ) {
    text = text.slice(1, -1).trim();
  }
  if (!text || PLACEHOLDERS.has(text.toLowerCase())) return "";
  return text;
}

/** Numeric price; 0 / empty / non-numeric values mean "not available". */
export function cleanPrice(value) {
  if (value === null || value === undefined || value === "") return null;
  const raw = String(value).replace(/,/g, "").trim();
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

/** Old price only when it is a real positive number different from the current price. */
export function validOldPrice(oldValue, priceValue) {
  const oldNum = cleanPrice(oldValue);
  if (oldNum === null) return null;
  const priceNum = cleanPrice(priceValue);
  if (priceNum !== null && oldNum === priceNum) return null;
  return oldNum;
}

export function displayNames(drug) {
  const trade = cleanField(drug?.trade_name);
  const arabic = cleanField(drug?.arabic_name);
  const display = arabic || trade || "دواء";
  const showLatin = Boolean(trade && trade !== display);
  return { trade, arabic, display, showLatin };
}

function capitalizeFirst(text) {
  const s = String(text || "");
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function tidyLatin(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

/** "Mup > smithkline beecham" -> "Mup › Smithkline Beecham" */
export function formatCompany(value) {
  const text = cleanField(value);
  if (!text) return "";
  const parts = text
    .split(/\s*(?:>|›|\u2192|->|=>)\s*/)
    .map((part) => tidyLatin(part))
    .filter(Boolean);
  return parts.length ? parts.join(" › ") : tidyLatin(text);
}

/** "Penicillins.penicillin with b-lactamase inhibitor.antibiotic" -> readable parts. */
export function splitCategory(value) {
  const text = cleanField(value);
  if (!text) return [];
  const parts = text
    .split(/\s*(?:\.|>|›|\/|\|)\s*/)
    .map((part) => capitalizeFirst(cleanField(part)))
    .filter(Boolean);
  return parts.length ? parts : [capitalizeFirst(text)];
}

/** "Amoxicillin+clavulanic acid" -> ["Amoxicillin", "Clavulanic acid"] */
export function splitActive(value) {
  const text = cleanField(value);
  if (!text) return [];
  const parts = text
    .split(/\s*\+\s*/)
    .map((part) => capitalizeFirst(cleanField(part)))
    .filter(Boolean);
  return parts.length ? parts : [capitalizeFirst(text)];
}

export function getDosageForm(drug) {
  const ar = cleanField(drug?.dosage_form_ar);
  const en = cleanField(drug?.dosage_form);
  if (ar && en && ar.toLowerCase() !== en.toLowerCase()) {
    return { primary: ar, secondary: en, text: `${ar} (${en})` };
  }
  const primary = ar || en;
  return { primary, secondary: "", text: primary };
}

/** "1" -> "بديل واحد"، "3" -> "3 بدائل"، "12" -> "12 بديلًا" */
export function alternativesCountText(count) {
  const n = Number(count) || 0;
  if (n === 1) return "بديل واحد";
  if (n === 2) return "بديلان";
  if (n >= 3 && n <= 10) return `${n} بدائل`;
  return `${n} بديلًا`;
}

/** Split a description / usage block into readable paragraphs. */
export function splitParagraphs(value) {
  const text = cleanField(value);
  if (!text) return [];
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}
