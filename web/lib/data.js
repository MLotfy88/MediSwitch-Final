import fallback from "../data/fallback.json";
import { api } from "./site";

async function safe(path) {
  try {
    const data = await api(path);
    return data ?? null;
  } catch {
    return null;
  }
}

/**
 * Home page data. One call to /api/web/home (a single app_config row read on
 * the worker) returns stats, newest medicines, categories and the static
 * interaction highlights. The bundled snapshot (built from assets/meds.csv +
 * interaction dumps) is used when D1 is unavailable so the page always renders
 * real data.
 */
export async function getHomeData() {
  const [home, popular] = await Promise.all([
    safe("/api/web/home"),
    safe("/api/web/popular?limit=12"),
  ]);
  const popularDrugs = Array.isArray(popular) ? popular : [];

  if (home && typeof home === "object") {
    const recent = Array.isArray(home.recent) && home.recent.length ? home.recent : fallback.recent || [];
    const categories =
      Array.isArray(home.categories) && home.categories.length
        ? home.categories
        : fallback.categories || [];
    const highRisk =
      Array.isArray(home.high_risk) && home.high_risk.length
        ? home.high_risk
        : fallback.high_risk || [];
    const food =
      Array.isArray(home.food_interactions) && home.food_interactions.length
        ? home.food_interactions
        : fallback.food_interactions || [];
    return {
      todayUpdates:
        Number.isFinite(Number(home.today_updates))
          ? Number(home.today_updates)
          : fallback.today_updates || 0,
      totalDrugs:
        Number.isFinite(Number(home.total_drugs))
          ? Number(home.total_drugs)
          : fallback.total_drugs || 0,
      recent,
      popular: popularDrugs,
      categories,
      highRisk,
      food,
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

export function fallbackCategories() {
  return fallback.categories || [];
}

export { fallback };
