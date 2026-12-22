export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "https://mediswitch-api.m-m-lotfy-88.workers.dev";
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://mediswitch-web.pages.dev";
export const SITE_NAME = "MediSwitch - ميدي سويتش";

/**
 * Fetch from the worker API. Returns parsed `data` or null on 404.
 * No `next.revalidate` option: plain fetch (the API already sends
 * Cache-Control headers, and edge fetch options have been flaky).
 */
export async function api(path) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  const payload = await res.json();
  return payload.data;
}

export function formatPrice(value) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(String(value).replace(/,/g, ""));
  if (Number.isNaN(num)) return String(value);
  return num.toLocaleString("ar-EG", { maximumFractionDigits: 2 });
}
