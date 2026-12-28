/**
 * Shared helpers for the crawlable /drugs A-Z directory.
 *
 * Keep DIRECTORY_PAGE_SIZE and DIRECTORY_LETTER_KEYS in sync with:
 *   - cloudflare-worker/src/worker.js (directory endpoint + pagination)
 *   - scripts/generate_web_sitemap.py (sitemap page math)
 *   - scripts/dwaprices_web_cache.py (letter counts in web_cache)
 */
export const DIRECTORY_PAGE_SIZE = 48;

export const DIRECTORY_LETTER_KEYS = [
  "0-9",
  ..."abcdefghijklmnopqrstuvwxyz".split(""),
  "other",
];

export function isDirectoryLetter(value) {
  return DIRECTORY_LETTER_KEYS.includes(String(value || ""));
}

export function directoryLetterLabel(key) {
  const value = String(key || "");
  if (value === "0-9") return "0-9";
  if (value === "other") return "أخرى";
  return value.toUpperCase();
}

export function directoryLetterHeading(key) {
  const value = String(key || "");
  if (value === "0-9") return "أدوية تبدأ برقم";
  if (value === "other") return "أدوية بأسماء عربية أو أخرى";
  return `أدوية تبدأ بحرف ${value.toUpperCase()}`;
}

export function directoryHref(letter = "", page = 1) {
  if (!letter) return "/drugs";
  const base = `/drugs/${letter}`;
  return page > 1 ? `${base}/${page}` : base;
}

/** Parse the optional catch-all segments of /drugs/[[...slug]]. */
export function parseDirectorySlug(slug) {
  const parts = Array.isArray(slug) ? slug : slug ? [slug] : [];
  if (parts.length === 0) return { letter: "", page: 1 };
  if (parts.length > 2) return null;
  const letter = String(parts[0] || "").toLowerCase();
  if (!isDirectoryLetter(letter)) return null;
  if (parts.length === 1) return { letter, page: 1 };
  const rawPage = String(parts[1] || "");
  if (!/^[1-9]\d{0,3}$/.test(rawPage)) return null;
  return { letter, page: Number(rawPage) };
}
