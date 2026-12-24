const AR_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

/** Format an ISO timestamp as an Arabic date without relying on ICU locale data. */
export function formatArticleDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso || "").slice(0, 10);
  return `${date.getUTCDate()} ${AR_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** Rough Arabic reading time in minutes (~180 words/minute). */
export function readingMinutes(text) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}
