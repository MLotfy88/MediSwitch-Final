/**
 * Price calculation utilities for admin dashboard
 */

export interface PriceChange {
    drug_id: string;
    drug_name: string;
    old_price: number;
    new_price: number;
    change_amount: number;
    change_percent: number;
    updated_at: string | number;
}

/**
 * Calculate price change percentage
 */
export function calculatePriceChange(
    oldPrice: number,
    newPrice: number
): { amount: number; percent: number } {
    const amount = newPrice - oldPrice;
    const percent = oldPrice > 0 ? (amount / oldPrice) * 100 : 0;

    return {
        amount: Number(amount.toFixed(2)),
        percent: Number(percent.toFixed(1)),
    };
}

/**
 * Format price change for display
 */
export function formatPriceChange(
    changePercent: number,
    includeSign: boolean = true
): string {
    const sign = changePercent > 0 ? '+' : '';
    return includeSign ? `${sign}${changePercent}%` : `${Math.abs(changePercent)}%`;
}

/**
 * Get color class based on price change
 */
export function getPriceChangeColor(
    changePercent: number
): 'success' | 'destructive' | 'muted' {
    if (changePercent > 0) return 'destructive'; // Price increase = bad for users
    if (changePercent < 0) return 'success'; // Price decrease = good for users
    return 'muted';
}

/**
 * Format currency (EGP)
 */
export function formatCurrency(
    amount: number,
    currency: string = 'EGP'
): string {
    return `${amount.toFixed(2)} ${currency}`;
}
