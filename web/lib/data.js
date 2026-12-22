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
 * Home page data. Live worker API first; the bundled snapshot (built from
 * assets/meds.csv + interaction dumps) is used when D1 is unavailable so the
 * page always renders real data.
 */
export async function getHomeData() {
  const [stats, recent, categories, highRisk, food] = await Promise.all([
    safe("/api/web/stats"),
    safe("/api/web/recent?limit=6"),
    safe("/api/web/categories"),
    safe("/api/web/high-risk?limit=10"),
    safe("/api/web/food-interactions?limit=10"),
  ]);

  return {
    todayUpdates:
      stats && Number.isFinite(Number(stats.today_updates))
        ? Number(stats.today_updates)
        : fallback.today_updates || 0,
    totalDrugs:
      stats && Number.isFinite(Number(stats.total_drugs))
        ? Number(stats.total_drugs)
        : fallback.total_drugs || 0,
    recent: recent && recent.length ? recent : fallback.recent || [],
    categories: categories && categories.length ? categories : fallback.categories || [],
    highRisk: highRisk && highRisk.length ? highRisk : fallback.high_risk || [],
    food: food && food.length ? food : fallback.food_interactions || [],
    lastUpdate: fallback.generated_at,
  };
}

export function fallbackCategories() {
  return fallback.categories || [];
}

export { fallback };
