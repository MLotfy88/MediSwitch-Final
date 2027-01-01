// Add to lib/api.ts - Recent price changes endpoint

// This would be the actual API call structure
// Add this to the api object in lib/api.ts

/**
 * Get recent price changes from analytics
 * Returns drugs with old and new prices
 */
export interface PriceChangeData {
    id: string;
    trade_name: string;
    company: string;
    old_price: number;
    new_price: number;
    change_percent: number;
    updated_at: number;
}

// api.getRecentPriceChanges = async (limit = 10) => {
//   const res = await fetch(
//     `${API_BASE_URL}/api/analytics/recent-price-changes?limit=${limit}`,
//     { headers: getHeaders() }
//   );
//   if (!res.ok) throw new Error('Failed to fetch price changes');
//   return res.json();
// };
