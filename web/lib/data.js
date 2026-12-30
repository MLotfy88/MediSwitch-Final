import { getRequestContext } from "@cloudflare/next-on-pages";
import { api } from "./site";
import { DIRECTORY_PAGE_SIZE } from "./directory";
import fallback from "../data/fallback.json";

/**
 * Static-first data layer for the public SEO pages.
 *
 * Root cause this fixes: every cold SSR render used to call the worker API,
 * whose D1 queries scan thousands of rows (directory COUNT+LIST, drug details
 * + alternatives, home stats). Crawler bursts multiplied those scans until D1's
 * free daily quota (5M rows read) was exhausted, turning uncached pages 5xx.
 *
 * scripts/build_web_static_data.py snapshots the same meds.csv the daily sync
 * pushes into D1 into `web/public/data/**`; here we read those files through
 * the Pages ASSETS binding — zero D1 reads and zero worker subrequests — and
 * only fall back to the live API when a snapshot is missing (e.g. a drug that
 * exists in D1 but not yet in meds.csv).
 */

const ASSETS_ORIGIN = "https://assets.mediswitch.internal";

// Build-time prerendering runs the real Next.js server locally without the
// Cloudflare Pages ASSETS binding. In that one context the workflow sets
// PRERENDER_PUBLIC_ORIGIN to a tiny local server that serves web/public, so
// generateMetadata + pages read the same static snapshots with zero worker
// API/D1 calls. Runtime (Cloudflare) never sets this variable.
const PRERENDER_PUBLIC_ORIGIN =
  typeof process !== "undefined" && process.env
    ? process.env["PRERENDER_PUBLIC_ORIGIN"] || ""
    : "";

// Parsed-shard caches (per isolate). Bucket files are ~0.5-0.8 MB, so keep the
// bucket cache small to stay well inside the 128 MB isolate memory limit.
const smallCache = new Map();
const bucketCache = new Map();
const SMALL_CACHE_MAX = 40;
const BUCKET_CACHE_MAX = 8;

async function readAssetJson(path) {
  try {
    const context = getRequestContext();
    const assets = context?.env?.ASSETS;
    if (assets && typeof assets.fetch === "function") {
      const res = await assets.fetch(new Request(`${ASSETS_ORIGIN}${path}`));
      if (!res || !res.ok) return null;
      return await res.json();
    }
  } catch {}

  if (PRERENDER_PUBLIC_ORIGIN) {
    try {
      const res = await fetch(`${PRERENDER_PUBLIC_ORIGIN}${path}`, {
        headers: { Accept: "application/json" },
        // Never let Next's build-time fetch cache satisfy these reads: each
        // prerender server must hit the local snapshot server (and the
        // startup proof checks that it does).
        cache: "no-store",
      });
      if (res && res.ok) return await res.json();
    } catch {}
  }
  return null;
}

async function readSmallJson(path) {
  if (smallCache.has(path)) return smallCache.get(path);
  const data = await readAssetJson(path);
  if (data) {
    if (smallCache.size >= SMALL_CACHE_MAX) {
      smallCache.delete(smallCache.keys().next().value);
    }
    smallCache.set(path, data);
  }
  return data;
}

async function readBucket(bucket) {
  const path = `/data/drugs/${bucket}.json`;
  if (bucketCache.has(path)) return bucketCache.get(path);
  const data = await readAssetJson(path);
  if (data) {
    if (bucketCache.size >= BUCKET_CACHE_MAX) {
      bucketCache.delete(bucketCache.keys().next().value);
    }
    bucketCache.set(path, data);
  }
  return data;
}

async function safe(path) {
  try {
    const data = await api(path);
    return data ?? null;
  } catch {
    return null;
  }
}

function bucketOf(id) {
  return Math.floor(Number(id) / 1000);
}

/**
 * Home page data. Stats/recent/popular/categories all come from the bundled
 * static snapshot (one tiny ASSETS read, zero D1/worker subrequests). The
 * specialty categories are precomputed at build time by
 * scripts/build_web_categories.mjs using the worker's category mapper, so the
 * home page keeps working while D1 is over quota or the worker is unavailable;
 * the bundled fallback covers a missing snapshot/categories field.
 */
export async function getHomeData() {
  const snapshot = await readSmallJson("/data/home.json");

  if (snapshot && typeof snapshot === "object") {
    return {
      todayUpdates: Number(snapshot.today_updates) || 0,
      totalDrugs: Number(snapshot.total_drugs) || 0,
      recent: Array.isArray(snapshot.recent) && snapshot.recent.length ? snapshot.recent : fallback.recent || [],
      popular: Array.isArray(snapshot.popular) ? snapshot.popular : [],
      categories:
        Array.isArray(snapshot.categories) && snapshot.categories.length
          ? snapshot.categories
          : fallback.categories || [],
      highRisk:
        Array.isArray(snapshot.high_risk) && snapshot.high_risk.length
          ? snapshot.high_risk
          : fallback.high_risk || [],
      food:
        Array.isArray(snapshot.food_interactions) && snapshot.food_interactions.length
          ? snapshot.food_interactions
          : fallback.food_interactions || [],
      lastUpdate: snapshot.generated_at || fallback.generated_at,
    };
  }

  // No snapshot (script skipped / older deploy): previous API-first behavior.
  const [home, popular] = await Promise.all([
    safe("/api/web/home"),
    safe("/api/web/popular?limit=12"),
  ]);
  const popularDrugs = Array.isArray(popular) ? popular : [];

  if (home && typeof home === "object") {
    return {
      todayUpdates:
        Number.isFinite(Number(home.today_updates))
          ? Number(home.today_updates)
          : fallback.today_updates || 0,
      totalDrugs:
        Number.isFinite(Number(home.total_drugs))
          ? Number(home.total_drugs)
          : fallback.total_drugs || 0,
      recent: Array.isArray(home.recent) && home.recent.length ? home.recent : fallback.recent || [],
      popular: popularDrugs,
      categories:
        Array.isArray(home.categories) && home.categories.length
          ? home.categories
          : fallback.categories || [],
      highRisk:
        Array.isArray(home.high_risk) && home.high_risk.length
          ? home.high_risk
          : fallback.high_risk || [],
      food:
        Array.isArray(home.food_interactions) && home.food_interactions.length
          ? home.food_interactions
          : fallback.food_interactions || [],
      lastUpdate: home.last_update || fallback.generated_at,
    };
  }

  return {
    todayUpdates: fallback.today_updates || 0,
    totalDrugs: fallback.total_drugs || 0,
    recent: fallback.recent || [],
    popular: popularDrugs,
    categories: fallback.categories || [],
    highRisk: fallback.high_risk || [],
    food: fallback.food_interactions || [],
    lastUpdate: fallback.generated_at,
  };
}

/**
 * /drugs letter index (counts only). Same payload shape as
 * GET /api/web/directory without a letter.
 */
export async function getDirectoryIndex() {
  const snapshot = await readSmallJson("/data/dir/index.json");
  if (snapshot && Array.isArray(snapshot.letters)) return snapshot;
  return api("/api/web/directory");
}

/**
 * One directory page of 48 cards. Same payload shape as
 * GET /api/web/directory?letter=X&page=N&limit=48.
 */
export async function getDirectoryPage(letter, page) {
  const safeLetter = encodeURIComponent(String(letter || "").toLowerCase());
  const snapshot = await readSmallJson(`/data/dir/${safeLetter}/${page}.json`);
  if (snapshot && Array.isArray(snapshot.drugs)) return snapshot;
  return api(
    `/api/web/directory?letter=${encodeURIComponent(letter)}&page=${page}&limit=${DIRECTORY_PAGE_SIZE}`,
  );
}

/**
 * Drug detail payload ({ drug, alternatives }) matching
 * GET /api/web/drug/:id. IDs missing from the snapshot (D1-only rows that have
 * not been synced into meds.csv yet) defer to the live API, so a genuine 404
 * still returns null and a D1 failure still throws (the edge wrapper then
 * serves the last good render).
 */
export async function getDrug(id) {
  const key = String(id ?? "").trim();
  if (!/^\d+$/.test(key)) return api(`/api/web/drug/${key}`);

  const bucket = await readBucket(bucketOf(key));
  const entry = bucket && bucket.drugs ? bucket.drugs[key] : null;
  if (!entry) return api(`/api/web/drug/${key}`);

  // Alternatives are stored as ids (same active ingredient, top visits first).
  // Resolve them through the buckets, preserving the stored order; a bucket
  // that fails to load just yields fewer alternatives instead of failing the
  // whole page.
  const altIds = (Array.isArray(entry.alt) ? entry.alt : [])
    .map((raw) => String(raw))
    .filter((altId) => /^\d+$/.test(altId) && altId !== key)
    .slice(0, 12);
  const alternatives = new Array(altIds.length).fill(null);
  const byBucket = new Map();
  altIds.forEach((altId, index) => {
    const bucketIndex = bucketOf(altId);
    if (!byBucket.has(bucketIndex)) byBucket.set(bucketIndex, []);
    byBucket.get(bucketIndex).push({ altId, index });
  });
  for (const [bucketIndex, items] of byBucket) {
    const source = bucketIndex === bucketOf(key) ? bucket : await readBucket(bucketIndex);
    if (!source || !source.drugs) continue;
    for (const { altId, index } of items) {
      const card = source.drugs[altId];
      if (card) alternatives[index] = card;
    }
  }

  return { drug: entry, alternatives: alternatives.filter(Boolean) };
}

export function fallbackCategories() {
  return fallback.categories || [];
}

const CONTENT_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Blog listing. Same payload shape as GET /api/web/blog?page=N&category=C&q=Q.
 * The committed snapshot (web/public/content/blog/articles.json) holds every
 * article's list fields in the worker's order, so pagination/category/search
 * filters run on the snapshot with zero D1 reads. Search covers title,
 * excerpt and category (the API also scans full text; rarely used in the UI).
 */
export async function getBlogList({ page, category, q, limit }) {
  const snapshot = await readSmallJson("/content/blog/articles.json");
  if (snapshot && Array.isArray(snapshot.articles)) {
    let rows = snapshot.articles;
    if (category) rows = rows.filter((a) => a.category === category);
    if (q) {
      const needle = String(q).toLowerCase();
      rows = rows.filter(
        (a) =>
          String(a.title || "").toLowerCase().includes(needle) ||
          String(a.excerpt || "").toLowerCase().includes(needle) ||
          String(a.category || "").toLowerCase().includes(needle),
      );
    }
    const total = rows.length;
    const start = (page - 1) * limit;
    const slice = rows.slice(start, start + limit);
    return {
      articles: slice,
      total,
      page,
      limit,
      has_more: start + limit < total,
      categories: Array.isArray(snapshot.categories) ? snapshot.categories : [],
    };
  }
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (category) query.set("category", category);
  query.set("page", String(page));
  query.set("limit", String(limit));
  return api(`/api/web/blog?${query.toString()}`);
}

/** Blog article payload ({ article, related }) as GET /api/web/blog/:slug. */
export async function getBlogArticle(slug) {
  const key = String(slug ?? "");
  if (!CONTENT_SLUG_RE.test(key)) return api(`/api/web/blog/${encodeURIComponent(key)}`);
  const snapshot = await readSmallJson(`/content/blog/${key}.json`);
  if (snapshot && snapshot.article) return snapshot;
  return api(`/api/web/blog/${encodeURIComponent(key)}`);
}

/**
 * FAQ listing. Same payload shape as GET /api/web/faqs?page=N&category=C&q=Q
 * (search covers question/answer text/category from the snapshot).
 */
export async function getFaqList({ page, category, q, limit }) {
  const snapshot = await readSmallJson("/content/faq/faqs.json");
  if (snapshot && Array.isArray(snapshot.faqs)) {
    let rows = snapshot.faqs;
    if (category) rows = rows.filter((f) => f.category === category);
    if (q) {
      const needle = String(q).toLowerCase();
      rows = rows.filter(
        (f) =>
          String(f.question || "").toLowerCase().includes(needle) ||
          String(f.answer_text || "").toLowerCase().includes(needle) ||
          String(f.category || "").toLowerCase().includes(needle),
      );
    }
    const total = rows.length;
    const start = (page - 1) * limit;
    const slice = rows.slice(start, start + limit);
    return {
      faqs: slice,
      total,
      page,
      limit,
      has_more: start + limit < total,
      categories: Array.isArray(snapshot.categories) ? snapshot.categories : [],
    };
  }
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (category) query.set("category", category);
  query.set("page", String(page));
  query.set("limit", String(limit));
  return api(`/api/web/faqs?${query.toString()}`);
}

/** FAQ payload ({ faq, related }) as GET /api/web/faq/:faq_id. */
export async function getFaqArticle(slug) {
  const key = String(slug ?? "");
  if (!CONTENT_SLUG_RE.test(key)) return api(`/api/web/faq/${encodeURIComponent(key)}`);
  const snapshot = await readSmallJson(`/content/faq/${key}.json`);
  if (snapshot && snapshot.faq) return snapshot;
  return api(`/api/web/faq/${encodeURIComponent(key)}`);
}

export { fallback };
