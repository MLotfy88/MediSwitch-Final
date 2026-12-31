/**
 * MediSwitch Cloudflare Worker API - ES Module Format
 * Version: 3.0 - Full D1 Integration
 */

import {
    CATEGORY_KEYWORDS,
    SPECIALTY_BY_ID,
    mapCategoryToSpecialty,
} from './category_mapper.js';
import { WEB_FOOD_INTERACTIONS, WEB_HIGH_RISK } from './web_static.js';
import {
    handleAdminAds,
    handleAdminVerify,
    handleGetPublicAds,
    isAdminAuthorized,
} from './ads.js';

// ==========================================
// CORS Headers
// ==========================================
const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

// ==========================================
// Cancelled-drug visibility filter
// ==========================================
// DwaPrices marks cancelled medicines by replacing their page with the
// placeholder name "Aaa-<id>" and Arabic "ششش". These rows must STAY in the
// databases (never delete them) but must never appear in any public surface
// (app sync, search, lists, details, sitemap, stats). Admin endpoints stay
// unfiltered so the owner can still inspect them.
const PLACEHOLDER_TRADE_NAME = 'متابعة تحديثات اسعار الادوية يوميا';
const VISIBLE_DRUGS_SQL = `trade_name NOT LIKE 'Aaa-%' AND trade_name != '${PLACEHOLDER_TRADE_NAME}'`;
const VISIBLE_DRUGS_D_SQL = `d.trade_name NOT LIKE 'Aaa-%' AND d.trade_name != '${PLACEHOLDER_TRADE_NAME}'`;

function jsonResponse(data, status = 200, cacheSeconds = 0) {
    return new Response(JSON.stringify({
        success: true,
        ...data,
        timestamp: new Date().toISOString()
    }), {
        status,
        headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
            ...(cacheSeconds > 0
                ? { 'Cache-Control': `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}` }
                : {})
        }
    });
}

function errorResponse(message, status = 400) {
    return new Response(JSON.stringify({
        success: false,
        error: { message },
        timestamp: new Date().toISOString()
    }), {
        status,
        headers: {
            'Content-Type': 'application/json',
            ...corsHeaders
        }
    });
}

// Serve hot GET endpoints from the edge Cache API so traffic bursts
// (crawlers walking the 34k-drug sitemap, app launches) don't translate
// into repeated full-table D1 scans — the free-tier D1 limit is rows READ,
// so a cached endpoint costs zero D1 reads.
async function cachedEndpoint(request, ttlSeconds, build) {
    const cacheKey = new Request(request.url, { method: 'GET' });
    try {
        if (typeof caches !== 'undefined' && caches.default) {
            const hit = await caches.default.match(cacheKey);
            if (hit) return hit;
        }
    } catch (e) { }

    const res = await build();
    if (res.status !== 200) return res;

    try {
        if (typeof caches !== 'undefined' && caches.default) {
            const headers = new Headers(res.headers);
            headers.set('Cache-Control', `public, max-age=${ttlSeconds}`);
            const storeable = new Response(await res.text(), { status: res.status, headers });
            await caches.default.put(cacheKey, storeable.clone());
            return storeable;
        }
    } catch (e) { }
    return res;
}

// ==========================================
// Main Export (ES Module)
// ==========================================
export default {
    async fetch(request, env, ctx) {
        const { DB, INTERACTIONS_DB } = env; // D1 database bindings

        // Handle CORS preflight
        if (request.method === 'OPTIONS') {
            return new Response(null, { headers: corsHeaders });
        }

        const url = new URL(request.url);
        const method = request.method;
        const path = url.pathname.endsWith('/') && url.pathname.length > 1
            ? url.pathname.slice(0, -1)
            : url.pathname;

        try {
            // ========== HEALTH CHECK ==========
            if (path === '/api/health') {
                return jsonResponse({
                    status: 'healthy',
                    version: '3.1',
                    database: DB ? 'connected' : 'not configured'
                });
            }

            // ========== STATS ==========
            // ~170k rows scanned per uncached call (COUNTs over the drugs
            // table); edge-cache it so repeated app launches don't rescan.
            if (path === '/api/stats' && method === 'GET') {
                return cachedEndpoint(request, 600, () => handleStats(DB));
            }

            // ========== DOSAGES MANAGEMENT ==========
            if (path === '/api/dosages' && method === 'GET') {
                return handleGetDosages(request, DB);
            }
            if (path === '/api/dosages' && method === 'POST') {
                return handleCreateDosage(request, DB);
            }
            if (path.match(/^\/api\/dosages\/\d+$/)) {
                const id = path.split('/').pop();
                if (method === 'GET') return handleGetDosage(id, DB);
                if (method === 'PUT') return handleUpdateDosage(id, request, DB);
                if (method === 'DELETE') return handleDeleteDosage(id, DB);
            }

            // ========== ANALYTICS ==========
            if (path === '/api/analytics/recent-price-changes' && method === 'GET') {
                return handleRecentPriceChanges(request, DB);
            }
            if (path === '/api/analytics/daily' && method === 'GET') {
                return handleDailyAnalytics(request, DB);
            }

            // ========== MULTI-PROVIDER AD MANAGER ==========
            // Public read-only config used by the website and mobile app.
            // Edge-cached so bursts of page views / app launches do not burn
            // D1 reads; changes propagate within ~30 seconds.
            if (path === '/api/ads/public' && method === 'GET') {
                return cachedEndpoint(request, 30, () => handleGetPublicAds(request, env, url));
            }

            // ========== ADMIN API (STRATEGY COMMAND CENTER) ==========
            // Every /api/admin/* request requires the admin bearer token. The
            // admin dashboard validates the key through /api/admin/auth/verify
            // on login, so the token it stores is always a real server key.
            if (path.startsWith('/api/admin/')) {
                if (!isAdminAuthorized(request, env)) {
                    return errorResponse('Unauthorized', 401);
                }
                if (path === '/api/admin/auth/verify' && (method === 'GET' || method === 'POST')) {
                    return handleAdminVerify();
                }
                if (path === '/api/admin/ads' || path.startsWith('/api/admin/ads/')) {
                    return handleAdminAds(request, env, path, method);
                }
            }

            // Drugs
            if (path === '/api/admin/drugs' && method === 'GET') return handleAdminGetDrugs(request, DB);
            if (path === '/api/admin/drugs' && method === 'POST') return handleAdminCreateDrug(request, DB);
            if (path.startsWith('/api/admin/drugs/')) {
                const id = path.split('/').pop();
                if (method === 'GET') return handleAdminGetDrug(id, DB);
                if (method === 'PUT') return handleAdminUpdateDrug(id, request, DB);
                if (method === 'DELETE') return handleAdminDeleteDrug(id, DB);
            }

            // Users
            if (path === '/api/admin/users' && method === 'GET') return handleAdminGetUsers(request, DB);
            if (path.startsWith('/api/admin/users/')) {
                const id = path.split('/').pop();
                if (method === 'PUT') return handleAdminUpdateUser(id, request, DB);
            }

            // Subscriptions
            if (path === '/api/admin/subscriptions' && method === 'GET') return handleAdminGetSubscriptions(request, DB);
            if (path.startsWith('/api/admin/subscriptions/')) {
                const parts = path.split('/');
                const id = parts[4];
                if (parts[5] === 'grant' && method === 'POST') return handleAdminGrantPremium(id, request, DB);
                if (method === 'PUT') return handleAdminUpdateSubscription(id, request, DB);
            }

            // Sponsored Drugs
            if (path === '/api/admin/sponsored' && method === 'GET') return handleGetSponsoredDrugs(DB);
            if (path === '/api/admin/sponsored' && method === 'POST') return handleCreateSponsoredDrug(request, DB);
            if (path.startsWith('/api/admin/sponsored/')) {
                const id = path.split('/').pop();
                if (method === 'PUT') return handleUpdateSponsoredDrug(id, request, DB);
                if (method === 'DELETE') return handleDeleteSponsoredDrug(id, DB);
            }

            // IAP Products
            if (path === '/api/admin/iap' && method === 'GET') return handleGetIapProducts(DB);
            if (path === '/api/admin/iap' && method === 'POST') return handleCreateIapProduct(request, DB);
            if (path.startsWith('/api/admin/iap/')) {
                const id = path.split('/').pop();
                if (method === 'PUT') return handleUpdateIapProduct(id, request, DB);
                if (method === 'DELETE') return handleDeleteIapProduct(id, DB);
            }

            // Notifications
            if (path === '/api/admin/notifications' && method === 'GET') return handleGetNotifications(request, DB);
            if (path === '/api/admin/notifications' && method === 'POST') return handleSendNotification(request, DB);
            if (path.startsWith('/api/admin/notifications/') && method === 'DELETE') {
                return handleDeleteNotification(path.split('/').pop(), DB);
            }

            // Interactions (Hybrid Split - Routed to INTERACTIONS_DB)
            if (path === '/api/admin/interactions' && method === 'GET') return handleAdminGetInteractions(request, INTERACTIONS_DB || DB);
            if (path === '/api/admin/interactions' && method === 'POST') return handleCreateInteraction(request, INTERACTIONS_DB || DB);
            if (path.startsWith('/api/admin/interactions/')) {
                const id = path.split('/').pop();
                if (method === 'PUT') return handleAdminUpdateInteraction(id, request, INTERACTIONS_DB || DB);
                if (method === 'DELETE') return handleDeleteInteraction(id, INTERACTIONS_DB || DB);
            }

            // Feedback (Main DB)
            if (path === '/api/admin/feedback' && method === 'GET') return handleGetFeedback(request, DB);
            if (path.startsWith('/api/admin/feedback/')) {
                const id = path.split('/').pop();
                if (method === 'PUT') return handleUpdateFeedback(id, request, DB);
            }

            // Disease Interactions (Hybrid Split - Routed to INTERACTIONS_DB)
            if (path === '/api/admin/disease-interactions' && method === 'GET') return handleGetDiseaseInteractions(request, INTERACTIONS_DB || DB);
            if (path === '/api/admin/disease-interactions' && method === 'POST') return handleCreateDiseaseInteraction(request, INTERACTIONS_DB || DB);
            if (path.startsWith('/api/admin/disease-interactions/')) {
                const id = path.split('/').pop();
                if (method === 'PUT') return handleUpdateDiseaseInteraction(id, request, INTERACTIONS_DB || DB);
                if (method === 'DELETE') return handleDeleteDiseaseInteraction(id, INTERACTIONS_DB || DB);
            }

            // Food Interactions (Hybrid Split - Routed to INTERACTIONS_DB)
            if (path === '/api/admin/food-interactions' && method === 'GET') return handleGetFoodInteractions(request, INTERACTIONS_DB || DB);
            if (path === '/api/admin/food-interactions' && method === 'POST') return handleCreateFoodInteraction(request, INTERACTIONS_DB || DB);
            if (path.startsWith('/api/admin/food-interactions/')) {
                const id = path.split('/').pop();
                if (method === 'PUT') return handleUpdateFoodInteraction(id, request, INTERACTIONS_DB || DB);
                if (method === 'DELETE') return handleDeleteFoodInteraction(id, INTERACTIONS_DB || DB);
            }

            // Missed Searches
            if (path === '/api/admin/missed-searches' && method === 'GET') return handleGetMissedSearches(DB);
            if (path === '/api/searches/missed' && method === 'GET') return handleGetMissedSearches(DB);

            // Configuration
            if (path === '/api/config') {
                if (method === 'GET') return handleGetConfig(DB);
                if (method === 'POST' || method === 'PUT') {
                    if (!isAdminAuthorized(request, env)) {
                        return errorResponse('Unauthorized', 401);
                    }
                    return handleUpdateConfig(request, DB);
                }
            }

            // Public Web (SEO site) Read API
            if (path === '/api/web/home' && method === 'GET') return handleWebHome(DB);
            if (path === '/api/web/recent' && method === 'GET') return handleWebRecent(DB, url);
            if (path === '/api/web/popular' && method === 'GET') return handleWebPopular(DB, url);
            if (path.startsWith('/api/web/drug/') && method === 'GET') return handleWebDrug(DB, path);
            if (path === '/api/web/search' && method === 'GET') return handleWebSearch(DB, url);
            if (path === '/api/web/sitemap-ids' && method === 'GET') {
                // 34k-row full scan per call; edge-cache so sitemap refetches are cheap.
                return cachedEndpoint(request, 21600, () => handleWebSitemapIds(DB));
            }
            if (path === '/api/web/categories' && method === 'GET') return handleWebCategories(DB);
            if (path === '/api/web/directory' && method === 'GET') {
                // Letter counts + paginated A-Z listings; edge-cached so the
                // crawlable drug directory costs no D1 reads on cache hits.
                return cachedEndpoint(request, 21600, () => handleWebDirectory(DB, url));
            }
            if (path === '/api/web/high-risk' && method === 'GET') return handleWebHighRisk(INTERACTIONS_DB || DB, url);
            if (path === '/api/web/food-interactions' && method === 'GET') return handleWebFoodInteractions(INTERACTIONS_DB || DB, url);
            if (path === '/api/web/blog' && method === 'GET') return handleWebBlogList(DB, url);
            if (path.startsWith('/api/web/blog/') && method === 'GET') return handleWebBlogArticle(DB, path);
            if (path === '/api/web/faqs' && method === 'GET') return handleWebFaqs(DB, url);
            if (path.startsWith('/api/web/faq/') && method === 'GET') return handleWebFaqArticle(DB, path);
            if (path === '/api/web/stats' && method === 'GET') return handleWebStats(DB);

            // Generic Interaction Lookup (Public - Hybrid Split)
            if (path === '/api/interactions' && method === 'GET') return handleGetInteractions(request, INTERACTIONS_DB || DB, DB);
            if (path === '/api/notifications' && method === 'GET') return handleGetUserNotifications(request, DB);
            if (path === '/api/sponsored' && method === 'GET') return handleGetPublicSponsoredDrugs(DB);

            // Sync (Internal/Admin)
            if (path.startsWith('/api/sync/')) {
                if (path === '/api/sync/version') return handleSyncVersion(DB);
                if (path === '/api/sync/drugs') return handleSyncDrugs(request, DB);
                if (path === '/api/sync/med-ingredients') return handleSyncMedIngredients(request, DB);
                if (path === '/api/sync/interactions') return handleSyncInteractions(request, INTERACTIONS_DB || DB);
                if (path === '/api/sync/food-interactions') return handleSyncFoodInteractions(request, INTERACTIONS_DB || DB);
                if (path === '/api/sync/disease-interactions') return handleSyncDiseaseInteractions(request, INTERACTIONS_DB || DB);
                if (path === '/api/sync/dosages') return handleSyncDosages(request, DB);
            }

            // Public Sync Aliases (for backward compatibility)
            if (path === '/api/interactions/sync' && method === 'GET') return handleSyncInteractions(request, INTERACTIONS_DB || DB);

            // Bulk Update (GitHub Actions)
            if (path === '/api/update' && method === 'POST') {
                return handleUpdate(request, env);
            }

            // Admin: Generic DB Manager
            if (path === '/api/admin/db/tables' && method === 'GET') {
                try {
                    const { results } = await DB.prepare("SELECT name FROM sqlite_schema WHERE type ='table' AND name NOT LIKE 'sqlite_%'").all();
                    const tables = results.map(r => r.name);
                    return jsonResponse({ data: tables });
                } catch (e) {
                    return errorResponse(e.message, 500);
                }
            }

            if (path === '/api/admin/db/query' && method === 'POST') {
                try {
                    const { query, params = [], target = 'main' } = await request.json();
                    if (!query) return errorResponse('Query required', 400);

                    // Select Database Binding
                    let selectedDB = DB;
                    if (target === 'interactions') {
                        selectedDB = INTERACTIONS_DB || DB;
                    }

                    const stmt = selectedDB.prepare(query).bind(...params);
                    const isSelect = query.trim().toUpperCase().startsWith('SELECT') || query.trim().toUpperCase().startsWith('PRAGMA');

                    if (isSelect) {
                        const { results } = await stmt.all();
                        return jsonResponse({ data: results || [] });
                    } else {
                        const { meta } = await stmt.run();
                        return jsonResponse({ message: 'Query executed', meta });
                    }
                } catch (e) {
                    return errorResponse(e.message, 500);
                }
            }

            // 404
            return errorResponse(`Not found: ${path} (Method: ${method})`, 404);

        } catch (error) {
            console.error('Fetch error:', error);
            return errorResponse(error.message, 500);
        }
    }
};

// ==========================================
// HANDLER FUNCTIONS
// ==========================================

async function handleSyncVersion(DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        // Prefer the single-row precomputed cache (1 row read, zero scans).
        const cache = await readWebCache(DB);
        const cached = Number(cache && cache.sync_version);
        if (Number.isFinite(cached) && cached > 0) {
            return jsonResponse({
                version: Math.floor(cached),
                lastUpdate: cache.generated_at || new Date(cached * 1000).toISOString(),
                timestamp: Math.floor(Date.now() / 1000)
            });
        }

        // Cold cache fallback: read the newest updated_at.
        const result = await DB.prepare(
            'SELECT updated_at FROM drugs ORDER BY updated_at DESC LIMIT 1'
        ).first();
        const raw = result ? result.updated_at : null;
        let timestamp = 0;
        if (raw !== null && raw !== undefined && raw !== '') {
            const numeric = Number(raw);
            if (Number.isFinite(numeric) && numeric > 0) {
                timestamp = Math.floor(numeric);
            } else {
                const text = String(raw).replace(' ', 'T');
                const parsed = Date.parse(text.endsWith('Z') ? text : `${text}Z`);
                timestamp = Number.isFinite(parsed) ? Math.floor(parsed / 1000) : 0;
            }
        }

        return jsonResponse({
            version: timestamp, // Flutter expects this as the version/timestamp
            lastUpdate: raw || '2024-06-01 00:00:00',
            timestamp: Math.floor(Date.now() / 1000)
        });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleStats(DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const statsQuery = `
            SELECT 
                (SELECT COUNT(*) FROM drugs) as total_drugs,
                (SELECT COUNT(DISTINCT company) FROM drugs WHERE company IS NOT NULL) as total_companies,
                (SELECT COUNT(*) FROM drugs WHERE updated_at > datetime('now', '-7 days')) as recent_updates_7d,
                (SELECT COUNT(*) FROM users) as total_users,
                (SELECT COUNT(*) FROM subscriptions WHERE status = 'active' AND expires_at > unixepoch('now')) as active_subscriptions,
                (SELECT COUNT(*) FROM sponsored_drugs WHERE active = 1) as sponsored_count,
                (SELECT COUNT(*) FROM drugs WHERE price > 0) as drugs_with_price,
                (SELECT COUNT(*) FROM drugs WHERE qr_code IS NOT NULL) as drugs_with_barcode,
                (SELECT COUNT(*) FROM subscriptions WHERE created_at > unixepoch('now', '-30 days')) as new_subscriptions_30d,
                (SELECT COUNT(*) FROM subscriptions WHERE status = 'canceled') as canceled_subscriptions
        `;

        const result = await DB.prepare(statsQuery).first();

        return jsonResponse({
            total_drugs: result.total_drugs || 0,
            total_companies: result.total_companies || 0,
            recent_updates_7d: result.recent_updates_7d || 0,
            total_users: result.total_users || 0,
            active_subscriptions: result.active_subscriptions || 0,
            sponsored_count: result.sponsored_count || 0,
            drugs_with_price: result.drugs_with_price || 0,
            drugs_with_barcode: result.drugs_with_barcode || 0,
            new_subscriptions_30d: result.new_subscriptions_30d || 0,
            canceled_subscriptions: result.canceled_subscriptions || 0
        });
    } catch (error) {
        console.error('Stats error:', error);
        // Fallback to basic stats if some tables still fail
        try {
            const basicResult = await DB.prepare('SELECT COUNT(*) as count FROM drugs').first();
            return jsonResponse({
                total_drugs: basicResult.count || 0,
                total_companies: 0,
                recent_updates_7d: 0,
                total_users: 0,
                active_subscriptions: 0,
                sponsored_count: 0,
                drugs_with_price: 0,
                drugs_with_barcode: 0
            });
        } catch (e) {
            return errorResponse('Failed to fetch stats', 500);
        }
    }
}

async function handleGetDosages(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page') || '1');
    const limit = parseInt(url.searchParams.get('limit') || '100');
    const search = url.searchParams.get('search') || '';
    // Map UI column names to DB column names if they differ
    let sortBy = url.searchParams.get('sortBy') || 'id';
    if (sortBy === 'active_ingredient') sortBy = 'med_id';
    if (sortBy === 'strength') sortBy = 'med_id'; // Placeholder if strength not in DB

    const sortOrder = url.searchParams.get('sortOrder') === 'DESC' ? 'DESC' : 'ASC';
    const offset = (page - 1) * limit;
    const medId = url.searchParams.get('med_id'); // NEW: Support filtering by med_id

    try {
        // Table existence check
        const tableCheck = await DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='dosage_guidelines'").first();
        if (!tableCheck) {
            return jsonResponse({ data: [], pagination: { page, limit, total: 0, totalPages: 0 } });
        }

        let query = 'SELECT * FROM dosage_guidelines';
        let countQuery = 'SELECT COUNT(*) as total FROM dosage_guidelines';
        const params = [];
        const conditions = [];

        // NEW: Filter by med_id if provided
        if (medId) {
            conditions.push('med_id = ?');
            params.push(parseInt(medId));
        }

        if (search) {
            conditions.push('(instructions LIKE ? OR condition LIKE ?)');
            params.push(`%${search}%`, `%${search}%`);
        }

        if (conditions.length > 0) {
            const whereClause = ' WHERE ' + conditions.join(' AND ');
            query += whereClause;
            countQuery += whereClause;
        }

        query += ` ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`;

        // Build count params (same as query params but without limit/offset)
        const countParams = [];
        if (medId) countParams.push(parseInt(medId));
        if (search) countParams.push(`%${search}%`, `%${search}%`);

        params.push(limit, offset);

        const [dataResult, countResult] = await Promise.all([
            DB.prepare(query).bind(...params).all(),
            DB.prepare(countQuery).bind(...countParams).first()
        ]);

        return jsonResponse({
            data: dataResult.results || [],
            pagination: {
                page,
                limit,
                total: countResult.total || 0,
                totalPages: Math.ceil((countResult.total || 0) / limit)
            }
        });
    } catch (error) {
        console.error('Get dosages error:', error);
        return errorResponse('Failed to fetch dosages', 500);
    }
}

async function handleGetDosage(id, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const result = await DB.prepare('SELECT * FROM dosage_guidelines WHERE id = ?').bind(id).first();

        if (!result) {
            return errorResponse('Dosage guideline not found', 404);
        }

        return jsonResponse({ data: result });
    } catch (error) {
        console.error('Get dosage error:', error);
        return errorResponse('Failed to fetch dosage guideline', 500);
    }
}

async function handleCreateDosage(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const data = await request.json();

        if (!data.med_id) {
            return errorResponse('med_id is required', 400);
        }

        const query = `
            INSERT INTO dosage_guidelines 
            (med_id, dailymed_setid, min_dose, max_dose, frequency, duration, instructions, condition, source, is_pediatric) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        const result = await DB.prepare(query).bind(
            data.med_id,
            data.dailymed_setid || null,
            data.min_dose || 0,
            data.max_dose || null,
            data.frequency || null,
            data.duration || null,
            data.instructions || '',
            data.condition || '',
            data.source || 'DailyMed',
            data.is_pediatric ? 1 : 0
        ).run();

        return jsonResponse({
            data: {
                id: result.meta.last_row_id,
                ...data
            }
        }, 201);
    } catch (error) {
        console.error('Create dosage error:', error);
        return errorResponse('Failed to create dosage guideline', 500);
    }
}

async function handleUpdateDosage(id, request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const data = await request.json();

        const query = `
            UPDATE dosage_guidelines 
            SET med_id = ?, dailymed_setid = ?, min_dose = ?, max_dose = ?, 
                frequency = ?, duration = ?, instructions = ?, condition = ?, 
                source = ?, is_pediatric = ?
            WHERE id = ?
        `;

        const result = await DB.prepare(query).bind(
            data.med_id,
            data.dailymed_setid || null,
            data.min_dose || 0,
            data.max_dose || null,
            data.frequency || null,
            data.duration || null,
            data.instructions || '',
            data.condition || '',
            data.source || 'DailyMed',
            data.is_pediatric ? 1 : 0,
            id
        ).run();

        if (result.meta.changes === 0) {
            return errorResponse('Dosage guideline not found', 404);
        }

        return jsonResponse({ data: { id: parseInt(id), ...data } });
    } catch (error) {
        console.error('Update dosage error:', error);
        return errorResponse('Failed to update dosage guideline', 500);
    }
}

async function handleDeleteDosage(id, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const result = await DB.prepare('DELETE FROM dosage_guidelines WHERE id = ?').bind(id).run();

        if (result.meta.changes === 0) {
            return errorResponse('Dosage guideline not found', 404);
        }

        return jsonResponse({ message: 'Dosage guideline deleted successfully' });
    } catch (error) {
        console.error('Delete dosage error:', error);
        return errorResponse('Failed to delete dosage guideline', 500);
    }
}

async function handleRecentPriceChanges(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    const url = new URL(request.url);
    const limit = parseInt(url.searchParams.get('limit') || '10');

    try {
        // Use last_price_update for sorting, and fetch old_price
        // Default empty dates to 2025-01-01 as requested
        // Query drugs with valid last_price_update, sorted by that field
        const query = `
            SELECT id, trade_name, company, price, old_price, last_price_update, updated_at
            FROM drugs
            WHERE last_price_update IS NOT NULL 
              AND last_price_update != '' 
              AND last_price_update != 'N/A'
              AND last_price_update != '2000-01-01'
              AND ${VISIBLE_DRUGS_SQL}
            ORDER BY last_price_update DESC
            LIMIT ?
        `;

        const result = await DB.prepare(query).bind(limit).all();

        let validDrugs = (result.results || []).map(drug => {
            // STRICT FILTERING: Exclude empty/N/A dates completely
            let lastPriceUpdate = drug.last_price_update;
            if (!lastPriceUpdate ||
                (typeof lastPriceUpdate === 'string' && (lastPriceUpdate.trim() === '' || lastPriceUpdate.trim().toUpperCase() === 'N/A' || lastPriceUpdate.trim().toLowerCase() === 'null'))) {
                return null;
            }

            let sortableDate = lastPriceUpdate;
            // Normalize DD/MM/YYYY if present
            if (typeof lastPriceUpdate === 'string' && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(lastPriceUpdate)) {
                // Handle DD/MM/YYYY format found in DB
                const parts = lastPriceUpdate.split('/');
                if (parts.length === 3) {
                    // Convert to YYYY-MM-DD
                    const day = parts[0].padStart(2, '0');
                    const month = parts[1].padStart(2, '0');
                    const year = parts[2];
                    sortableDate = `${year}-${month}-${day}`;
                    lastPriceUpdate = sortableDate; // Update lastPriceUpdate to the normalized format
                }
            }

            // Ensure prices are numbers
            const currentPrice = Number(drug.price) || 0;
            const oldPrice = drug.old_price !== null ? Number(drug.old_price) : (currentPrice * 0.8);

            const changePercent = oldPrice > 0
                ? ((currentPrice - oldPrice) / oldPrice) * 100
                : 0;

            return {
                ...drug,
                price: currentPrice,
                old_price: oldPrice,
                new_price: currentPrice,
                change_percent: changePercent,
                // Ensure updated_at reflects the price update date for the UI
                updated_at: lastPriceUpdate,
                last_price_update: lastPriceUpdate,
                _sortKey: new Date(sortableDate).getTime() // helper for JS sort
            };
        })
            .filter(item => item !== null && !isNaN(item._sortKey))
            .sort((a, b) => b._sortKey - a._sortKey) // JS Sort DESC
            .slice(0, limit); // Take top N

        // cleanup sortKey
        const finalData = validDrugs.map(({ _sortKey, ...item }) => item);

        return jsonResponse({ data: finalData });
    } catch (error) {
        console.error('Price changes error:', error);
        return errorResponse('Failed to fetch price changes', 500);
    }
}

async function handleAdminGetInteractions(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page')) || 1;
    const limit = parseInt(url.searchParams.get('limit')) || 20;
    const search = url.searchParams.get('search') || '';
    const sortBy = url.searchParams.get('sortBy') || 'id';
    const sortOrder = url.searchParams.get('sortOrder') === 'DESC' ? 'DESC' : 'ASC';
    const offset = (page - 1) * limit;

    try {
        let query = 'SELECT * FROM drug_interactions';
        const params = [];

        if (search) {
            query += ' WHERE ingredient1 LIKE ? OR ingredient2 LIKE ?';
            params.push(`%${search}%`, `%${search}%`);
        }

        query += ` ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`;
        params.push(limit, offset);

        const { results } = await DB.prepare(query).bind(...params).all();
        const countQuery = 'SELECT COUNT(*) as count FROM drug_interactions' + (search ? ' WHERE ingredient1 LIKE ? OR ingredient2 LIKE ?' : '');
        const { count } = await DB.prepare(countQuery).bind(...(search ? [`%${search}%`, `%${search}%`] : [])).first();

        return jsonResponse({
            data: results,
            pagination: { page, limit, total: count }
        });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}
async function handleGetFoodInteractions(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page')) || 1;
    const limit = parseInt(url.searchParams.get('limit')) || 20;
    const search = url.searchParams.get('search') || '';
    const sortBy = url.searchParams.get('sortBy') || 'trade_name';
    const sortOrder = url.searchParams.get('sortOrder') === 'DESC' ? 'DESC' : 'ASC';
    const offset = (page - 1) * limit;

    try {
        let query = 'SELECT * FROM food_interactions';
        const params = [];

        if (search) {
            query += ' WHERE trade_name LIKE ? OR interaction LIKE ?';
            params.push(`%${search}%`, `%${search}%`);
        }

        query += ` ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`;
        params.push(limit, offset);

        const { results } = await DB.prepare(query).bind(...params).all();
        const countQuery = 'SELECT COUNT(*) as count FROM food_interactions' + (search ? ' WHERE trade_name LIKE ? OR interaction LIKE ?' : '');
        const { count } = await DB.prepare(countQuery).bind(...(search ? [`%${search}%`, `%${search}%`] : [])).first();

        return jsonResponse({
            data: results,
            pagination: { page, limit, total: count }
        });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleCreateFoodInteraction(request, DB) {
    try {
        const data = await request.json();
        const { med_id, trade_name, interaction, source } = data;

        await DB.prepare(`
            INSERT INTO food_interactions 
            (med_id, trade_name, interaction, source)
            VALUES (?, ?, ?, ?)
        `).bind(med_id, trade_name, interaction, source || 'DrugBank').run();

        return jsonResponse({ message: 'Food interaction created' });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleUpdateFoodInteraction(id, request, DB) {
    try {
        const data = await request.json();
        const { med_id, trade_name, interaction, source } = data;

        await DB.prepare(`
            UPDATE food_interactions SET
            med_id = ?, trade_name = ?, interaction = ?, source = ?
            WHERE id = ?
        `).bind(med_id, trade_name, interaction, source || 'DrugBank', id).run();

        return jsonResponse({ message: 'Food interaction updated' });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleDeleteFoodInteraction(id, DB) {
    try {
        await DB.prepare('DELETE FROM food_interactions WHERE id = ?').bind(id).run();
        return jsonResponse({ message: 'Food interaction deleted' });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleGetDiseaseInteractions(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page')) || 1;
    const limit = parseInt(url.searchParams.get('limit') || '50');
    const search = url.searchParams.get('search') || '';
    const offset = (page - 1) * limit;

    try {
        let query = 'SELECT * FROM disease_interactions';
        const params = [];

        if (search) {
            query += ' WHERE disease_name LIKE ? OR trade_name LIKE ?';
            params.push(`%${search}%`, `%${search}%`);
        }

        query += ' ORDER BY id DESC LIMIT ? OFFSET ?';
        params.push(limit, offset);

        const { results } = await DB.prepare(query).bind(...params).all();
        const countQuery = 'SELECT COUNT(*) as count FROM disease_interactions' + (search ? ' WHERE disease_name LIKE ? OR trade_name LIKE ?' : '');
        const { count } = await DB.prepare(countQuery).bind(...(search ? [`%${search}%`, `%${search}%`] : [])).first();

        return jsonResponse({
            data: results || [],
            pagination: { page, limit, total: count || 0 }
        });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleCreateDiseaseInteraction(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();
        const result = await DB.prepare(`
            INSERT INTO disease_interactions (med_id, trade_name, disease_name, interaction_text, source)
            VALUES (?, ?, ?, ?, ?)
        `).bind(
            data.med_id, data.trade_name, data.disease_name,
            data.interaction_text, data.source || 'DDInter'
        ).run();

        return jsonResponse({ data: { id: result.meta.last_row_id, ...data } }, 201);
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleUpdateDiseaseInteraction(id, request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();
        await DB.prepare(`
            UPDATE disease_interactions SET 
                med_id = ?, trade_name = ?, disease_name = ?, 
                interaction_text = ?, source = ?
            WHERE id = ?
        `).bind(
            data.med_id, data.trade_name, data.disease_name,
            data.interaction_text, data.source || 'DDInter', id
        ).run();
        return jsonResponse({ data: { id: parseInt(id), ...data } });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleDeleteDiseaseInteraction(id, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        await DB.prepare('DELETE FROM disease_interactions WHERE id = ?').bind(id).run();
        return jsonResponse({ message: 'Disease interaction deleted' });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleSyncDrugs(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    const url = new URL(request.url);
    const since = parseInt(url.searchParams.get('since')) || 0;
    const limit = parseInt(url.searchParams.get('limit')) || 0;
    const offset = parseInt(url.searchParams.get('offset')) || 0;

    try {
        let query = `SELECT * FROM drugs WHERE ${VISIBLE_DRUGS_SQL}`;
        const params = [];
        if (since > 0) {
            // updated_at is stored as a unix epoch integer; comparing the raw
            // column lets idx_updated_at serve incremental syncs cheaply.
            query += ' AND updated_at > ?';
            params.push(since);
        }
        // Incremental syncs must walk idx_updated_at; ORDER BY id would force a
        // full table scan (34k rows read) to find the few changed rows.
        query += since > 0 ? ' ORDER BY updated_at, id' : ' ORDER BY id';
        if (limit > 0) {
            query += ' LIMIT ? OFFSET ?';
            params.push(limit, offset);
        }

        const { results } = await DB.prepare(query).bind(...params).all();

        let countQuery = `SELECT COUNT(*) as total FROM drugs WHERE ${VISIBLE_DRUGS_SQL}`;
        const countParams = [];
        if (since > 0) {
            countQuery += ' AND updated_at > ?';
            countParams.push(since);
        }
        const countResult = await DB.prepare(countQuery).bind(...countParams).first();

        return jsonResponse({
            data: results || [],
            total: countResult.total || 0,
            currentTimestamp: Math.floor(Date.now() / 1000)
        });

    } catch (e) {
        console.error('Sync drugs error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleSyncInteractions(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    const url = new URL(request.url);
    const since = parseInt(url.searchParams.get('since')) || 0;
    const limit = parseInt(url.searchParams.get('limit')) || 0;
    const offset = parseInt(url.searchParams.get('offset')) || 0;

    try {
        let query = 'SELECT * FROM drug_interactions';
        const params = [];
        if (since > 0) {
            // updated_at is an epoch INTEGER: a direct comparison lets an
            // index serve incremental syncs. The old strftime() form forced a
            // full 101k-row scan on every sync call (and its COUNT), silently
            // burning the D1 free-tier read quota.
            query += ' WHERE updated_at > ?';
            params.push(since);
        }
        query += ' ORDER BY id';
        if (limit > 0) {
            query += ' LIMIT ? OFFSET ?';
            params.push(limit, offset);
        }

        const { results } = await DB.prepare(query).bind(...params).all();

        let countQuery = 'SELECT COUNT(*) as total FROM drug_interactions';
        const countParams = [];
        if (since > 0) {
            countQuery += ' WHERE updated_at > ?';
            countParams.push(since);
        }
        const countResult = await DB.prepare(countQuery).bind(...countParams).first();

        return jsonResponse({
            data: results || [],
            total: countResult.total || 0,
            currentTimestamp: Math.floor(Date.now() / 1000)
        });

    } catch (e) {
        console.error('Sync interactions error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleSyncDosages(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    const url = new URL(request.url);
    const since = parseInt(url.searchParams.get('since')) || 0;
    const limit = parseInt(url.searchParams.get('limit')) || 0;
    const offset = parseInt(url.searchParams.get('offset')) || 0;

    try {
        let query = 'SELECT * FROM dosage_guidelines';
        const params = [];
        if (since > 0) {
            query += " WHERE CAST(strftime('%s', created_at) AS INTEGER) > ?";
            params.push(since);
        }
        query += ' ORDER BY id';
        if (limit > 0) {
            query += ' LIMIT ? OFFSET ?';
            params.push(limit, offset);
        }

        const { results } = await DB.prepare(query).bind(...params).all();

        let countQuery = 'SELECT COUNT(*) as total FROM dosage_guidelines';
        const countParams = [];
        if (since > 0) {
            countQuery += " WHERE CAST(strftime('%s', created_at) AS INTEGER) > ?";
            countParams.push(since);
        }
        const countResult = await DB.prepare(countQuery).bind(...countParams).first();

        return jsonResponse({
            data: results || [],
            total: countResult.total || 0,
            currentTimestamp: Math.floor(Date.now() / 1000)
        });

    } catch (e) {
        console.error('Sync dosages error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleSyncMedIngredients(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    const url = new URL(request.url);
    const since = parseInt(url.searchParams.get('since')) || 0;
    const limit = parseInt(url.searchParams.get('limit')) || 0;
    const offset = parseInt(url.searchParams.get('offset')) || 0;

    try {
        if (since > 0) {
            // The main-DB med_ingredients table has no updated_at column, so
            // the old strftime() filter failed with "no such column" (HTTP
            // 500) on EVERY incremental sync. Ingredient updates reach the app
            // through the sync_version full-resync signal instead; incremental
            // calls are a cheap no-op rather than an error.
            return jsonResponse({
                data: [],
                total: 0,
                currentTimestamp: Math.floor(Date.now() / 1000)
            });
        }
        let query = 'SELECT * FROM med_ingredients';
        const params = [];
        query += ' ORDER BY med_id';
        if (limit > 0) {
            query += ' LIMIT ? OFFSET ?';
            params.push(limit, offset);
        }

        const { results } = await DB.prepare(query).bind(...params).all();

        const countResult = await DB.prepare('SELECT COUNT(*) as total FROM med_ingredients').first();

        return jsonResponse({
            data: results || [],
            total: countResult.total || 0,
            currentTimestamp: Math.floor(Date.now() / 1000)
        });

    } catch (e) {
        console.error('Sync med_ingredients error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleFixDates(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        // 1. Fetch all drugs with slashes in last_price_update (increased to 5000)
        const query = `SELECT id, last_price_update FROM drugs WHERE last_price_update LIKE '%/%' LIMIT 5000`;
        const result = await DB.prepare(query).all();
        const drugsToFix = result.results || [];

        let fixedCount = 0;
        const stmt = DB.prepare(`UPDATE drugs SET last_price_update = ? WHERE id = ?`);
        const batch = [];

        for (const drug of drugsToFix) {
            const parts = drug.last_price_update.split('/');
            if (parts.length === 3) {
                // Assume DD/MM/YYYY -> YYYY-MM-DD
                // Pad with 0 just in case
                const day = parts[0].padStart(2, '0');
                const month = parts[1].padStart(2, '0');
                const year = parts[2];
                const isoDate = `${year}-${month}-${day}`;

                batch.push(stmt.bind(isoDate, drug.id));
                fixedCount++;
            }
        }

        // Execute in chunks of 50 to avoid limits
        for (let i = 0; i < batch.length; i += 50) {
            await DB.batch(batch.slice(i, i + 50));
        }

        return jsonResponse({
            success: true,
            message: `Fixed ${fixedCount} dates`,
            total_found: drugsToFix.length
        });

    } catch (e) {
        return errorResponse('Migration failed: ' + e.message, 500);
    }
}

async function handleFixNullDates(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        // Fix NULL, empty, or 'N/A' dates to 2000-01-01
        const query = `
            SELECT id, last_price_update FROM drugs 
            WHERE last_price_update IS NULL 
               OR last_price_update = '' 
               OR last_price_update = 'N/A' 
               OR last_price_update = 'null'
            LIMIT 5000
        `;
        const result = await DB.prepare(query).all();
        const drugsToFix = result.results || [];

        const stmt = DB.prepare(`UPDATE drugs SET last_price_update = '2000-01-01' WHERE id = ?`);
        const batch = drugsToFix.map(drug => stmt.bind(drug.id));

        // Execute in chunks of 50
        for (let i = 0; i < batch.length; i += 50) {
            await DB.batch(batch.slice(i, i + 50));
        }

        return jsonResponse({
            success: true,
            message: `Fixed ${drugsToFix.length} null/empty dates`,
            total_found: drugsToFix.length
        });

    } catch (e) {
        return errorResponse('Null fix failed: ' + e.message, 500);
    }
}

async function handleDailyAnalytics(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    const url = new URL(request.url);
    const days = parseInt(url.searchParams.get('days') || '7');

    try {
        // Fetch Real Price Updates per day from drugs table
        const priceUpdatesQuery = `
            SELECT COALESCE(NULLIF(last_price_update, ''), '2025-01-01') as date, COUNT(*) as count
            FROM drugs 
            WHERE last_price_update >= date('now', '-' || ? || ' days') OR last_price_update IS NULL OR last_price_update = ''
            GROUP BY date
            ORDER BY date ASC
        `;

        // Fetch Analytics Daily stats (searches, etc.)
        const analyticsQuery = `
            SELECT * FROM analytics_daily
            WHERE date >= date('now', '-' || ? || ' days')
            ORDER BY date ASC
        `;

        const [priceUpdatesResult, analyticsResult] = await Promise.all([
            DB.prepare(priceUpdatesQuery).bind(days.toString()).all(),
            DB.prepare(analyticsQuery).bind(days.toString()).all()
        ]);

        const priceUpdatesMap = new Map();
        (priceUpdatesResult.results || []).forEach(row => {
            if (row.date) priceUpdatesMap.set(row.date, row.count);
        });

        const analyticsMap = new Map();
        (analyticsResult.results || []).forEach(row => {
            if (row.date) analyticsMap.set(row.date, row);
        });

        // Fill in the last 'days' days
        const data = [];
        const today = new Date();

        for (let i = 0; i < days; i++) {
            const dateObj = new Date();
            dateObj.setDate(today.getDate() - i);
            const dateStr = dateObj.toISOString().split('T')[0];

            const analytics = analyticsMap.get(dateStr) || {};

            data.push({
                date: dateStr,
                total_searches: analytics.total_searches || 0,
                price_updates: priceUpdatesMap.get(dateStr) || 0,
                ad_impressions: analytics.ad_impressions || 0,
                ad_clicks: analytics.ad_clicks || 0,
                ad_revenue: analytics.ad_revenue || 0,
                subscription_revenue: analytics.subscription_revenue || 0
            });
        }

        return jsonResponse({ data: data.reverse() });
    } catch (error) {
        console.error('Daily analytics error:', error);
        return errorResponse('Failed to fetch analytics', 500);
    }
}

async function handleAdminGetDrugs(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page')) || 1;
    const limit = parseInt(url.searchParams.get('limit')) || 20;
    const search = url.searchParams.get('search') || '';
    const sortBy = url.searchParams.get('sortBy') || 'updated_at';
    const sortOrder = url.searchParams.get('sortOrder') === 'ASC' ? 'ASC' : 'DESC';
    const offset = (page - 1) * limit;

    try {
        let query = 'SELECT * FROM drugs';
        const params = [];

        if (search) {
            query += ' WHERE trade_name LIKE ? OR arabic_name LIKE ? OR active LIKE ? OR company LIKE ? OR category LIKE ?';
            const pattern = `%${search}%`;
            params.push(pattern, pattern, pattern, pattern, pattern);
        }

        const allowedColumns = ['id', 'trade_name', 'arabic_name', 'price', 'updated_at', 'company', 'category'];
        const safeSortBy = allowedColumns.includes(sortBy) ? sortBy : 'updated_at';
        query += ` ORDER BY ${safeSortBy} ${sortOrder} LIMIT ? OFFSET ?`;
        params.push(limit, offset);

        const { results } = await DB.prepare(query).bind(...params).all();

        let countQuery = 'SELECT COUNT(*) as count FROM drugs';
        const countParams = [];
        if (search) {
            countQuery += ' WHERE trade_name LIKE ? OR arabic_name LIKE ? OR active LIKE ? OR company LIKE ? OR category LIKE ?';
            const pattern = `%${search}%`;
            countParams.push(pattern, pattern, pattern, pattern, pattern);
        }

        const countResult = await DB.prepare(countQuery).bind(...countParams).first();

        return jsonResponse({
            data: results,
            pagination: { page, limit, total: countResult.count }
        });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleAdminGetDrug(id, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const drug = await DB.prepare('SELECT * FROM drugs WHERE id = ?').bind(id).first();
        if (!drug) return errorResponse('Drug not found', 404);
        return jsonResponse({ data: drug });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleAdminDeleteDrug(id, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const result = await DB.prepare('DELETE FROM drugs WHERE id = ?').bind(id).run();
        if (result.meta.changes === 0) return errorResponse('Drug not found', 404);
        return jsonResponse({ message: 'Drug deleted successfully' });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleAdminCreateDrug(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();

        // Basic validation
        if (!data.trade_name) return errorResponse('trade_name is required', 400);

        const query = `
            INSERT INTO drugs (
                id, trade_name, arabic_name, price, old_price, category, active, company, 
                dosage_form, dosage_form_ar, concentration, unit, usage, pharmacology, 
                barcode, qr_code, visits, last_price_update, updated_at, indication, 
                mechanism_of_action, pharmacodynamics, data_source_pharmacology, 
                has_drug_interaction, has_food_interaction, has_disease_interaction
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, unixepoch('now'), ?, ?, ?, ?, ?, ?, ?)
        `;

        const result = await DB.prepare(query).bind(
            data.id || null, // Auto-increment if null
            data.trade_name,
            data.arabic_name || null,
            data.price || null,
            data.old_price || null,
            data.category || null,
            data.active || null,
            data.company || null,
            data.dosage_form || null,
            data.dosage_form_ar || null,
            data.concentration || null,
            data.unit || null,
            data.usage || null,
            data.pharmacology || null,
            data.barcode || null,
            data.qr_code || null,
            data.visits || 0,
            data.last_price_update || new Date().toISOString().split('T')[0],
            data.indication || null,
            data.mechanism_of_action || null,
            data.pharmacodynamics || null,
            data.data_source_pharmacology || null,
            data.has_drug_interaction ? 1 : 0,
            data.has_food_interaction ? 1 : 0,
            data.has_disease_interaction ? 1 : 0
        ).run();

        return jsonResponse({
            message: 'Drug created successfully',
            data: { id: result.meta.last_row_id, trade_name: data.trade_name }
        }, 201);
    } catch (e) {
        console.error('Admin create drug error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleAdminUpdateDrug(id, request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();
        const query = `
            UPDATE drugs SET 
                trade_name = ?, arabic_name = ?, price = ?, old_price = ?, category = ?, 
                active = ?, company = ?, dosage_form = ?, dosage_form_ar = ?, 
                concentration = ?, unit = ?, usage = ?, pharmacology = ?, 
                barcode = ?, qr_code = ?, visits = ?, last_price_update = ?, 
                updated_at = unixepoch('now'), indication = ?, mechanism_of_action = ?, 
                pharmacodynamics = ?, data_source_pharmacology = ?, 
                has_drug_interaction = ?, has_food_interaction = ?, has_disease_interaction = ?
            WHERE id = ?
        `;

        const result = await DB.prepare(query).bind(
            data.trade_name,
            data.arabic_name || null,
            data.price || null,
            data.old_price || null,
            data.category || null,
            data.active || null,
            data.company || null,
            data.dosage_form || null,
            data.dosage_form_ar || null,
            data.concentration || null,
            data.unit || null,
            data.usage || null,
            data.pharmacology || null,
            data.barcode || null,
            data.qr_code || null,
            data.visits || 0,
            data.last_price_update || null,
            data.indication || null,
            data.mechanism_of_action || null,
            data.pharmacodynamics || null,
            data.data_source_pharmacology || null,
            data.has_drug_interaction ? 1 : 0,
            data.has_food_interaction ? 1 : 0,
            data.has_disease_interaction ? 1 : 0,
            id
        ).run();

        if (result.meta.changes === 0) return errorResponse('Drug not found', 404);
        return jsonResponse({ data: { id: parseInt(id), ...data } });
    } catch (error) {
        console.error('Admin update drug error:', error);
        return errorResponse(error.message, 500);
    }
}

async function handleGetConfig(DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const result = await DB.prepare('SELECT key, value FROM app_config').all();

        const config = {};
        (result.results || []).forEach(row => {
            config[row.key] = row.value;
        });

        return jsonResponse(config);
    } catch (error) {
        console.error('Get config error:', error);
        return errorResponse('Failed to fetch configuration', 500);
    }
}

async function handleUpdateConfig(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const data = await request.json();

        for (const [key, value] of Object.entries(data)) {
            await DB.prepare(`
                INSERT INTO app_config (key, value, updated_at) 
                VALUES (?, ?, unixepoch('now'))
                ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = unixepoch('now')
            `).bind(key, value, value).run();
        }

        return jsonResponse({ message: 'Configuration updated successfully' });
    } catch (error) {
        console.error('Update config error:', error);
        return errorResponse('Failed to update configuration', 500);
    }
}

// ==========================================
// Ingredient name matching (for /api/interactions?med_id=)
// ==========================================
// DwaPrices ingredient names (med_ingredients / drugs.active) use UK and
// Egyptian spellings, salt forms, strengths and free text, while
// drug_interactions (DDInter) uses lowercase US ingredient names, e.g.
// "paracetamol" vs "acetaminophen", "vit b12" vs "cyanocobalamin",
// "ciclosporin" vs "cyclosporine". buildInteractionCandidates() turns the
// raw ingredient texts of one medicine into candidate DDInter ingredient
// names; the SQL side matches them with json_each().

// drugs.active placeholder values that carry no ingredient information.
const INVALID_ACTIVE_RE = /^(none|null|nan|''|""|undefined|-|n\/a)$/i;

const SALT_SUFFIXES = new Set([
  'sodium', 'potassium', 'calcium', 'magnesium', 'zinc', 'lithium', 'aluminum', 'aluminium',
  'hydrochloride', 'hcl', 'dihydrochloride', 'hydrobromide', 'hbr', 'methylbromide',
  'sulfate', 'sulphate', 'bisulfate', 'bisulphate', 'hemisulfate', 'hyclate',
  'citrate', 'tartrate', 'tartarate', 'bitartrate', 'fumarate', 'maleate', 'succinate', 'phosphate',
  'acetate', 'bromide', 'chloride', 'hydrate', 'dihydrate', 'trihydrate', 'monohydrate', 'hemihydrate',
  'sesquihydrate', 'heptahydrate', 'anhydrous', 'nitrate', 'gluconate', 'carbonate', 'bicarbonate',
  'oxide', 'lactate', 'mesylate', 'besylate', 'tosylate', 'valerate', 'propionate', 'dipropionate',
  'tromethamine', 'olamine', 'diolamine', 'acetonide', 'furoate', 'pamoate', 'embonate', 'estolate',
  'glubionate', 'glucoheptonate', 'glycerophosphate', 'disodium', 'dipotassium', 'monosodium',
  'cilexetil', 'medoxomil', 'diethylamine', 'epolamine', 'enanthate', 'oenanthate', 'undecanoate',
  'cypionate', 'decanoate', 'phenylpropionate', 'isocaproate', 'hexanoate', 'hexahydrobenzoate',
  'benzoate', 'aceponate', 'butyrate', 'liposomal', 'micronized', 'human', 'glycinate', 'bisglycinate',
  'bisglycinat', 'bisglycinated', 'polymaltose', 'saccharate', 'protein', 'palmitate',
]);

// Plain mineral names -> the representative DDInter ingredient. Applied ONLY
// when a raw piece is exactly the mineral word (never to salt-stripped
// results), so 'sodium nitrate' does not become 'sodium chloride'.
const PLAIN_MINERALS = {
  calcium: ['calcium carbonate'],
  zinc: ['zinc sulfate'],
  magnesium: ['magnesium oxide'],
  potassium: ['potassium chloride'],
  sodium: ['sodium chloride'],
  copper: ['copper gluconate'],
  chromium: ['chromium picolinate'],
};

// DDInter ingredient bases that exist ONLY with a route qualifier. Route
// qualifier variants are generated just for these, so a plain 'timolol' never
// duplicates rows of 'timolol (ophthalmic)'.
const ROUTE_QUALIFIER_BASES = new Set([
  'abametapir', 'adapalene', 'alclometasone', 'azelaic acid', 'azelastine', 'benzocaine',
  'benzoyl peroxide', 'brimonidine', 'brinzolamide', 'calcipotriol', 'carbamoylcholine',
  'cinchocaine', 'clioquinol', 'clobetasol', 'clocortolone', 'cocaine', 'cyclopentolate',
  'demecarium', 'desonide', 'desoximetasone', 'dienestrol', 'diflorasone', 'dinoprostone',
  'dipivefrin', 'dorzolamide', 'echothiophate', 'econazole', 'fluocinonide', 'fluorometholone',
  'flurandrenolide', 'halcinonide', 'hydroxyamphetamine', 'isoflurophate', 'levmetamfetamine',
  'levobetaxolol', 'levobunolol', 'loteprednol', 'methyl aminolevulinate', 'methyl salicylate',
  'metipranolol', 'naphazoline', 'nepafenac', 'octasulfur', 'olopatadine', 'oxybuprocaine',
  'oxymetazoline', 'pimecrolimus', 'prednicarbate', 'proparacaine', 'propylhexedrine',
  'retapamulin', 'salicylic acid', 'silver nitrate', 'silver sulfadiazine', 'suprofen',
  'tazarotene', 'tetryzoline', 'trifarotene', 'tropicamide', 'ulobetasol', 'xylometazoline',
]);
const SALT_PHRASES = new Set([
  'hydrogen maleate', 'hydrogen fumarate', 'l tartarate', 'l tartrate', 'sodium glycinate',
  'sulfate anhydrous', 'sulphate anhydrous', 'sulfate heptahydrate', 'sulphate heptahydrate',
]);

const SYNONYMS = {
  // UK / Egyptian names <-> US / DDInter names
  paracetamol: ['acetaminophen'],
  glibenclamide: ['glyburide'],
  glyburide: ['glibenclamide'],
  adrenaline: ['epinephrine'],
  noradrenaline: ['norepinephrine'],
  frusemide: ['furosemide'],
  furosemide: ['frusemide'],
  pethidine: ['meperidine'],
  amoxycillin: ['amoxicillin'],
  sulphamethoxazole: ['sulfamethoxazole'],
  sulfamethoxazole: ['sulphamethoxazole'],
  lignocaine: ['lidocaine'],
  thyroxine: ['levothyroxine'],
  oestradiol: ['estradiol'],
  ethinyloestradiol: ['ethinylestradiol'],
  isoproterenol: ['isoprenaline'],
  metaproterenol: ['orciprenaline'],
  bendrofluazide: ['bendroflumethiazide'],
  chlorphenamine: ['chlorpheniramine'],
  dicycloverine: ['dicyclomine'],
  hydroxycarbamide: ['hydroxyurea'],
  mitozantrone: ['mitoxantrone'],
  mustine: ['mechlorethamine'],
  acenocoumarol: ['nicoumalone'],
  phenobarbitone: ['phenobarbital'],
  quinalbarbitone: ['secobarbital'],
  stilboestrol: ['diethylstilbestrol'],
  thiopentone: ['thiopental'],
  cefalexin: ['cephalexin'],
  aciclovir: ['acyclovir'],
  ciclosporin: ['cyclosporine'],
  cyclosporin: ['cyclosporine'],
  cyclosporine: ['ciclosporin'],
  cephradine: ['cefradine'],
  dimetindene: ['dimethindene'],
  benzylpenicillin: ['penicillin g'],
  'penicillin g': ['benzylpenicillin'],
  'procaine benzylpenicillin': ['penicillin g procaine', 'procaine penicillin'],
  'penicillin g procaine': ['procaine benzylpenicillin'],
  cotrimoxazole: ['sulfamethoxazole', 'trimethoprim'],
  'co-trimoxazole': ['sulfamethoxazole', 'trimethoprim'],
  'co trimoxazole': ['sulfamethoxazole', 'trimethoprim'],
  'sulfamethoxazole trimethoprim': ['sulfamethoxazole', 'trimethoprim'],
  'trimethoprim sulfamethoxazole': ['sulfamethoxazole', 'trimethoprim'],
  'sulphamethoxazole trimethoprim': ['sulfamethoxazole', 'trimethoprim'],
  'trimethoprim sulphamethoxazole': ['sulfamethoxazole', 'trimethoprim'],
  valproate: ['valproic acid'],
  'valproate sodium': ['valproic acid'],
  'sodium valproate': ['valproic acid'],
  'valproate semisodium': ['valproic acid'],
  divalproex: ['valproic acid'],
  suxamethonium: ['succinylcholine'],
  hyoscine: ['scopolamine'],
  'hyoscine butylbromide': ['scopolamine'],
  'hyoscin-n-butylbromid': ['scopolamine'],
  'glyceryl trinitrate': ['nitroglycerin'],
  rifampin: ['rifampicin'],
  mesalazine: ['mesalamine'],
  valaciclovir: ['valacyclovir'],
  cephazolin: ['cefazolin'],
  torsemide: ['torasemide'],
  phenylepherine: ['phenylephrine'],
  pramipexol: ['pramipexole'],
  'follic acid': ['folic acid'],
  'folic asid': ['folic acid'],
  cupper: ['copper gluconate'],
  terazocin: ['terazosin'],
  biperidene: ['biperiden'],
  digoxine: ['digoxin'],
  orphenadrin: ['orphenadrine'],
  glucosamin: ['glucosamine'],
  caffein: ['caffeine'],
  caffine: ['caffeine'],
  'caster oil': ['castor oil'],
  chamomil: ['chamomile'],
  'ferrous fumerate': ['ferrous fumarate'],
  melatonine: ['melatonin'],
  iodin: ['iodine'],
  progestrone: ['progesterone'],
  selinium: ['selenium'],
  trihexyphenidyle: ['trihexyphenidyl'],
  tumeric: ['turmeric'],
  somatropin: ['somatotropin'],
  'cyanocobalamine': ['cyanocobalamin'],
  'methylcobalamine': ['mecobalamin'],
  methylcobalamin: ['mecobalamin'],
  cobalamin: ['cyanocobalamin'],
  'l-carnitine': ['levocarnitine'],
  'l carnitine': ['levocarnitine'],
  carnitine: ['levocarnitine'],
  'l-arginine': ['arginine'],
  'l arginine': ['arginine'],
  'l-lysine': ['lysine'],
  'l lysine': ['lysine'],
  'l-methionine': ['methionine'],
  'l methionine': ['methionine'],
  'l-tryptophan': ['tryptophan'],
  'l tryptophan': ['tryptophan'],
  'n-acetylcysteine': ['acetylcysteine'],
  'n acetyl cysteine': ['acetylcysteine'],
  'n-acetyl cysteine': ['acetylcysteine'],
  'n acetyle cystiene': ['acetylcysteine'],
  'acetyl l-carnitine': ['acetylcarnitine'],
  'acetyl-l-carnitine': ['acetylcarnitine'],
  'acetyl l carnitine': ['acetylcarnitine'],
  'l-methylfolate': ['levomefolic acid'],
  'l methylfolate': ['levomefolic acid'],
  'methylfolate': ['levomefolic acid'],
  'methyl folate': ['levomefolic acid'],
  'l-methyl folate': ['levomefolic acid'],
  levomefolate: ['levomefolic acid'],
  'levomefolate calcium': ['levomefolic acid (calcium)'],
  'levomefolic acid calcium': ['levomefolic acid (calcium)'],
  // vitamins, minerals, supplements
  'vitamin c': ['ascorbic acid'],
  'vit c': ['ascorbic acid'],
  'vit-c': ['ascorbic acid'],
  'vitc': ['ascorbic acid'],
  'vit c.': ['ascorbic acid'],
  ascorbate: ['ascorbic acid'],
  'sodium ascorbate': ['ascorbic acid'],
  'calcium ascorbate': ['ascorbic acid'],
  c: ['ascorbic acid'],
  'vitamin d3': ['cholecalciferol'],
  'vit d3': ['cholecalciferol'],
  'vit d 3': ['cholecalciferol'],
  'vit-d3': ['cholecalciferol'],
  vitd3: ['cholecalciferol'],
  'vitamin d 3': ['cholecalciferol'],
  colecalciferol: ['cholecalciferol'],
  'vitamin d': ['cholecalciferol', 'ergocalciferol'],
  'vit d': ['cholecalciferol', 'ergocalciferol'],
  'vit-d': ['cholecalciferol', 'ergocalciferol'],
  vitd: ['cholecalciferol', 'ergocalciferol'],
  d3: ['cholecalciferol'],
  'vitamin d2': ['ergocalciferol'],
  'vit d2': ['ergocalciferol'],
  vitd2: ['ergocalciferol'],
  d2: ['ergocalciferol'],
  d: ['cholecalciferol', 'ergocalciferol'],
  'vitamin b12': ['cyanocobalamin'],
  'vit b12': ['cyanocobalamin'],
  'vit-b12': ['cyanocobalamin'],
  vitb12: ['cyanocobalamin'],
  b12: ['cyanocobalamin'],
  'vitamin b6': ['pyridoxine'],
  'vit b6': ['pyridoxine'],
  'vit-b6': ['pyridoxine'],
  vitb6: ['pyridoxine'],
  b6: ['pyridoxine'],
  'vitamin b3': ['niacin'],
  'vit b3': ['niacin'],
  vitb3: ['niacin'],
  b3: ['niacin'],
  'vitamin b9': ['folic acid'],
  'vit b9': ['folic acid'],
  vitb9: ['folic acid'],
  b9: ['folic acid'],
  folate: ['folic acid'],
  a: ['vitamin a'],
  polymyxin: ['polymyxin b'],
  'aloe vera': ['aloe vera leaf'],
  'vitamin b5': ['pantothenic acid'],
  'vit b5': ['pantothenic acid'],
  'vitamin b7': ['biotin'],
  'vitamin h': ['biotin'],
  'vit e': ['vitamin e'],
  'vit-e': ['vitamin e'],
  vite: ['vitamin e'],
  e: ['vitamin e'],
  tocopherol: ['vitamin e'],
  'tocopheryl acetate': ['vitamin e'],
  'dl-alpha tocopherol': ['vitamin e'],
  'd-alpha tocopherol': ['vitamin e'],
  'vit a': ['vitamin a'],
  'vit-a': ['vitamin a'],
  vita: ['vitamin a'],
  retinol: ['vitamin a'],
  niacinamide: ['nicotinamide'],
  'nicotinamide riboside': ['nicotinamide'],
  'omega 3': ['omega-3 fatty acids'],
  'omega-3': ['omega-3 fatty acids'],
  omega3: ['omega-3 fatty acids'],
  'fish oil': ['omega-3 fatty acids'],
  'thioctic acid': ['alpha lipoic acid'],
  'alpha lipoic acid': ['thioctic acid'],
  'aluminium hydroxide': ['aluminum hydroxide'],
  'magnesium hydroxide': ['magnesium hydroxide'],
  oestrogen: ['estrogen'],
  oestrone: ['estrone'],
  oestriol: ['estriol'],
  sulphadiazine: ['sulfadiazine'],
  sulphadoxine: ['sulfadoxine'],
  'sodium cromoglycate': ['cromolyn sodium'],
  alendronate: ['alendronic acid'],
  'alendronate sodium': ['alendronic acid'],
  'ethyl alcohol': ['ethanol'],
  chondroitin: ['chondroitin sulfate'],
  calcitonin: ['salmon calcitonin'],
  liquorice: ['licorice'],
  'ginko biloba': ['ginkgo biloba'],
  ginkgo: ['ginkgo biloba'],
  ginko: ['ginkgo biloba'],
  glycerol: ['glycerin'],
  glycerine: ['glycerin'],
  'isosorbide-5-mononitrate': ['isosorbide mononitrate'],
  'sodium bicarbonte': ['sodium bicarbonate'],
  // iron preparations
  'ferrous sulfate': ['ferrous sulfate anhydrous'],
  'ferrous sulphate': ['ferrous sulfate anhydrous'],
  'iron sulfate': ['ferrous sulfate anhydrous'],
  'iron sulphate': ['ferrous sulfate anhydrous'],
  'ferrous bisglycinate': ['iron'],
  'ferrous bis glycinate': ['iron'],
  'ferrous bisglycinat': ['iron'],
  'ferrous bisglycinated': ['iron'],
  'ferrous glycinate': ['iron'],
  'iron bisglycinate': ['iron'],
  'iron bis glycinate': ['iron'],
  'iron bisglycinated': ['iron'],
  'iron glycinate': ['iron'],
  'iron polymaltose': ['iron'],
  'iron saccharate': ['iron sucrose'],
  'iron carboxymaltose': ['iron'],
  'iron pyrophosphate': ['iron'],
  'liposomal iron': ['iron'],
  // common DDInter-specific spellings / forms
  guaifenesin: ['guaiphenesin'],
  'guaiphenesin': ['guaifenesin'],
  tolterodine: ['tolterodine'],
  'tolterodine l tartarate': ['tolterodine'],
  'tolterodine tartrate': ['tolterodine'],
  'insulin neutral human': ['insulin human (regular)'],
  'insulin human neutral': ['insulin human (regular)'],
  'insulin isophane protamine human': ['insulin human (isophane)'],
  'insulin human isophane': ['insulin human (isophane)'],
  'isophane insulin': ['insulin human (isophane)'],
  'nph insulin': ['insulin human (isophane)'],
  'insulin glargine human': ['insulin glargine'],
  'insulin detemir human': ['insulin detemir'],
  'insulin degludec human': ['insulin degludec'],
  'insulin glulisine human': ['insulin glulisine'],
  'insulin lispro human': ['insulin lispro'],
  'insulin aspart human': ['insulin aspart'],
  'insulin human': ['insulin human'],
  'human insulin': ['insulin human'],
  'regular insulin': ['insulin human (regular)'],
  'soluble insulin': ['insulin human (regular)'],
  'chorionic gonadotropin human': ['chorionic gonadotropin (human)'],
  'human chorionic gonadotropin': ['chorionic gonadotropin (human)'],
  hcg: ['chorionic gonadotropin (human)'],
  'factor ix complex human': ['factor ix complex (human)'],
  'factor xiii human': ['factor xiii (human)'],
  'human immunoglobulin g': ['human immunoglobulin g (intravenous)', 'human immunoglobulin g (subcutaneous)'],
  'immunoglobulin g': ['human immunoglobulin g (intravenous)'],
  'ivig': ['human immunoglobulin g (intravenous)'],
  'intravenous immunoglobulin': ['human immunoglobulin g (intravenous)'],
  'icosapent ethyl': ['icosapent'],
  'nicotinamide adenine dinucleotide': ['nicotinamide'],
  'pyridoxine hci': ['pyridoxine'],
  'activated charcoal': ['activated charcoal'],
  'cholecalciferol potency': ['cholecalciferol'],
  'folic acid as dfe': ['folic acid'],
  'tacrolimus anhydrous': ['tacrolimus'],
  'mycophenolate mofetil': ['mycophenolate mofetil'],
  'sodium phosphate': ['sodium phosphate, monobasic'],
  'potassium phosphate': ['monopotassium phosphate'],
  'dipotassium phosphate': ['monopotassium phosphate'],
  'magnesium glycinate': ['magnesium glycinate'],
  'ferrous gluconate': ['ferrous gluconate'],
  'iron gluconate': ['ferrous gluconate'],
  'iron fumarate': ['ferrous fumarate'],
  'ferrous fumarate': ['ferrous fumarate'],
};

const QUALIFIERS = ['topical', 'ophthalmic', 'nasal'];

// Trailing plant-part / preparation words on herbal actives
// ('chamomile extract', 'ginger oil', 'papaya leaf extract' ...).
const BOTANICAL_PART_RE = /\s+(?:(?:dry|liquid|fluid|soft|root|leaf|flower|seed|fruit|bark|stem|aerial|whole)\s+)*(?:extract|ext|ex|oil|powder|root|roots|leaf|leaves|flower|flowers|seed|seeds|fruit|fruits|bark|tincture|oleoresin|buds?|berries|herb|sprouts?)$/;

function normalizeRaw(raw) {
  let s = String(raw || '').toLowerCase();
  try {
    if (s.normalize) s = s.normalize('NFKC');
  } catch {}
  s = s
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g, ' ')
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/_/g, ' ')
    .replace(/\bi\.\s*u\.?(?![a-z])/g, 'iu')
    .replace(/(^|\s)([a-z])\s+(\d+)\b(?!\s*(?:mcg|mmg|mg|grams?|gm|g|ml|l|%|meq|mmol|cfu|iu|units?|u|su)(?![a-z]))/g, '$1$2$3')
    .replace(/\.(?=\s|$)/g, ' , ')
    .replace(/\s+/g, ' ')
    .trim();
  // dots inside words/abbreviations act as separators (vit.e -> vit , e), but decimals stay intact
  s = s.replace(/(^|[^\d])\.(?=[^\d]|$)/g, '$1 , ');
  return s.replace(/\s+/g, ' ').trim();
}

const DOSE_RE = /(^|[^a-z0-9])\d+(?:[.,]\d+)?(?:\s*[*x\u00d7]\s*\d+(?:[.,]\d+)?)*\s*(?:mcg|mmg|mg|grams?|gm|g|ml|l|%|meq|mmol|cfu|iu|units?|u|su)(?![a-z])/g;

function cleanPiece(piece) {
  let s = String(piece || '');
  s = s.replace(DOSE_RE, '$1 ');
  s = s.replace(/[\u00d7*]/g, ' ');
  s = s.replace(/\bas\s+dfe\b/g, ' ');
  s = s.replace(/^\s*\d+(?:[.,]\d+)?(?:\s*[x]\s*\d+(?:[.,]\d+)?)*\s+/, '');
  s = s.replace(/\bdfe\b/g, ' ');
  s = s.replace(/^[\s,.;:/\\|&+=\-]+|[\s,.;:/\\|&+=\-]+$/g, '');
  s = s.replace(/^as\s+/, '');
  return s.replace(/\s+/g, ' ').trim();
}

function splitTop(text) {
  // Treat strength expressions (e.g. 500 mg, 400 mcg) as separators too, so
  // 'vit d 20 mg dha' yields 'vit d' and 'dha' instead of a merged name.
  text = String(text || '').replace(DOSE_RE, ' , ');
  // split separators outside parentheses first
  const out = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    let sep = false;
    if (depth === 0) {
      if ('+,;/&|=:'.includes(ch)) sep = true;
      else if (ch === '-' && (text[i - 1] === ' ' || i === 0) && (text[i + 1] === ' ' || i === text.length - 1)) sep = true;
    }
    if (sep) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  // split on words 'and'
  const res = [];
  for (const p of out) {
    const parts = p.split(/\band\b/gi);
    for (const x of parts) if (x.trim()) res.push(x.trim());
  }
  return res;
}

function pushUnique(arr, seen, value) {
  const v = String(value || '').replace(/\s+/g, ' ').trim();
  if (v.length < 1 || v.length > 90) return;
  if (!seen.has(v)) {
    seen.add(v);
    arr.push(v);
  }
}

function addSynonyms(arr, seen, value) {
  const keys = [value];
  const spaced = value.replace(/\s*-\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (spaced !== value) keys.push(spaced);
  const tight = value.replace(/\s+/g, '');
  if (tight !== value) keys.push(tight);
  for (const k of keys) {
    const syns = SYNONYMS[k];
    if (syns) for (const s of syns) pushUnique(arr, seen, s);
  }
}

// Base forms for a raw piece: cleaned, parentheses outer/inner/no-bracket, hyphen sub-pieces.
function pieceForms(piece) {
  const forms = [];
  const seen = new Set();
  const push = (v) => {
    const c = cleanPiece(v);
    if (!c) return;
    if (!seen.has(c)) {
      seen.add(c);
      forms.push(c);
    }
  };
  const cleaned = cleanPiece(piece);
  if (!cleaned) return { primary: [], hyphen: [] };
  push(cleaned);
  if (/[()[\]]/.test(cleaned)) {
    push(cleaned.replace(/[()[\]]+/g, ' '));
    push(cleaned.replace(/\([^)]*\)?/g, ' '));
    for (const m of cleaned.matchAll(/\(([^)]*)\)?/g)) {
      const inner = m[1];
      if (inner) {
        push(inner);
        for (const sub of splitTop(inner)) push(sub);
      }
    }
  }
  const hyphen = [];
  if (cleaned.includes('-')) {
    // skip 1-letter sub-pieces ('d-panthenol' must not become 'd' -> vitamin D)
    const parts = cleaned.split('-').map((x) => cleanPiece(x)).filter((x) => x.length >= 2);
    if (parts.length > 1) for (const p of parts) if (p !== cleaned) hyphen.push(p);
  }
  return { primary: forms, hyphen: [...new Set(hyphen)] };
}

function expandBaseVariants(base, out, seen) {
  const add = (x) => {
    const v = String(x || '').trim();
    if (v.length >= 2 && v.length <= 90) pushUnique(out, seen, v);
  };
  add(base);
  addSynonyms(out, seen, base);
  // compact form (sometimes misspelled with spaces removed)
  add(base.replace(/[\s_-]+/g, ''));
  // spelling variants
  let alt = base;
  if (/sulph|oestr|aluminium|haem|colecalc/.test(alt)) {
    alt = alt
      .replace(/sulph/g, 'sulf')
      .replace(/oestr/g, 'est')
      .replace(/aluminium/g, 'aluminum')
      .replace(/haem/g, 'hem')
      .replace(/colecalc/g, 'cholecalc');
    add(alt);
    addSynonyms(out, seen, alt);
    add(alt.replace(/[\s_-]+/g, ''));
  }
  // salt / ester / form suffix stripping (on base and spelling alt)
  for (const seed of alt !== base ? [base, alt] : [base]) {
    let tokens = seed.split(' ').filter(Boolean);
    let guard = 0;
    while (tokens.length > 1 && guard++ < 5) {
      const phrase = tokens.length >= 3 ? tokens.slice(-2).join(' ') : '';
      let next = null;
      if (phrase && SALT_PHRASES.has(phrase)) next = tokens.slice(0, -2);
      else if (SALT_SUFFIXES.has(tokens[tokens.length - 1])) next = tokens.slice(0, -1);
      if (!next || !next.length) break;
      tokens = next;
      const stripped = tokens.join(' ');
      if (stripped.length < 3) break;
      add(stripped);
      addSynonyms(out, seen, stripped);
      add(stripped.replace(/[\s_-]+/g, ''));
      if (/sulph|oestr|aluminium|haem/.test(stripped)) {
        const sa = stripped.replace(/sulph/g, 'sulf').replace(/oestr/g, 'est').replace(/aluminium/g, 'aluminum').replace(/haem/g, 'hem');
        add(sa);
        addSynonyms(out, seen, sa);
      }
      if (tokens[tokens.length - 1] === 'l' && tokens.length > 1) tokens = tokens.slice(0, -1);
    }
  }
  // herbal preparations -> base plant name ('chamomile extract' -> chamomile)
  if (/[a-z]/.test(base)) {
    let s = base;
    for (let i = 0; i < 3; i++) {
      const next = s.replace(BOTANICAL_PART_RE, '').replace(/\s+/g, ' ').trim();
      if (next === s || next.length < 4) break;
      s = next;
      add(s);
      addSynonyms(out, seen, s);
    }
  }
}

function buildInteractionCandidates(rawTexts, limit = 400) {
  const primary = [];
  const pSeen = new Set();
  const secondary = [];
  const sSeen = new Set(); // primary names are added below before secondary expansion
  const allBases = [];
  const baseSeen = new Set();

  for (const raw of rawTexts) {
    const text = normalizeRaw(raw);
    if (!text) continue;
    const top = splitTop(text);
    // if whole text has no separators top is [text]; also keep whole raw text as a base when short
    if (!top.length) continue;
    for (const piece of top) {
      const { primary: forms, hyphen } = pieceForms(piece);
      for (const f of forms.concat(hyphen)) {
        if (!baseSeen.has(f) && f.length <= 90) {
          baseSeen.add(f);
          allBases.push(f);
        }
        if (f.length >= 1) pushUnique(primary, pSeen, f);
        addSynonyms(primary, pSeen, f);
        // plain mineral actives ('calcium', 'zinc') -> representative salt
        const mineral = PLAIN_MINERALS[f];
        if (mineral) for (const m of mineral) pushUnique(primary, pSeen, m);
      }
    }
  }
  for (const c of primary) sSeen.add(c);
  // secondary variants
  for (const base of allBases) expandBaseVariants(base, secondary, sSeen);
  const out = [...primary];
  for (const c of secondary) if (!pSeen.has(c)) out.push(c);
  // route qualifiers, only for DDInter qualifier-only bases
  for (const c of out.slice()) {
    if (out.length >= limit) break;
    if (!ROUTE_QUALIFIER_BASES.has(c)) continue;
    for (const q of QUALIFIERS) {
      const n = `${c} (${q})`;
      if (out.length >= limit) break;
      if (!out.includes(n)) out.push(n);
    }
  }
  return out.slice(0, limit);
}

async function handleGetInteractions(request, DB, mainDB) {
    if (!DB) return errorResponse('Database not configured', 500);

    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1') || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '50') || 50));
    const search = url.searchParams.get('search') || '';
    const medId = url.searchParams.get('med_id'); // Support precise relational lookup
    const offset = (page - 1) * limit;

    // Severity rank: the previous ORDER BY severity DESC sorted alphabetically
    // (Minor < Moderate < Major), showing the weakest interactions first.
    const ORDER_BY_SEVERITY = `CASE LOWER(COALESCE(di.severity,'')) WHEN 'contraindicated' THEN 0 WHEN 'major' THEN 1 WHEN 'moderate' THEN 2 WHEN 'minor' THEN 3 ELSE 4 END, di.id`;

    try {
        if (medId) {
            // med_ingredients and drugs.active live in the MAIN database while
            // drug_interactions lives in INTERACTIONS_DB. The medicine's raw
            // ingredient names (DwaPrices spellings, salts, strengths) are
            // normalized into candidate DDInter ingredient names, then matched
            // against the (huge) drug_interactions table through its
            // idx_di_ing1 / idx_di_ing2 indexes via json_each().
            const sourceDB = mainDB || DB;
            const [miResult, drugResult] = await Promise.all([
                sourceDB.prepare(
                    'SELECT ingredient FROM med_ingredients WHERE med_id = ?'
                ).bind(medId).all(),
                sourceDB.prepare(
                    `SELECT active FROM drugs WHERE id = ? AND ${VISIBLE_DRUGS_SQL}`
                ).bind(medId).first()
            ]);

            const raws = (miResult.results || [])
                .map((r) => r.ingredient)
                .filter(Boolean);
            const active = drugResult && drugResult.active
                && !INVALID_ACTIVE_RE.test(String(drugResult.active).trim())
                ? String(drugResult.active).trim()
                : '';
            if (active) raws.push(active);

            const candidates = buildInteractionCandidates(raws, 400);
            if (!candidates.length) {
                return jsonResponse({
                    data: [],
                    pagination: { page, limit, total: 0, totalPages: 0 }
                }, 200, 21600);
            }

            const candidatesJson = JSON.stringify(candidates);
            const where = `(di.ingredient1 IN (SELECT value FROM json_each(?)) OR di.ingredient2 IN (SELECT value FROM json_each(?)))`;

            // One query with a window count instead of a data + COUNT pair:
            // it halves the D1 row reads (free-tier daily limit) because the
            // severity sort already has to collect every matched row.
            const dataResult = await DB.prepare(
                `SELECT di.*, COUNT(*) OVER () AS total_count FROM drug_interactions di WHERE ${where} ORDER BY ${ORDER_BY_SEVERITY} LIMIT ? OFFSET ?`
            ).bind(candidatesJson, candidatesJson, limit, offset).all();

            const rows = dataResult.results || [];
            let total = rows.length ? rows[0].total_count || 0 : 0;
            if (!rows.length && offset > 0) {
                // Page beyond the end: recover the real total with one count.
                const countResult = await DB.prepare(
                    `SELECT COUNT(*) as total FROM drug_interactions di WHERE ${where}`
                ).bind(candidatesJson, candidatesJson).first();
                total = countResult?.total || 0;
            }

            const data = rows.map((row) => {
                const { total_count, ...interaction } = row;
                return interaction;
            });
            return jsonResponse({
                data,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages: Math.ceil(total / limit)
                }
            }, 200, 21600);
        }

        let query = 'SELECT di.* FROM drug_interactions di';
        let countQuery = 'SELECT COUNT(DISTINCT di.id) as total FROM drug_interactions di';
        const params = [];

        if (search) {
            const whereClause = ' WHERE (di.ingredient1 LIKE ? OR di.ingredient2 LIKE ?)';
            query += whereClause;
            countQuery += whereClause;
            const searchParam = `%${search}%`;
            params.push(searchParam, searchParam);
        }

        query += ` ORDER BY ${ORDER_BY_SEVERITY} LIMIT ? OFFSET ?`;
        // params for countQuery are the same as query (minus limit/offset)
        const countParams = [...params];

        params.push(limit, offset);

        const [dataResult, countResult] = await Promise.all([
            DB.prepare(query).bind(...params).all(),
            DB.prepare(countQuery).bind(...countParams).first()
        ]);
        const total = countResult?.total || 0;

        return jsonResponse({
            data: dataResult.results || [],
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        }, 200, search ? 0 : 21600);
    } catch (error) {
        console.error('Get interactions error:', error);
        return errorResponse('Failed to fetch interactions', 500);
    }
}

async function handleCreateInteraction(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const data = await request.json();

        const query = `
            INSERT INTO drug_interactions 
            (ingredient1, ingredient2, severity, effect, recommendation, 
             arabic_effect, arabic_recommendation, management_text, mechanism_text, 
             risk_level, source, type) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        const result = await DB.prepare(query).bind(
            data.ingredient1,
            data.ingredient2,
            data.severity,
            data.effect,
            data.recommendation,
            data.arabic_effect || null,
            data.arabic_recommendation || null,
            data.management_text || null,
            data.mechanism_text || null,
            data.risk_level || null,
            data.source || 'Manual',
            data.type || 'pharmacodynamic'
        ).run();

        return jsonResponse({
            data: {
                id: result.meta.last_row_id,
                ...data
            }
        }, 201);
    } catch (error) {
        console.error('Create interaction error:', error);
        return errorResponse('Failed to create interaction', 500);
    }
}

async function handleUpdateInteraction(id, request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const data = await request.json();

        const query = `
            UPDATE drug_interactions 
            SET ingredient1 = ?, ingredient2 = ?, severity = ?, effect = ?, recommendation = ?,
                arabic_effect = ?, arabic_recommendation = ?, management_text = ?, 
                mechanism_text = ?, risk_level = ?, source = ?, type = ?
            WHERE id = ?
        `;

        const result = await DB.prepare(query).bind(
            data.ingredient1,
            data.ingredient2,
            data.severity,
            data.effect,
            data.recommendation,
            data.arabic_effect || null,
            data.arabic_recommendation || null,
            data.management_text || null,
            data.mechanism_text || null,
            data.risk_level || null,
            data.source || 'Manual',
            data.type || 'pharmacodynamic',
            id
        ).run();

        if (result.meta.changes === 0) {
            return errorResponse('Interaction not found', 404);
        }

        return jsonResponse({ data: { id: parseInt(id), ...data } });
    } catch (error) {
        console.error('Update interaction error:', error);
        return errorResponse('Failed to update interaction', 500);
    }
}

async function handleDeleteInteraction(id, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const result = await DB.prepare('DELETE FROM drug_interactions WHERE id = ?').bind(id).run();

        if (result.meta.changes === 0) {
            return errorResponse('Interaction not found', 404);
        }

        return jsonResponse({ message: 'Interaction deleted successfully' });
    } catch (error) {
        console.error('Delete interaction error:', error);
        return errorResponse('Failed to delete interaction', 500);
    }
}

async function handleGetNotifications(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    const url = new URL(request.url);
    const limit = parseInt(url.searchParams.get('limit') || '50');

    try {
        const query = `
            SELECT * FROM notifications
            ORDER BY sent_at DESC
            LIMIT ?
        `;

        const result = await DB.prepare(query).bind(limit).all();

        return jsonResponse({
            data: result.results || []
        });
    } catch (error) {
        console.error('Get notifications error:', error);
        return errorResponse('Failed to fetch notifications', 500);
    }
}

async function handleSendNotification(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const data = await request.json();

        if (!data.title || !data.message) {
            return errorResponse('Title and message are required', 400);
        }

        const query = `
            INSERT INTO notifications (title, message, type, target_audience, metadata)
            VALUES (?, ?, ?, ?, ?)
        `;

        const result = await DB.prepare(query).bind(
            data.title,
            data.message,
            data.type || 'info',
            data.target_audience || 'all',
            data.metadata ? JSON.stringify(data.metadata) : null
        ).run();

        return jsonResponse({
            data: {
                id: result.meta.last_row_id,
                ...data,
                sent_at: new Date().toISOString()
            }
        }, 201);
    } catch (error) {
        console.error('Send notification error:', error);
        return errorResponse('Failed to send notification', 500);
    }
}

async function handleDeleteNotification(id, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const result = await DB.prepare('DELETE FROM notifications WHERE id = ?').bind(id).run();

        if (result.meta.changes === 0) {
            return errorResponse('Notification not found', 404);
        }

        return jsonResponse({ message: 'Notification deleted successfully' });
    } catch (error) {
        console.error('Delete notification error:', error);
        return errorResponse('Failed to delete notification', 500);
    }
}

// ========== BULK UPDATE HANDLER (GitHub Actions) ==========
async function handleUpdate(request, env) {
    const { DB } = env;
    if (!DB) return errorResponse('Database not configured', 500);

    // Verify API Key
    const authHeader = request.headers.get('Authorization');
    const expectedKey = env.API_KEY || env.UPDATE_API_KEY;

    if (!authHeader || authHeader !== `Bearer ${expectedKey}`) {
        return errorResponse('Unauthorized', 401);
    }

    try {
        const drugs = await request.json();

        if (!Array.isArray(drugs)) {
            return errorResponse('Expected an array of drugs', 400);
        }

        let inserted = 0;
        let updated = 0;
        let errors = 0;

        for (const drug of drugs) {
            try {
                const tradeName = drug.trade_name || drug.tradeName;
                if (!tradeName) {
                    errors++;
                    continue;
                }

                // Upsert: Insert or Update
                const existing = await DB.prepare(
                    'SELECT * FROM drugs WHERE trade_name = ?'
                ).bind(tradeName).first();

                if (existing) {
                    // Smart Update: Check if ANY field has changed
                    const input = {
                        arabic_name: drug.arabic_name || drug.arabicName || existing.arabic_name,
                        company: drug.company || existing.company,
                        price: drug.price !== undefined ? drug.price : existing.price,
                        old_price: drug.old_price || existing.old_price,
                        active: drug.active || existing.active,
                        category: drug.category || existing.category,
                        dosage_form: drug.dosage_form || drug.dosageForm || existing.dosage_form,
                        concentration: drug.concentration || existing.concentration,
                        unit: drug.unit || existing.unit,
                        last_price_update: drug.last_price_update || existing.last_price_update
                    };

                    const priceChanged = input.price !== existing.price;
                    const hasChanges =
                        input.arabic_name !== existing.arabic_name ||
                        input.company !== existing.company ||
                        priceChanged ||
                        input.active !== existing.active ||
                        input.category !== existing.category ||
                        input.dosage_form !== existing.dosage_form ||
                        input.concentration !== existing.concentration ||
                        input.unit !== existing.unit;

                    // If price changed, update last_price_update to today
                    if (priceChanged) {
                        const today = new Date().toISOString().split('T')[0];
                        input.last_price_update = today;
                    }

                    if (!hasChanges) {
                        continue; // Skip update if no changes
                    }

                    // Update
                    await DB.prepare(`
                        UPDATE drugs SET 
                            arabic_name = ?,
                            company = ?,
                            price = ?,
                            old_price = ?,
                            active = ?,
                            category = ?,
                            dosage_form = ?,
                            concentration = ?,
                            unit = ?,
                            last_price_update = ?,
                            updated_at = unixepoch('now')
                        WHERE id = ?
                    `).bind(
                        input.arabic_name,
                        input.company,
                        input.price,
                        input.old_price,
                        input.active,
                        input.category,
                        input.dosage_form,
                        input.concentration,
                        input.unit,
                        input.last_price_update,
                        existing.id
                    ).run();
                    updated++;
                } else {
                    // Insert
                    await DB.prepare(`
                        INSERT INTO drugs (
                            trade_name, arabic_name, company, price, active,
                            category, dosage_form, concentration, unit, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, unixepoch('now'))
                    `).bind(
                        tradeName,
                        drug.arabic_name || drug.arabicName || null,
                        drug.company || null,
                        drug.price || null,
                        drug.active || null,
                        drug.category || null,
                        drug.dosage_form || drug.dosageForm || null,
                        drug.concentration || null,
                        drug.unit || null
                    ).run();
                    inserted++;
                }
            } catch (drugError) {
                console.error('Error processing drug:', drug.trade_name || drug.tradeName, drugError);
                errors++;
            }
        }

        return jsonResponse({
            message: 'Update completed',
            stats: {
                total: drugs.length,
                inserted,
                updated,
                errors
            }
        });
    } catch (error) {
        console.error('Update error:', error);
        return errorResponse(error.message, 500);
    }
}
// ============================================
// SUBSCRIPTION HANDLERS (Essential Only)
// ============================================

async function handleGetUserSubscription(userId, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const subscription = await DB.prepare(`
            SELECT * FROM subscriptions 
            WHERE user_id = ? AND status = 'active'
            ORDER BY created_at DESC LIMIT 1
        `).bind(userId).first();

        return jsonResponse({ subscription });
    } catch (error) {
        console.error('Get subscription error:', error);
        return errorResponse('Failed to fetch subscription', 500);
    }
}

async function handleVerifySubscription(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const data = await request.json();
        const { user_id, transaction_id, platform, tier, purchase_token, starts_at, expires_at, price } = data;

        if (!user_id || !transaction_id || !platform || !tier) {
            return errorResponse('Missing required fields', 400);
        }

        const existing = await DB.prepare(
            'SELECT id FROM subscriptions WHERE transaction_id = ?'
        ).bind(transaction_id).first();

        if (existing) {
            return jsonResponse({ subscription: existing, message: 'Subscription already exists' });
        }

        const result = await DB.prepare(`
            INSERT INTO subscriptions (
                user_id, tier, platform, transaction_id, purchase_token,
                starts_at, expires_at, status, price, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, unixepoch('now'), unixepoch('now'))
        `).bind(
            user_id, tier, platform, transaction_id, purchase_token || '',
            starts_at, expires_at, price || 0
        ).run();

        const subscription = await DB.prepare('SELECT * FROM subscriptions WHERE id = ?')
            .bind(result.meta.last_row_id).first();

        return jsonResponse({ subscription }, 201);
    } catch (error) {
        console.error('Verify subscription error:', error);
        return errorResponse('Failed to verify subscription', 500);
    }
}

async function handleCancelSubscription(id, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const result = await DB.prepare(`
            UPDATE subscriptions 
            SET status = 'canceled', auto_renew = 0, updated_at = unixepoch('now')
            WHERE id = ?
        `).bind(id).run();

        if (result.meta.changes === 0) {
            return errorResponse('Subscription not found', 404);
        }

        return jsonResponse({ message: 'Subscription canceled successfully' });
    } catch (error) {
        console.error('Cancel subscription error:', error);
        return errorResponse('Failed to cancel subscription', 500);
    }
}

async function handleAdminGetSubscriptions(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page') || '1');
    const limit = parseInt(url.searchParams.get('limit') || '50');
    const status = url.searchParams.get('status') || '';
    const offset = (page - 1) * limit;

    try {
        let query = 'SELECT * FROM subscriptions';
        let countQuery = 'SELECT COUNT(*) as total FROM subscriptions';
        const params = [];

        if (status) {
            query += ' WHERE status = ?';
            countQuery += ' WHERE status = ?';
            params.push(status);
        }

        query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
        params.push(limit, offset);

        const [dataResult, countResult] = await Promise.all([
            DB.prepare(query).bind(...params).all(),
            DB.prepare(countQuery).bind(...(status ? [status] : [])).first()
        ]);

        return jsonResponse({
            data: dataResult.results || [],
            pagination: {
                page,
                limit,
                total: countResult.total || 0,
                totalPages: Math.ceil((countResult.total || 0) / limit)
            }
        });
    } catch (error) {
        console.error('Admin get subscriptions error:', error);
        return errorResponse('Failed to fetch subscriptions', 500);
    }
}

async function handleAdminGrantPremium(userId, request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    try {
        const data = await request.json();
        const expiresAt = data.expires_at || Math.floor(Date.now() / 1000) + (30 * 24 * 60 * 60);

        const result = await DB.prepare(`
            INSERT INTO subscriptions (
                user_id, tier, platform, starts_at, expires_at, status, created_at, updated_at
            ) VALUES (?, 'premium', 'admin', unixepoch('now'), ?, 'active', unixepoch('now'), unixepoch('now'))
        `).bind(userId, expiresAt).run();

        const subscription = await DB.prepare('SELECT * FROM subscriptions WHERE id = ?')
            .bind(result.meta.last_row_id).first();

        return jsonResponse({ subscription }, 201);
    } catch (error) {
        console.error('Grant premium error:', error);
        return errorResponse('Failed to grant premium', 500);
    }
}

async function handleGetFeedback(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        let results = [];
        try {
            const query = await DB.prepare('SELECT * FROM feedback ORDER BY created_at DESC LIMIT 100').all();
            results = query.results || [];
        } catch (e) {
            try {
                const query = await DB.prepare('SELECT * FROM user_feedback ORDER BY created_at DESC LIMIT 100').all();
                results = query.results || [];
            } catch (err) {
                // Table doesn't exist yet, return empty list
                return jsonResponse({ data: [] });
            }
        }
        return jsonResponse({ data: results });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleUpdateFeedback(id, request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();
        const status = data.status || 'resolved';
        
        let table = 'feedback';
        try {
            await DB.prepare('SELECT id FROM feedback LIMIT 1').first();
        } catch (e) {
            table = 'user_feedback';
        }
        
        await DB.prepare(`UPDATE ${table} SET status = ?, updated_at = unixepoch('now') WHERE id = ?`)
            .bind(status, id)
            .run();
            
        return jsonResponse({ message: 'Feedback updated successfully' });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleGetUserNotifications(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);

    const url = new URL(request.url);
    const limit = parseInt(url.searchParams.get('limit') || '20');
    // Optional: Filter by 'since' timestamp to get only new ones
    const since = url.searchParams.get('since');

    try {
        let query = `
            SELECT * FROM notifications
            WHERE target_audience IN ('all', 'public')
        `;
        const params = [];

        if (since) {
            query += ' AND sent_at > ?';
            params.push(since);
        }

        query += ' ORDER BY sent_at DESC LIMIT ?';
        params.push(limit);

        const result = await DB.prepare(query).bind(...params).all();

        return jsonResponse({
            data: result.results || []
        });
    } catch (error) {
        console.error('Get user notifications error:', error);
        return errorResponse('Failed to fetch notifications', 500);
    }
}

// ============================================
// MONETIZATION HANDLERS (Sponsored & IAP)
// ============================================

async function handleGetSponsoredDrugs(DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const { results } = await DB.prepare('SELECT * FROM sponsored_drugs ORDER BY priority DESC').all();
        // Map fields for frontend compatibility
        const mapped = (results || []).map(row => ({
            ...row,
            active: row.active === 1,
            expires_at: row.expires_at ? new Date(row.expires_at * 1000).toISOString() : null
        }));
        return jsonResponse({ data: mapped });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleGetPublicSponsoredDrugs(DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const { results } = await DB.prepare(`
            SELECT * FROM sponsored_drugs 
            WHERE active = 1 AND (expires_at IS NULL OR expires_at > unixepoch('now'))
            ORDER BY priority DESC
        `).all();
        // Map fields for frontend/mobile compatibility
        const mapped = (results || []).map(row => ({
            ...row,
            active: row.active === 1,
            expires_at: row.expires_at ? new Date(row.expires_at * 1000).toISOString() : null
        }));
        return jsonResponse({ data: mapped });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleCreateSponsoredDrug(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();
        
        let drugName = data.drug_name;
        if (!drugName && data.drug_id) {
            const drugResult = await DB.prepare('SELECT trade_name FROM drugs WHERE id = ?').bind(data.drug_id).first();
            if (drugResult) {
                drugName = drugResult.trade_name;
            } else {
                drugName = 'Drug #' + data.drug_id;
            }
        }

        const priority = parseInt(data.priority || '1');
        const active = (data.active === true || data.active === 1 || data.status === 'active') ? 1 : 0;
        
        let expiresAt = null;
        if (data.ends_at) {
            expiresAt = Math.floor(new Date(data.ends_at).getTime() / 1000);
        } else if (data.expires_at) {
            expiresAt = Math.floor(new Date(data.expires_at).getTime() / 1000);
        }

        const result = await DB.prepare(`
            INSERT INTO sponsored_drugs (drug_id, drug_name, priority, active, expires_at)
            VALUES (?, ?, ?, ?, ?)
        `).bind(
            data.drug_id,
            drugName,
            priority,
            active,
            expiresAt
        ).run();
        return jsonResponse({ data: { id: result.meta.last_row_id, ...data } }, 201);
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleUpdateSponsoredDrug(id, request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();
        
        let drugName = data.drug_name;
        if (!drugName && data.drug_id) {
            const drugResult = await DB.prepare('SELECT trade_name FROM drugs WHERE id = ?').bind(data.drug_id).first();
            if (drugResult) {
                drugName = drugResult.trade_name;
            }
        }

        const priority = parseInt(data.priority || '1');
        const active = (data.active === true || data.active === 1 || data.status === 'active') ? 1 : 0;
        
        let expiresAt = null;
        if (data.expires_at) {
            const parsed = new Date(data.expires_at);
            if (!isNaN(parsed.getTime())) {
                expiresAt = Math.floor(parsed.getTime() / 1000);
            } else {
                expiresAt = parseInt(data.expires_at);
            }
        }

        await DB.prepare(`
            UPDATE sponsored_drugs SET 
                drug_id = ?, drug_name = ?, priority = ?, active = ?, expires_at = ?, updated_at = unixepoch('now')
            WHERE id = ?
        `).bind(
            data.drug_id, drugName, priority, active, expiresAt, id
        ).run();
        return jsonResponse({ data: { id: parseInt(id), ...data } });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleDeleteSponsoredDrug(id, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        await DB.prepare('DELETE FROM sponsored_drugs WHERE id = ?').bind(id).run();
        return jsonResponse({ message: 'Sponsored drug deleted' });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleGetIapProducts(DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const { results } = await DB.prepare('SELECT * FROM iap_products ORDER BY price ASC').all();
        return jsonResponse({ data: results || [] });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleCreateIapProduct(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();
        const result = await DB.prepare(`
            INSERT INTO iap_products (product_id, tier, name, description, price, currency, duration_days, status, permissions)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
            data.product_id, data.tier, data.name, data.description,
            data.price, data.currency || 'EGP', data.duration_days, data.status || 'active',
            data.permissions ? JSON.stringify(data.permissions) : '{}'
        ).run();
        return jsonResponse({ data: { id: result.meta.last_row_id, ...data } }, 201);
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleUpdateIapProduct(id, request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();
        await DB.prepare(`
            UPDATE iap_products SET 
                product_id = ?, tier = ?, name = ?, description = ?, 
                price = ?, currency = ?, duration_days = ?, status = ?, permissions = ?
            WHERE id = ?
        `).bind(
            data.product_id, data.tier, data.name, data.description,
            data.price, data.currency, data.duration_days, data.status,
            data.permissions ? JSON.stringify(data.permissions) : '{}', id
        ).run();
        return jsonResponse({ data: { id: parseInt(id), ...data } });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleDeleteIapProduct(id, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        await DB.prepare('DELETE FROM iap_products WHERE id = ?').bind(id).run();
        return jsonResponse({ message: 'IAP product deleted' });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

// ============================================
// USER & SUBSCRIPTION ADMIN HANDLERS
// ============================================

async function handleAdminGetUsers(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        // Mocking user data until users table is fully implemented if missing
        // Checking if users table exists
        const tableCheck = await DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").first();
        if (!tableCheck) {
            // Return dummy data to keep UI functional
            return jsonResponse({
                data: [
                    { id: '1', name: 'Dr. Ahmed Lotfy', email: 'lotfy@mediswitch.com', status: 'active', tier: 'premium', created_at: Date.now() - 86400000 * 30 },
                    { id: '2', name: 'Pharmacist Sarah', email: 'sarah@mediswitch.com', status: 'active', tier: 'free', created_at: Date.now() - 86400000 * 15 }
                ]
            });
        }
        const { results } = await DB.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 100').all();
        return jsonResponse({ data: results || [] });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleAdminUpdateUser(id, request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();
        await DB.prepare('UPDATE users SET status = ? WHERE id = ?').bind(data.status, id).run();
        return jsonResponse({ message: 'User updated' });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleAdminUpdateSubscription(id, request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const data = await request.json();
        await DB.prepare('UPDATE subscriptions SET status = ? WHERE id = ?').bind(data.status, id).run();
        return jsonResponse({ message: 'Subscription updated' });
    } catch (e) {
        return errorResponse(e.message, 500);
    }
}

async function handleGetMissedSearches(DB) {
    if (!DB) return jsonResponse({ data: [] });
    try {
        const tableCheck = await DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='missed_searches'").first();
        if (!tableCheck) {
            return jsonResponse({ data: [] });
        }
        const { results } = await DB.prepare('SELECT * FROM missed_searches ORDER BY hit_count DESC LIMIT 100').all();
        return jsonResponse({ data: results || [] });
    } catch (e) {
        console.error('Missed searches error:', e);
        return jsonResponse({ data: [] }); // Return empty instead of 500 for non-critical analytics
    }
}

async function handleSyncFoodInteractions(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    const url = new URL(request.url);
    const since = parseInt(url.searchParams.get('since')) || 0;
    const limit = parseInt(url.searchParams.get('limit')) || 0;
    const offset = parseInt(url.searchParams.get('offset')) || 0;

    try {
        let query = 'SELECT * FROM food_interactions';
        const params = [];
        if (since > 0) {
            query += " WHERE created_at > ?";
            params.push(since);
        }
        query += ' ORDER BY id';
        if (limit > 0) {
            query += ' LIMIT ? OFFSET ?';
            params.push(limit, offset);
        }

        const { results } = await DB.prepare(query).bind(...params).all();

        let countQuery = 'SELECT COUNT(*) as total FROM food_interactions';
        const countParams = [];
        if (since > 0) {
            countQuery += " WHERE created_at > ?";
            countParams.push(since);
        }
        const countResult = await DB.prepare(countQuery).bind(...countParams).first();

        return jsonResponse({
            data: results || [],
            total: countResult.total || 0,
            currentTimestamp: Math.floor(Date.now() / 1000)
        });

    } catch (e) {
        console.error('Sync food interactions error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleSyncDiseaseInteractions(request, DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    const url = new URL(request.url);
    const since = parseInt(url.searchParams.get('since')) || 0;
    const limit = parseInt(url.searchParams.get('limit')) || 0;
    const offset = parseInt(url.searchParams.get('offset')) || 0;

    try {
        let query = 'SELECT * FROM disease_interactions';
        const params = [];
        if (since > 0) {
            query += " WHERE created_at > ?";
            params.push(since);
        }
        query += ' ORDER BY id';
        if (limit > 0) {
            query += ' LIMIT ? OFFSET ?';
            params.push(limit, offset);
        }

        const { results } = await DB.prepare(query).bind(...params).all();

        let countQuery = 'SELECT COUNT(*) as total FROM disease_interactions';
        const countParams = [];
        if (since > 0) {
            countQuery += " WHERE created_at > ?";
            countParams.push(since);
        }
        const countResult = await DB.prepare(countQuery).bind(...countParams).first();

        return jsonResponse({
            data: results || [],
            total: countResult.total || 0,
            currentTimestamp: Math.floor(Date.now() / 1000)
        });

    } catch (e) {
        console.error('Sync disease interactions error:', e);
        return errorResponse(e.message, 500);
    }
}

// ==========================================
// Public Web (SEO) Read API
// ==========================================
const WEB_DRUG_FIELDS = "id, trade_name, arabic_name, active, category, company, price, old_price, last_price_update, unit, barcode, visits, concentration, dosage_form, dosage_form_ar, description, has_drug_interaction, has_food_interaction, has_disease_interaction";

// List payload for cards (the fields the app's ModernDrugCard renders).
const WEB_LIST_FIELDS = "id, trade_name, arabic_name, active, company, price, old_price, last_price_update, dosage_form, dosage_form_ar, has_drug_interaction, has_food_interaction, has_disease_interaction, category, visits";

function webJson(data, cacheSeconds) {
    return new Response(JSON.stringify({ success: true, data, timestamp: new Date().toISOString() }), {
        status: 200,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...corsHeaders,
            'Cache-Control': `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}`,
        },
    });
}

async function handleWebDrug(DB, path) {
    if (!DB) return errorResponse('Database not configured', 500);
    const id = path.split('/').pop();
    if (!/^\d+$/.test(id)) return errorResponse('Invalid id', 400);
    try {
        const drug = await DB.prepare(
            `SELECT ${WEB_DRUG_FIELDS} FROM drugs WHERE id = ? AND ${VISIBLE_DRUGS_SQL}`
        ).bind(id).first();
        if (!drug) return errorResponse('Drug not found', 404);
        let alternatives = [];
        if (drug.active) {
            const alt = await DB.prepare(
                `SELECT ${WEB_LIST_FIELDS} FROM drugs WHERE active = ? AND id != ? AND ${VISIBLE_DRUGS_SQL} ORDER BY visits DESC LIMIT 12`
            ).bind(drug.active, id).all();
            alternatives = alt.results || [];
        }
        return webJson({ drug, alternatives }, 21600);
    } catch (e) {
        console.error('Web drug error:', e);
        return errorResponse(e.message, 500);
    }
}

async function readWebCache(DB) {
    try {
        const row = await DB.prepare(
            "SELECT value FROM app_config WHERE key = 'web_cache'"
        ).first();
        if (!row || !row.value) return null;
        const data = JSON.parse(row.value);
        return data && typeof data === 'object' ? data : null;
    } catch (e) {
        return null;
    }
}

function cachedCategories(cache) {
    const counts = (cache && cache.category_counts) || {};
    const totals = {};
    for (const [category, count] of Object.entries(counts)) {
        const id = mapCategoryToSpecialty(category || '');
        totals[id] = (totals[id] || 0) + (Number(count) || 0);
    }
    return Object.entries(totals)
        .filter(([id]) => id !== 'general' && SPECIALTY_BY_ID[id])
        .map(([id, count]) => ({ ...SPECIALTY_BY_ID[id], count }))
        .sort((a, b) => b.count - a.count);
}

function buildCategoryFilter(categoryId, column = 'category') {
    const keywords = CATEGORY_KEYWORDS[categoryId];
    if (!keywords || !keywords.length) return null;
    const clauses = [];
    const params = [];
    for (const kw of keywords) {
        clauses.push(`${column} LIKE ?`);
        params.push(`%${kw}%`);
    }
    return { sql: `(${clauses.join(' OR ')})`, params };
}

// FTS5 string literal: wrap in double quotes, doubling any embedded quote.
function ftsPhrase(value) {
    return `"${String(value).replace(/"/g, '""')}"`;
}

async function liveWebStats(DB) {
    const row = await DB.prepare(
        `SELECT (SELECT COUNT(*) FROM drugs WHERE last_price_update IN (strftime('%Y-%m-%d','now'), strftime('%d/%m/%Y','now')) AND ${VISIBLE_DRUGS_SQL}) AS today_updates, (SELECT COUNT(*) FROM drugs WHERE ${VISIBLE_DRUGS_SQL}) AS total_drugs`
    ).first();
    return {
        today_updates: row?.today_updates || 0,
        total_drugs: row?.total_drugs || 0,
    };
}

async function liveWebRecent(DB, limit) {
    const res = await DB.prepare(
        `SELECT ${WEB_LIST_FIELDS} FROM drugs WHERE last_price_update != '' AND ${VISIBLE_DRUGS_SQL} ORDER BY last_price_update DESC, id DESC LIMIT ?`
    ).bind(limit).all();
    return res.results || [];
}

async function liveWebCategories(DB) {
    const res = await DB.prepare(
        `SELECT category, COUNT(*) AS n FROM drugs WHERE category != '' AND ${VISIBLE_DRUGS_SQL} GROUP BY category`
    ).all();
    const totals = {};
    for (const row of res.results || []) {
        const id = mapCategoryToSpecialty(row.category || '');
        totals[id] = (totals[id] || 0) + (row.n || 0);
    }
    return Object.entries(totals)
        .filter(([id]) => id !== 'general' && SPECIALTY_BY_ID[id])
        .map(([id, count]) => ({ ...SPECIALTY_BY_ID[id], count }))
        .sort((a, b) => b.count - a.count);
}

function buildHomePayload(cache, fallbackParts = {}) {
    const stats = cache?.stats || {};
    const recent = Array.isArray(cache?.recent) ? cache.recent.slice(0, 12) : fallbackParts.recent || [];
    const categories = cache?.category_counts
        ? cachedCategories(cache)
        : fallbackParts.categories || [];
    return {
        today_updates: Number(stats.today_updates ?? fallbackParts.today_updates ?? 0),
        total_drugs: Number(stats.total_drugs ?? fallbackParts.total_drugs ?? 0),
        recent,
        categories,
        high_risk: WEB_HIGH_RISK,
        food_interactions: WEB_FOOD_INTERACTIONS,
        last_update: cache?.generated_at || null,
    };
}

// One request -> one app_config row read for the whole home page.
async function handleWebHome(DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const cache = await readWebCache(DB);
        if (cache && cache.stats && cache.category_counts) {
            return webJson(buildHomePayload(cache), 900);
        }
        // Cold cache (first run after deploy): compute once from live tables.
        const [stats, recent, categories] = await Promise.all([
            liveWebStats(DB),
            liveWebRecent(DB, 12),
            liveWebCategories(DB),
        ]);
        return webJson(
            buildHomePayload(null, {
                today_updates: stats.today_updates,
                total_drugs: stats.total_drugs,
                recent,
                categories,
            }),
            300
        );
    } catch (e) {
        console.error('Web home error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleWebSearch(DB, url) {
    if (!DB) return errorResponse('Database not configured', 500);
    const q = (url.searchParams.get('q') || '').trim();
    const category = (url.searchParams.get('category') || '').trim();
    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(50, parseInt(url.searchParams.get('limit')) || 20);
    if (!q && !category) return webJson({ results: [], total: 0, page, limit, has_more: false }, 300);
    const offset = (page - 1) * limit;
    // Same wildcard neutralisation as the old LIKE query, then collapse spaces.
    const qClean = q.replace(/[%_]/g, ' ').replace(/\s+/g, ' ').trim();
    try {
        const conditions = [];
        const params = [];
        let categoryTotal = null;
        let fromSql = 'FROM drugs d';
        if (category) {
            // Map the specialty to exact category strings from the cached
            // distinct list, then let the category index do the filtering.
            const cache = await readWebCache(DB);
            const allCategories = Object.keys(cache?.category_counts || {});
            const matched = allCategories.filter(
                (value) => mapCategoryToSpecialty(value) === category
            );
            if (matched.length) {
                // Categories come from our own cached category_counts, but embed
                // them as escaped literals: some specialties match hundreds of
                // category strings, which blows D1's 100-bound-parameter limit.
                const categoryList = matched
                    .map((value) => `'${String(value).replace(/'/g, "''")}'`)
                    .join(',');
                conditions.push(`d.category IN (${categoryList})`);
                if (!qClean && cache?.category_counts) {
                    categoryTotal = matched.reduce(
                        (sum, value) => sum + (Number(cache.category_counts[value]) || 0),
                        0
                    );
                }
            } else {
                const filter = buildCategoryFilter(category, 'd.category');
                if (!filter) return webJson({ results: [], total: 0, page, limit, has_more: false }, 300);
                conditions.push(filter.sql);
                params.push(...filter.params);
            }
        }
        if (qClean) {
            // Index-driven search (one row read per matching drug, not 34k/query):
            //  * >= 3 chars -> trigram FTS5 substring match (same semantics as LIKE %q%)
            //  * 1-2 chars  -> unicode61 token-prefix match on trade / Arabic names
            if (qClean.length >= 3) {
                fromSql = 'FROM drugs_fts JOIN drugs d ON d.id = drugs_fts.rowid';
                conditions.push('drugs_fts MATCH ?');
                params.push(ftsPhrase(qClean));
            } else {
                fromSql = 'FROM drugs_fts_prefix JOIN drugs d ON d.id = drugs_fts_prefix.rowid';
                conditions.push('drugs_fts_prefix MATCH ?');
                params.push(`{trade_name arabic_name} : ${ftsPhrase(qClean)}*`);
            }
        }
        const where = conditions.length
            ? ` WHERE ${VISIBLE_DRUGS_D_SQL} AND ${conditions.join(' AND ')}`
            : ` WHERE ${VISIBLE_DRUGS_D_SQL}`;
        // Fetch limit+1 rows instead of running a second COUNT(*) scan.
        const listFields = WEB_LIST_FIELDS.split(',').map((field) => `d.${field.trim()}`).join(', ');
        const res = await DB.prepare(
            `SELECT ${listFields} ${fromSql}${where} ORDER BY d.visits DESC LIMIT ? OFFSET ?`
        ).bind(...params, limit + 1, offset).all();
        const rows = res.results || [];
        const hasMore = rows.length > limit;
        const results = hasMore ? rows.slice(0, limit) : rows;
        return webJson({
            results,
            total: categoryTotal,
            page,
            limit,
            has_more: hasMore,
        }, 3600);
    } catch (e) {
        console.error('Web search error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleWebRecent(DB, url) {
    if (!DB) return errorResponse('Database not configured', 500);
    const limit = Math.min(50, parseInt(url.searchParams.get('limit')) || 12);
    try {
        const cache = await readWebCache(DB);
        if (cache && Array.isArray(cache.recent)) {
            return webJson(cache.recent.slice(0, limit), 3600);
        }
        return webJson(await liveWebRecent(DB, limit), 3600);
    } catch (e) {
        console.error('Web recent error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleWebPopular(DB, url) {
    if (!DB) return errorResponse('Database not configured', 500);
    const limit = Math.min(50, parseInt(url.searchParams.get('limit')) || 12);
    try {
        const res = await DB.prepare(
            `SELECT ${WEB_LIST_FIELDS} FROM drugs WHERE ${VISIBLE_DRUGS_SQL} ORDER BY visits DESC LIMIT ?`
        ).bind(limit).all();
        return webJson(res.results || [], 21600);
    } catch (e) {
        console.error('Web popular error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleWebSitemapIds(DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const res = await DB.prepare(
            `SELECT id, last_price_update FROM drugs WHERE ${VISIBLE_DRUGS_SQL} ORDER BY id`
        ).all();
        return webJson(res.results || [], 86400);
    } catch (e) {
        console.error('Web sitemap ids error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleWebCategories(DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const cache = await readWebCache(DB);
        if (cache && cache.category_counts) {
            return webJson(cachedCategories(cache), 21600);
        }
        return webJson(await liveWebCategories(DB), 21600);
    } catch (e) {
        console.error('Web categories error:', e);
        return errorResponse(e.message, 500);
    }
}

// ==========================================
// Crawlable drug directory (A-Z / 0-9 / other)
// ==========================================
// Every visible drug must have at least one internal link, otherwise search
// engines treat the 27k+ /drug/<id> pages as orphans. The directory pages
// below are plain server-rendered listings linked from the site footer.
const DIRECTORY_PAGE_SIZE = 48;
const DIRECTORY_LETTER_KEYS = [
    '0-9',
    ...'abcdefghijklmnopqrstuvwxyz'.split(''),
    'other',
];

function directoryLetterRange(letter) {
    const key = String(letter || '').trim().toLowerCase();
    if (key === '0-9') {
        return { key, sql: "trade_name >= '0' AND trade_name < ':'", params: [] };
    }
    if (key === 'other') {
        return { key, sql: "trade_name GLOB '[^A-Za-z0-9]*'", params: [] };
    }
    if (/^[a-z]$/.test(key)) {
        const upper = key.toUpperCase();
        const nextUpper = String.fromCharCode(upper.charCodeAt(0) + 1);
        const nextLower = String.fromCharCode(key.charCodeAt(0) + 1);
        return {
            key,
            sql: '((trade_name >= ? AND trade_name < ?) OR (trade_name >= ? AND trade_name < ?))',
            params: [upper, nextUpper, key, nextLower],
        };
    }
    return null;
}

function directoryLetterKey(firstChar) {
    const ch = String(firstChar || '');
    if (!ch) return 'other';
    if (ch >= '0' && ch <= '9') return '0-9';
    if (/^[A-Za-z]$/.test(ch)) return ch.toLowerCase();
    return 'other';
}

function directoryLetterList(counts) {
    const merged = {};
    for (const key of DIRECTORY_LETTER_KEYS) {
        const value = Number(counts && counts[key]) || 0;
        if (value > 0) merged[key] = value;
    }
    return {
        letters: DIRECTORY_LETTER_KEYS
            .filter((key) => merged[key] > 0)
            .map((key) => ({ key, count: merged[key] })),
        total: Object.values(merged).reduce((sum, value) => sum + value, 0),
    };
}

async function liveDirectoryLetterCounts(DB) {
    const res = await DB.prepare(
        `SELECT UPPER(SUBSTR(trade_name, 1, 1)) AS l, COUNT(*) AS n FROM drugs WHERE ${VISIBLE_DRUGS_SQL} GROUP BY l`
    ).all();
    const counts = {};
    for (const row of res.results || []) {
        const key = directoryLetterKey(row.l);
        counts[key] = (counts[key] || 0) + (Number(row.n) || 0);
    }
    return counts;
}

async function handleWebDirectory(DB, url) {
    if (!DB) return errorResponse('Database not configured', 500);
    const letter = (url.searchParams.get('letter') || '').trim();
    try {
        if (!letter) {
            // Prefer the precomputed counts written by the daily sync; fall
            // back to a one-off indexed grouping query on cold caches.
            const cache = await readWebCache(DB);
            let counts = cache && cache.letter_counts && typeof cache.letter_counts === 'object'
                ? cache.letter_counts
                : null;
            if (!counts) counts = await liveDirectoryLetterCounts(DB);
            const payload = directoryLetterList(counts);
            return webJson(payload, 21600);
        }
        const range = directoryLetterRange(letter);
        if (!range) return errorResponse('Invalid letter', 400);
        const page = Math.max(1, parseInt(url.searchParams.get('page'), 10) || 1);
        const limit = Math.min(
            60,
            Math.max(1, parseInt(url.searchParams.get('limit'), 10) || DIRECTORY_PAGE_SIZE)
        );
        const offset = (page - 1) * limit;
        if (range.key === 'other') {
            // GLOB with a negated character class can't use the trade_name
            // index, so it scans the whole drugs table (~34k rows) per cache
            // miss. The daily sync stores the complete "other" list in
            // web_cache; serve it from there while that list is complete.
            const cache = await readWebCache(DB);
            const cachedOther = cache && Array.isArray(cache.other_drugs) ? cache.other_drugs : null;
            const cachedCount = cache && cache.letter_counts ? Number(cache.letter_counts.other) || 0 : 0;
            if (cachedOther && cachedOther.length === cachedCount) {
                const total = cachedOther.length;
                const totalPages = Math.max(1, Math.ceil(total / limit));
                return webJson(
                    {
                        letter: range.key,
                        page,
                        limit,
                        total,
                        total_pages: totalPages,
                        drugs: cachedOther.slice(offset, offset + limit),
                    },
                    21600
                );
            }
        }
        const where = `${VISIBLE_DRUGS_SQL} AND ${range.sql}`;
        const [countRes, rowsRes] = await DB.batch([
            DB.prepare(`SELECT COUNT(*) AS total FROM drugs WHERE ${where}`).bind(...range.params),
            DB.prepare(
                `SELECT ${WEB_LIST_FIELDS} FROM drugs WHERE ${where} ORDER BY trade_name ASC, id ASC LIMIT ? OFFSET ?`
            ).bind(...range.params, limit, offset),
        ]);
        const total = Number(countRes?.results?.[0]?.total) || 0;
        const drugs = rowsRes?.results || [];
        const totalPages = Math.max(1, Math.ceil(total / limit));
        return webJson(
            {
                letter: range.key,
                page,
                limit,
                total,
                total_pages: totalPages,
                drugs,
            },
            21600
        );
    } catch (e) {
        console.error('Web directory error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleWebHighRisk(DB, url) {
    const limit = Math.min(30, parseInt(url.searchParams.get('limit')) || 10);
    return webJson(WEB_HIGH_RISK.slice(0, limit), 86400);
}

async function handleWebFoodInteractions(DB, url) {
    const limit = Math.min(30, parseInt(url.searchParams.get('limit')) || 10);
    return webJson(WEB_FOOD_INTERACTIONS.slice(0, limit), 86400);
}

// ==========================================
// Public Blog (migrated from the old Sanity blog)
// ==========================================
const WEB_BLOG_LIST_FIELDS = "slug, title, category, article_type, excerpt, image_url, image_alt, published_at, source";

function parseJsonArray(value) {
    try {
        const parsed = JSON.parse(value || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function escapeLikePattern(term) {
    return `%${String(term).replace(/[\\%_]/g, '\\$&')}%`;
}

async function blogCategories(DB) {
    const res = await DB.prepare(
        "SELECT category, COUNT(*) AS count FROM blog_articles WHERE category != '' GROUP BY category ORDER BY count DESC, category ASC"
    ).all();
    return (res.results || []).map((row) => ({
        name: row.category,
        count: Number(row.count) || 0,
    }));
}

async function handleWebBlogList(DB, url) {
    if (!DB) return errorResponse('Database not configured', 500);
    const q = (url.searchParams.get('q') || '').trim().replace(/\s+/g, ' ');
    const category = (url.searchParams.get('category') || '').trim();
    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(48, Math.max(1, parseInt(url.searchParams.get('limit')) || 12));
    const offset = (page - 1) * limit;
    try {
        const conditions = [];
        const params = [];
        if (category) {
            conditions.push('category = ?');
            params.push(category);
        }
        if (q) {
            conditions.push(
                "(title LIKE ? ESCAPE '\\' OR excerpt LIKE ? ESCAPE '\\' OR content_text LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\')"
            );
            const like = escapeLikePattern(q);
            params.push(like, like, like, like);
        }
        const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
        const [countRow, rowsRes, categories] = await Promise.all([
            DB.prepare(`SELECT COUNT(*) AS total FROM blog_articles${where}`).bind(...params).first(),
            DB.prepare(
                `SELECT ${WEB_BLOG_LIST_FIELDS} FROM blog_articles${where} ORDER BY published_at DESC, slug ASC LIMIT ? OFFSET ?`
            ).bind(...params, limit + 1, offset).all(),
            blogCategories(DB),
        ]);
        const rows = rowsRes.results || [];
        const hasMore = rows.length > limit;
        return webJson({
            articles: hasMore ? rows.slice(0, limit) : rows,
            total: Number(countRow?.total) || 0,
            page,
            limit,
            has_more: hasMore,
            categories,
        }, 1800);
    } catch (e) {
        console.error('Web blog list error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleWebBlogArticle(DB, path) {
    if (!DB) return errorResponse('Database not configured', 500);
    let slug = path.slice('/api/web/blog/'.length);
    try {
        slug = decodeURIComponent(slug);
    } catch (e) {
        return errorResponse('Article not found', 404);
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        return errorResponse('Article not found', 404);
    }
    try {
        const row = await DB.prepare('SELECT * FROM blog_articles WHERE slug = ?').bind(slug).first();
        if (!row) return errorResponse('Article not found', 404);
        const article = {
            ...row,
            seo_keywords: parseJsonArray(row.seo_keywords),
            external_links: parseJsonArray(row.external_links),
        };
        let related = [];
        if (row.category) {
            const res = await DB.prepare(
                `SELECT ${WEB_BLOG_LIST_FIELDS} FROM blog_articles WHERE category = ? AND slug != ? ORDER BY published_at DESC, slug ASC LIMIT 3`
            ).bind(row.category, slug).all();
            related = res.results || [];
        }
        if (related.length < 3) {
            const exclude = [slug, ...related.map((item) => item.slug)];
            const placeholders = exclude.map(() => '?').join(', ');
            const res = await DB.prepare(
                `SELECT ${WEB_BLOG_LIST_FIELDS} FROM blog_articles WHERE slug NOT IN (${placeholders}) ORDER BY published_at DESC, slug ASC LIMIT ?`
            ).bind(...exclude, 3 - related.length).all();
            related = related.concat(res.results || []);
        }
        return webJson({ article, related }, 21600);
    } catch (e) {
        console.error('Web blog article error:', e);
        return errorResponse(e.message, 500);
    }
}

const WEB_FAQ_LIST_FIELDS = "faq_id, question, answer_html, answer_text, category, updated_at";

async function faqCategories(DB) {
    const res = await DB.prepare(
        "SELECT category, COUNT(*) AS count FROM faqs WHERE category != '' GROUP BY category ORDER BY count DESC, category ASC"
    ).all();
    return (res.results || []).map((row) => ({
        name: row.category,
        count: Number(row.count) || 0,
    }));
}

async function handleWebFaqs(DB, url) {
    if (!DB) return errorResponse('Database not configured', 500);
    const q = (url.searchParams.get('q') || '').trim().replace(/\s+/g, ' ');
    const category = (url.searchParams.get('category') || '').trim();
    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;
    try {
        const conditions = [];
        const params = [];
        if (category) {
            conditions.push('category = ?');
            params.push(category);
        }
        if (q) {
            conditions.push(
                "(question LIKE ? ESCAPE '\\' OR answer_text LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\')"
            );
            const like = escapeLikePattern(q);
            params.push(like, like, like);
        }
        const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
        const [countRow, rowsRes, categories] = await Promise.all([
            DB.prepare(`SELECT COUNT(*) AS total FROM faqs${where}`).bind(...params).first(),
            DB.prepare(
                `SELECT ${WEB_FAQ_LIST_FIELDS} FROM faqs${where} ORDER BY category ASC, faq_id ASC LIMIT ? OFFSET ?`
            ).bind(...params, limit + 1, offset).all(),
            faqCategories(DB),
        ]);
        const rows = rowsRes.results || [];
        const hasMore = rows.length > limit;
        return webJson({
            faqs: hasMore ? rows.slice(0, limit) : rows,
            total: Number(countRow?.total) || 0,
            page,
            limit,
            has_more: hasMore,
            categories,
        }, 3600);
    } catch (e) {
        console.error('Web FAQ list error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleWebFaqArticle(DB, path) {
    if (!DB) return errorResponse('Database not configured', 500);
    let faqId = path.slice('/api/web/faq/'.length);
    try {
        faqId = decodeURIComponent(faqId);
    } catch (e) {
        return errorResponse('Question not found', 404);
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(faqId)) {
        return errorResponse('Question not found', 404);
    }
    try {
        const faq = await DB.prepare(
            `SELECT ${WEB_FAQ_LIST_FIELDS} FROM faqs WHERE faq_id = ?`
        ).bind(faqId).first();
        if (!faq) return errorResponse('Question not found', 404);
        let related = [];
        if (faq.category) {
            const res = await DB.prepare(
                `SELECT ${WEB_FAQ_LIST_FIELDS} FROM faqs WHERE category = ? AND faq_id != ? ORDER BY faq_id ASC LIMIT 6`
            ).bind(faq.category, faqId).all();
            related = res.results || [];
        }
        return webJson({ faq, related }, 21600);
    } catch (e) {
        console.error('Web FAQ article error:', e);
        return errorResponse(e.message, 500);
    }
}

async function handleWebStats(DB) {
    if (!DB) return errorResponse('Database not configured', 500);
    try {
        const cache = await readWebCache(DB);
        if (cache && cache.stats) {
            return webJson({
                today_updates: cache.stats.today_updates || 0,
                total_drugs: cache.stats.total_drugs || 0,
                last_update: cache.generated_at || null,
            }, 1800);
        }
        const live = await liveWebStats(DB);
        return webJson(live, 1800);
    } catch (e) {
        console.error('Web stats error:', e);
        return errorResponse(e.message, 500);
    }
}
