export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "https://mediswitch-api.m-m-lotfy-88.workers.dev";
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://mediswitch-web.pages.dev";
export const SITE_NAME = "MediSwitch - ميدي سويتش";

export async function api(path, revalidate = 3600) {
  const res = await fetch(`${API_BASE}${path}`, {
    next: { revalidate },
    headers: { Accept: "application/json" },
  });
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
