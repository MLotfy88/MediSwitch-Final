export const API_BASE_URL = import.meta.env.VITE_API_DIR || 'https://mediswitch-api.m-m-lotfy-88.workers.dev';

// Function to get headers with optional Auth
const getHeaders = () => {
    const headers: HeadersInit = {
        'Content-Type': 'application/json',
    };
    const apiKey = localStorage.getItem('admin_key');
    if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
    }
    return headers;
};

export const api = {
    // Analytics
    getDailyAnalytics: async () => {
        const res = await fetch(`${API_BASE_URL}/api/analytics/daily`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch daily analytics');
        const json = await res.json();
        return json.data || [];
    },

    getRecentPriceChanges: async (limit = 10) => {
        const res = await fetch(`${API_BASE_URL}/api/analytics/recent-price-changes?limit=${limit}`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch price changes');
        const json = await res.json();
        return json.data || [];
    },

    // Stats
    getStats: async () => {
        const res = await fetch(`${API_BASE_URL}/api/stats`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch stats');
        return res.json();
    },

    // Drugs
    getDrugs: async (page = 1, limit = 50, search = '') => {
        const res = await fetch(`${API_BASE_URL}/api/drugs?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch drugs');
        return res.json();
    },

    // Admin: Drugs Management (Enhanced)
    adminGetDrugs: async (page = 1, limit = 50, search = '', sortBy = 'updated_at', sortOrder = 'DESC') => {
        const res = await fetch(`${API_BASE_URL}/api/admin/drugs?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&sortBy=${sortBy}&sortOrder=${sortOrder}`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch drugs');
        return res.json();
    },

    adminGetDrug: async (id: string) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/drugs/${id}`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch drug');
        return res.json();
    },

    adminCreateDrug: async (drugData: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/drugs`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(drugData),
        });
        if (!res.ok) throw new Error('Failed to create drug');
        return res.json();
    },

    adminUpdateDrug: async (id: string, updates: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/drugs/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(updates),
        });
        if (!res.ok) throw new Error('Failed to update drug');
        return res.json();
    },

    adminDeleteDrug: async (id: string) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/drugs/${id}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw new Error('Failed to delete drug');
        return res.json();
    },

    // Admin: Users Management
    adminGetUsers: async () => {
        const res = await fetch(`${API_BASE_URL}/api/admin/users`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch users');
        return res.json();
    },

    adminUpdateUser: async (id: string, data: { status: string }) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/users/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        if (!res.ok) throw new Error('Failed to update user');
        return res.json();
    },

    // NOTE: there is no public /api/subscriptions or /api/plans endpoint on the
    // worker — subscription listings go through /api/admin/subscriptions and
    // plan products through /api/admin/iap (see SubscriptionManagement and
    // SubscriptionPlans pages).

    // Dosage Guidelines
    getDosages: async (page = 1, limit = 100, search = '', sortBy = 'active_ingredient', sortOrder = 'ASC') => {
        const res = await fetch(
            `${API_BASE_URL}/api/dosages?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&sortBy=${sortBy}&sortOrder=${sortOrder}`,
            { headers: getHeaders() }
        );
        if (!res.ok) throw new Error('Failed to fetch dosage guidelines');
        return res.json();
    },

    getDosage: async (id: string) => {
        const res = await fetch(`${API_BASE_URL}/api/dosages/${id}`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch dosage guideline');
        return res.json();
    },

    createDosage: async (data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/dosages`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to create dosage guideline');
        return res.json();
    },

    updateDosage: async (id: string, data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/dosages/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to update dosage guideline');
        return res.json();
    },

    deleteDosage: async (id: string) => {
        const res = await fetch(`${API_BASE_URL}/api/dosages/${id}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw new Error('Failed to delete dosage guideline');
        return res.json();
    },

    // Admin: Subscriptions Management
    adminUpdateSubscription: async (id: string, data: { status: string }) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/subscriptions/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        if (!res.ok) throw new Error('Failed to update subscription');
        return res.json();
    },

    // Config
    getConfig: async () => {
        const res = await fetch(`${API_BASE_URL}/api/config`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch config');
        return res.json();
    },

    updateConfig: async (config: Record<string, string>) => {
        const res = await fetch(`${API_BASE_URL}/api/config`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(config),
        });
        if (!res.ok) throw new Error('Failed to update config');
        return res.json();
    },

    // Missed Searches
    getMissedSearches: async () => {
        const res = await fetch(`${API_BASE_URL}/api/searches/missed`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch missed searches');
        const json = await res.json();
        return json.data || [];
    },

    // Notifications
    getNotifications: async () => {
        const res = await fetch(`${API_BASE_URL}/api/admin/notifications`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch notifications');
        const json = await res.json();
        return json.data || [];
    },

    sendNotification: async (data: { title: string; message: string; type?: string; user_id?: string; metadata?: any }) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/notifications`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to send notification');
        return res.json();
    },

    deleteNotification: async (id: number) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/notifications/${id}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw new Error('Failed to delete notification');
        return res.json();
    },

    // Interactions
    getInteractions: async (page = 1, limit = 50) => {
        // Use legacy endpoint or create admin endpoint? Using legacy as base for now but adding write access
        const res = await fetch(`${API_BASE_URL}/api/interactions?page=${page}&limit=${limit}`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch interactions');
        return res.json();
    },

    // Admin: Interactions Management  
    adminGetInteractions: async (page = 1, limit = 50, search = '', sortBy = 'ingredient1', sortOrder = 'ASC') => {
        const res = await fetch(
            `${API_BASE_URL}/api/admin/interactions?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&sortBy=${sortBy}&sortOrder=${sortOrder}`,
            { headers: getHeaders() }
        );
        if (!res.ok) throw new Error('Failed to fetch interactions');
        return res.json();
    },

    createInteraction: async (data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/interactions`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to create interaction');
        return res.json();
    },

    deleteInteraction: async (id: string) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/interactions/${id}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw new Error('Failed to delete interaction');
        return res.json();
    },

    adminUpdateInteraction: async (id: string, data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/interactions/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to update interaction');
        return res.json();
    },

    // Auth - verified server-side by the worker (ADMIN_API_KEY / API_KEY secret)
    verifyKey: async (key: string) => {
        if (!key) throw new Error('Admin key is required');
        let res: Response;
        try {
            res = await fetch(`${API_BASE_URL}/api/admin/auth/verify`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${key}`,
                },
                body: '{}',
            });
        } catch {
            throw new Error('Cannot reach the API server to verify the admin key');
        }
        if (res.ok) return true;
        if (res.status === 401) throw new Error('Invalid admin key');
        throw new Error(`Unable to verify admin key (HTTP ${res.status})`);
    },

    // SUBSCRIPTIONS MANAGEMENT
    adminGetSubscriptions: async (params: string = '') => {
        const res = await fetch(`${API_BASE_URL}/api/admin/subscriptions?${params}`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch subscriptions');
        return res.json();
    },

    // Cancel = status update through the REAL admin endpoint
    // (PUT /api/admin/subscriptions/:id with { status: 'canceled' } — matches
    // the status enum used across the dashboard UI).
    cancelSubscription: async (id: number) => {
        return api.adminUpdateSubscription(String(id), { status: 'canceled' });
    },

    grantPremium: async (userId: string, days: number) => {
        const expiresAt = Math.floor(Date.now() / 1000) + (days * 24 * 60 * 60);
        const res = await fetch(`${API_BASE_URL}/api/admin/subscriptions/${userId}/grant`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({
                tier: 'premium',
                expires_at: expiresAt,
            }),
        });
        if (!res.ok) throw new Error('Failed to grant premium');
        return res.json();
    },

    // SPONSORED DRUGS
    adminGetSponsoredDrugs: async () => {
        const res = await fetch(`${API_BASE_URL}/api/admin/sponsored`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch sponsored drugs');
        const json = await res.json();
        return json.data || [];
    },

    adminCreateSponsoredDrug: async (data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/sponsored`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to create sponsored drug');
        return res.json();
    },

    adminUpdateSponsoredDrug: async (id: number, data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/sponsored/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to update sponsored drug');
        return res.json();
    },

    adminDeleteSponsoredDrug: async (id: number) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/sponsored/${id}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw new Error('Failed to delete sponsored drug');
        return res.json();
    },

    // IAP PRODUCTS
    adminGetIapProducts: async () => {
        const res = await fetch(`${API_BASE_URL}/api/admin/iap`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch IAP products');
        const json = await res.json();
        return json.data || [];
    },

    adminCreateIapProduct: async (data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/iap`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to create IAP product');
        return res.json();
    },

    adminUpdateIapProduct: async (id: number, data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/iap/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to update IAP product');
        return res.json();
    },

    adminDeleteIapProduct: async (id: number) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/iap/${id}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw new Error('Failed to delete IAP product');
        return res.json();
    },

    // FEEDBACK
    adminGetFeedback: async () => {
        const res = await fetch(`${API_BASE_URL}/api/admin/feedback`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch feedback');
        const json = await res.json();
        return json.data || [];
    },

    adminUpdateFeedback: async (id: number, status: string) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/feedback/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ status }),
        });
        if (!res.ok) throw new Error('Failed to update feedback');
        return res.json();
    },

    adminGetMissedSearches: async () => {
        const res = await fetch(`${API_BASE_URL}/api/admin/missed-searches`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch missed searches');
        const json = await res.json();
        return json.data || [];
    },

    // Admin: Food Interactions
    adminGetFoodInteractions: async (page = 1, limit = 50, search = '', sortBy = 'ingredient', sortOrder = 'ASC') => {
        const res = await fetch(
            `${API_BASE_URL}/api/admin/food-interactions?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&sortBy=${sortBy}&sortOrder=${sortOrder}`,
            { headers: getHeaders() }
        );
        if (!res.ok) throw new Error('Failed to fetch food interactions');
        return res.json();
    },

    createFoodInteraction: async (data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/food-interactions`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to create food interaction');
        return res.json();
    },

    deleteFoodInteraction: async (id: string) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/food-interactions/${id}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw new Error('Failed to delete food interaction');
        return res.json();
    },

    adminUpdateFoodInteraction: async (id: string, data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/food-interactions/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to update food interaction');
        return res.json();
    },

    // Admin: Disease Interactions
    adminGetDiseaseInteractions: async (page = 1, limit = 50, search = '', sortBy = 'updated_at', sortOrder = 'DESC') => {
        const res = await fetch(
            `${API_BASE_URL}/api/admin/disease-interactions?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&sortBy=${sortBy}&sortOrder=${sortOrder}`,
            { headers: getHeaders() }
        );
        if (!res.ok) throw new Error('Failed to fetch disease interactions');
        return res.json();
    },

    createDiseaseInteraction: async (data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/disease-interactions`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to create disease interaction');
        return res.json();
    },

    deleteDiseaseInteraction: async (id: string) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/disease-interactions/${id}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        if (!res.ok) throw new Error('Failed to delete disease interaction');
        return res.json();
    },

    adminUpdateDiseaseInteraction: async (id: string, data: any) => {
        const res = await fetch(`${API_BASE_URL}/api/admin/disease-interactions/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error('Failed to update disease interaction');
        return res.json();
    },

    // Badge Configuration
    getBadgeConfig: async () => {
        const res = await fetch(`${API_BASE_URL}/api/config`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch badge config');
        const config = await res.json();
        return {
            newDrugsLimit: parseInt(config.new_drugs_limit || '250'),
            popularDrugsLimit: parseInt(config.popular_drugs_limit || '500'),
        };
    },

    updateBadgeConfig: async (newDrugsLimit: number, popularDrugsLimit: number) => {
        const res = await fetch(`${API_BASE_URL}/api/config`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({
                new_drugs_limit: String(newDrugsLimit),
                popular_drugs_limit: String(popularDrugsLimit),
            }),
        });
        if (!res.ok) throw new Error('Failed to update badge config');
        return res.json();
    },

    // D1 Universal Manager
    getDbTables: async () => {
        const res = await fetch(`${API_BASE_URL}/api/admin/db/tables`, { headers: getHeaders() });
        if (!res.ok) throw new Error('Failed to fetch tables');
        const json = await res.json();
        return json.data || [];
    },

    executeDbQuery: async (query: string, params: any[] = [], target: 'main' | 'interactions' = 'main') => {
        const res = await fetch(`${API_BASE_URL}/api/admin/db/query`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ query, params, target }),
        });
        if (!res.ok) throw new Error('Failed to execute query');
        const json = await res.json();
        return json.data || []; // Note: Non-SELECT queries return { message, meta }, caller handles
    },

    // ===== MULTI-PROVIDER ADS MANAGER =====
    adminAdsOverview: () => adsFetch<any>('/api/admin/ads/overview'),
    adminAdsPreview: (surface: 'app' | 'web') =>
        adsFetch<any>(`/api/admin/ads/preview?surface=${surface}`),
    adminAdsLegacy: () => adsFetch<Record<string, string>>('/api/admin/ads/legacy'),
    adminAdsUpdateSettings: (settings: Record<string, boolean>) =>
        adsFetch<any>('/api/admin/ads/settings', {
            method: 'PUT',
            body: JSON.stringify({ settings }),
        }),
    adminAdsCreateProvider: (data: any) =>
        adsFetch<any>('/api/admin/ads/providers', {
            method: 'POST',
            body: JSON.stringify(data),
        }),
    adminAdsUpdateProvider: (id: number, data: any) =>
        adsFetch<any>(`/api/admin/ads/providers/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        }),
    adminAdsDeleteProvider: (id: number, force = false) =>
        adsFetch<any>(`/api/admin/ads/providers/${id}${force ? '?force=1' : ''}`, {
            method: 'DELETE',
        }),
    adminAdsCreatePlacement: (data: any) =>
        adsFetch<any>('/api/admin/ads/placements', {
            method: 'POST',
            body: JSON.stringify(data),
        }),
    adminAdsUpdatePlacement: (id: number, data: any) =>
        adsFetch<any>(`/api/admin/ads/placements/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        }),
    adminAdsDeletePlacement: (id: number) =>
        adsFetch<any>(`/api/admin/ads/placements/${id}`, {
            method: 'DELETE',
        }),
};

async function adsFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API_BASE_URL}${path}`, {
        ...init,
        headers: { ...getHeaders(), ...((init.headers as Record<string, string>) || {}) },
    });
    let json: any = null;
    try {
        json = await res.json();
    } catch {
        // ignore non-JSON error bodies
    }
    if (!res.ok) {
        const err: any = new Error(
            json?.error?.message || `Request failed with HTTP ${res.status}`,
        );
        err.status = res.status;
        err.payload = json;
        throw err;
    }
    return (json && Object.prototype.hasOwnProperty.call(json, 'data') ? json.data : json) as T;
}
