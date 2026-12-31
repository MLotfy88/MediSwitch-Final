/**
 * MediSwitch — Multi-provider ad control plane.
 *
 * Source of truth for every ad decision lives in D1:
 *   ad_settings     global / per-surface switches + test mode
 *   ad_providers    provider accounts (AdMob, AppLovin, AdSense, Yandex RTB,
 *                   Custom Script/HTML) with credentials
 *   ad_placements   one row per real ad anchor / format, with provider,
 *                   unit IDs, schedule, device targeting, frequency caps and
 *                   per-format display options.
 *
 * The public endpoints (`/api/ads/public`) expose only enabled providers and
 * non-private client identifiers. The admin endpoints (`/api/admin/ads/*`)
 * are gated by ADMIN_API_KEY in worker.js. Every mutation mirrors the derived
 * legacy keys back into `app_config` so older app builds (which still call
 * `/api/config`) keep working while new builds consume the rich config.
 */

export const AD_PROVIDER_CATALOG = [
  {
    slug: "admob",
    name: "Google AdMob",
    surface: "app",
    status: "integrated",
    formats: ["banner", "interstitial", "rewarded"],
    platforms: ["android", "ios"],
    docsUrl: "https://apps.admob.com/",
    description:
      "Official Google Mobile Ads SDK (google_mobile_ads). Supports banners, interstitials and rewarded ads with official Google test units when test mode is on.",
    fields: [
      { key: "app_id_android", label: "Android App ID", type: "text", placeholder: "ca-app-pub-xxxxxxxx~yyyyyyyy" },
      { key: "app_id_ios", label: "iOS App ID", type: "text", placeholder: "ca-app-pub-xxxxxxxx~yyyyyyyy" },
    ],
    optionFields: {},
  },
  {
    slug: "applovin",
    name: "AppLovin MAX",
    surface: "app",
    status: "integrated",
    formats: ["banner", "interstitial", "rewarded"],
    platforms: ["android", "ios"],
    docsUrl: "https://dash.applovin.com/",
    description:
      "AppLovin MAX SDK (applovin_max Flutter plugin). Enter the SDK key from AppLovin Dashboard → Account → General → Keys; ad unit IDs are set per placement. Test ads appear on devices registered in 'Test device ad IDs' (read the device GAID/IDFA from AppLovin verbose logs).",
    fields: [
      { key: "sdk_key", label: "SDK Key", type: "text", required: true, placeholder: "AppLovin SDK key" },
      {
        key: "test_device_ids",
        label: "Test device ad IDs (comma separated)",
        type: "textarea",
        default: "",
        testOnly: true,
        placeholder: "GAID-1, GAID-2",
        help: "Sent to the app only while test mode is active; registered with AppLovin MAX to serve test ads on those devices.",
      },
    ],
    optionFields: {},
  },
  {
    slug: "adsense",
    name: "Google AdSense",
    surface: "web",
    status: "integrated",
    formats: ["auto", "banner"],
    platforms: ["web"],
    docsUrl: "https://adsense.google.com/",
    description:
      "Google AdSense. The 'auto' format loads the AdSense Auto ads script; 'banner' renders manual <ins class=\"adsbygoogle\"> display units in page slots using the placement's Web unit ID (data-ad-slot).",
    fields: [
      { key: "client_id", label: "Publisher client ID", type: "text", required: true, placeholder: "ca-pub-0000000000000000" },
    ],
    optionFields: {
      banner: [
        {
          key: "adFormat",
          label: "AdSense format (data-ad-format)",
          type: "select",
          default: "auto",
          options: [
            { value: "auto", label: "Auto (responsive)" },
            { value: "fluid", label: "Fluid (in-feed / in-article)" },
            { value: "rectangle", label: "Rectangle" },
            { value: "horizontal", label: "Horizontal" },
            { value: "vertical", label: "Vertical" },
          ],
        },
        { key: "fullWidthResponsive", label: "Full-width responsive", type: "switch", default: true },
        { key: "layoutKey", label: "Layout key (data-ad-layout-key, optional)", type: "text", default: "" },
        { key: "layout", label: "Layout (data-ad-layout, optional)", type: "text", default: "" },
      ],
    },
  },
  {
    slug: "yandex_rtb",
    name: "Yandex RTB",
    surface: "web",
    status: "integrated",
    formats: ["banner"],
    platforms: ["web"],
    docsUrl: "https://partner.yandex.ru/",
    description:
      "Yandex Ads RTB blocks. Put the block ID (R-A-xxxxxx-x) in the placement's Web unit ID; the loader script is injected automatically.",
    fields: [
      {
        key: "loader_url",
        label: "Loader script URL",
        type: "text",
        default: "https://yandex.ru/ads/system/context.js",
      },
    ],
    optionFields: {
      banner: [{ key: "async", label: "Async render", type: "switch", default: true }],
    },
  },
  {
    slug: "clickadilla",
    name: "ClickAdilla",
    surface: "web",
    status: "integrated",
    formats: ["auto", "banner"],
    platforms: ["web"],
    docsUrl: "https://publishers.clickadilla.com/",
    riskNote:
      "ClickAdilla's demand is dominated by adult, dating, gambling, crypto and nutra offers, and its publisher tools are popunder / in-page-push first. On a medical reference site that mix can hurt user trust, SEO quality signals and any future AdSense re-approval. Recommended use: display-zone code only, never popunder/push, and keep it OFF while AdSense is under review or active on the site.",
    description:
      "ClickAdilla publisher network (one-tag script or per-zone code). Paste the tag or zone code generated in the ClickAdilla publisher dashboard. Formats and creatives are chosen on ClickAdilla's side per zone, so the site can only place the snippet, not filter individual ads.",
    fields: [
      { key: "site_id", label: "ClickAdilla site / publisher ID (reference only)", type: "text", default: "", placeholder: "e.g. 123456" },
      {
        key: "global_tag",
        label: "One-tag / global script code",
        type: "textarea",
        default: "",
        placeholder: "<script>…</script>",
        help: "Pasted exactly as generated by ClickAdilla. Loaded once on pages where an active 'auto' placement is enabled.",
      },
    ],
    optionFields: {
      auto: [
        {
          key: "autoCode",
          label: "Extra global snippet for this placement (optional)",
          type: "textarea",
          default: "",
        },
      ],
      banner: [
        {
          key: "slotCode",
          label: "Zone / banner code",
          type: "textarea",
          default: "",
          help: "HTML/JS for this zone from the ClickAdilla dashboard; scripts are executed inside the slot when the placement is active.",
        },
      ],
    },
  },
  {
    slug: "custom",
    name: "Custom Script / HTML",
    surface: "web",
    status: "integrated",
    formats: ["auto", "banner"],
    platforms: ["web"],
    docsUrl: "",
    description:
      "Any other web network (Monetag, Adsterra, PropellerAds, Ezoic snippets, etc.). Library URL is loaded once; global setup code runs when the provider has an active 'auto' placement; each banner placement renders its own HTML/JS code.",
    fields: [
      { key: "library_url", label: "Library script URL (optional, loaded once)", type: "text", default: "" },
      {
        key: "head_code",
        label: "Global setup code (optional, injected once)",
        type: "textarea",
        default: "",
        help: "HTML/JS executed once on pages where an active 'auto' placement is rendered.",
      },
    ],
    optionFields: {
      auto: [
        {
          key: "customHtml",
          label: "Global snippet for this placement (optional)",
          type: "textarea",
          default: "",
        },
      ],
      banner: [
        {
          key: "customHtml",
          label: "Ad HTML/JS code",
          type: "textarea",
          default: "",
          help: "Inserted inside the slot when the placement is active. <script> tags are executed.",
        },
      ],
    },
  },
];

const BASE_PLACEMENT_OPTIONS = {
  "app:banner": [
    {
      key: "adSize",
      label: "Ad size",
      type: "select",
      default: "banner",
      options: [
        { value: "banner", label: "Banner 320×50" },
        { value: "largeBanner", label: "Large banner 320×100" },
        { value: "mediumRectangle", label: "Medium rectangle 300×250" },
        { value: "adaptive", label: "Adaptive banner" },
      ],
    },
    { key: "marginTop", label: "Top margin (dp)", type: "number", default: 0, min: 0, max: 60 },
    { key: "marginBottom", label: "Bottom margin (dp)", type: "number", default: 0, min: 0, max: 60 },
  ],
  "app:interstitial": [],
  "app:rewarded": [],
  "web:auto": [
    { key: "deferSeconds", label: "Delay after config load (seconds)", type: "number", default: 0, min: 0, max: 60 },
  ],
  "web:banner": [
    {
      key: "align",
      label: "Horizontal alignment",
      type: "select",
      default: "center",
      options: [
        { value: "start", label: "Start" },
        { value: "center", label: "Center" },
        { value: "end", label: "End" },
        { value: "stretch", label: "Stretch" },
      ],
    },
    { key: "maxWidth", label: "Max width (px, 0 = none)", type: "number", default: 0, min: 0, max: 2000 },
    { key: "minHeight", label: "Reserved min height (px, 0 = none)", type: "number", default: 0, min: 0, max: 1000 },
    { key: "marginTop", label: "Top margin (px)", type: "number", default: 0, min: 0, max: 200 },
    { key: "marginBottom", label: "Bottom margin (px)", type: "number", default: 0, min: 0, max: 200 },
    { key: "lazyLoad", label: "Lazy load when scrolled into view", type: "switch", default: true },
    { key: "lazyOffset", label: "Lazy load root margin (px)", type: "number", default: 200, min: 0, max: 2000 },
    { key: "closeable", label: "Show close (×) button", type: "switch", default: false },
    { key: "showLabel", label: "Show 'Ad' label", type: "switch", default: false },
    { key: "labelText", label: "Label text", type: "text", default: "إعلان" },
  ],
};

const AD_FORMATS = {
  app: [
    { id: "banner", label: "Banner", description: "Inline banner anchored inside app screens" },
    { id: "interstitial", label: "Interstitial", description: "Full-screen ad shown between actions" },
    { id: "rewarded", label: "Rewarded", description: "User-initiated rewarded ad" },
  ],
  web: [
    { id: "auto", label: "Auto / Global", description: "Provider script chooses placements (Auto ads) or injects a global snippet" },
    { id: "banner", label: "Display slot", description: "Ad unit rendered inside a page slot" },
  ],
};

// Every placement that has a real anchor in the web pages or the mobile app.
// Placements are tied 1:1 to these inventory keys so the controls in the admin
// dashboard always map to something that actually renders.
const AD_INVENTORY = [
  { key: "app_home_top", surface: "app", format: "banner", name: "Home — top banner" },
  { key: "app_home_mid", surface: "app", format: "banner", name: "Home — middle banner" },
  { key: "app_home_bottom", surface: "app", format: "banner", name: "Home — bottom banner" },
  { key: "app_search_top", surface: "app", format: "banner", name: "Search — top banner" },
  { key: "app_search_bottom", surface: "app", format: "banner", name: "Search — bottom banner" },
  { key: "app_drug_details_top", surface: "app", format: "banner", name: "Drug details — top banner" },
  { key: "app_drug_details_bottom", surface: "app", format: "banner", name: "Drug details — bottom banner" },
  { key: "app_between_search_results", surface: "app", format: "banner", name: "Between search results" },
  { key: "app_between_alternatives", surface: "app", format: "banner", name: "Between alternatives" },
  { key: "app_other_bottom", surface: "app", format: "banner", name: "Other screens — bottom banner" },
  { key: "app_interstitial", surface: "app", format: "interstitial", name: "App interstitial" },
  { key: "app_rewarded", surface: "app", format: "rewarded", name: "App rewarded" },
  { key: "web_auto_ads", surface: "web", format: "auto", name: "Website Auto ads / global script" },
  { key: "web_home_top", surface: "web", format: "banner", name: "Home — top" },
  { key: "web_home_bottom", surface: "web", format: "banner", name: "Home — bottom" },
  { key: "web_drug_top", surface: "web", format: "banner", name: "Drug page — top" },
  { key: "web_drug_bottom", surface: "web", format: "banner", name: "Drug page — bottom" },
  { key: "web_search_top", surface: "web", format: "banner", name: "Search — top" },
  { key: "web_search_bottom", surface: "web", format: "banner", name: "Search — bottom" },
  { key: "web_blog_article", surface: "web", format: "banner", name: "Blog article — after content" },
  { key: "web_faq_article", surface: "web", format: "banner", name: "FAQ article — after content" },
  { key: "web_interactions_bottom", surface: "web", format: "banner", name: "Interactions — bottom" },
  { key: "web_calculator_bottom", surface: "web", format: "banner", name: "Calculator — bottom" },
];

const AD_LEGACY_PLACEMENT_KEYS = [
  "home_top",
  "home_mid",
  "home_bottom",
  "search_bottom",
  "drug_details_top",
  "drug_details_bottom",
  "between_search_results",
  "between_alternatives",
  "other_bottom",
];

const SETTING_KEYS = ["global_enabled", "app_enabled", "web_enabled", "test_ads_enabled"];
const DEFAULT_SETTINGS = {
  global_enabled: "true",
  app_enabled: "true",
  web_enabled: "true",
  test_ads_enabled: "false",
};
const SETTING_LABELS = {
  global_enabled: "Global master switch",
  app_enabled: "Mobile app ads",
  web_enabled: "Website ads",
  test_ads_enabled: "Force test / safe mode everywhere",
};

const DEFAULT_ADSENSE_CLIENT = "ca-pub-9205645408617227";
const DEVICE_TARGETS = ["all", "mobile", "desktop"];

// Catalog exposed to the admin dashboard (not the DB rows).
export function getAdsCatalog() {
  return {
    surfaces: [
      { id: "app", label: "Mobile App" },
      { id: "web", label: "Website" },
    ],
    formats: AD_FORMATS,
    basePlacementOptions: BASE_PLACEMENT_OPTIONS,
    settings: SETTING_KEYS.map((key) => ({
      key,
      label: SETTING_LABELS[key],
      default: DEFAULT_SETTINGS[key] === "true",
    })),
    deviceTargets: [
      { id: "all", label: "All devices" },
      { id: "mobile", label: "Mobile only" },
      { id: "desktop", label: "Desktop only" },
    ],
    providers: AD_PROVIDER_CATALOG,
    inventory: AD_INVENTORY,
    legacyPlacementKeys: AD_LEGACY_PLACEMENT_KEYS,
    webSlots: AD_INVENTORY.filter((p) => p.surface === "web" && p.format !== "auto").map((p) => ({
      key: p.key,
      label: p.name,
    })),
  };
}

// ==========================================
// Small helpers
// ==========================================
function catalogProvider(slug) {
  return AD_PROVIDER_CATALOG.find((p) => p.slug === slug) || null;
}

function catalogInventory(key) {
  return AD_INVENTORY.find((p) => p.key === key) || null;
}

function catalogFormats(surface, format) {
  return (AD_FORMATS[surface] || []).find((f) => f.id === format) || null;
}

function toBool(value) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value === null || value === undefined) return false;
  const s = String(value).trim().toLowerCase();
  return s === "true" || s === "1" || s === "on" || s === "yes";
}

function parseJson(text, fallback) {
  if (text && typeof text === "object") return text;
  try {
    const parsed = JSON.parse(text || "");
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function jsonText(value) {
  try {
    return JSON.stringify(value ?? {});
  } catch {
    return "{}";
  }
}

function cleanString(value, maxLen = 300) {
  if (value === null || value === undefined) return "";
  return String(value).trim().slice(0, maxLen);
}

function clampNumber(value, def, min = 0, max = 100000) {
  const n = Number(value);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function intOr(value, def, min = -1000, max = 1000) {
  const n = Number(value);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * True when the request carries the admin bearer token. The dedicated
 * ADMIN_API_KEY secret wins when configured; API_KEY / UPDATE_API_KEY (the
 * existing worker secrets) are accepted as fallbacks so a separate admin
 * secret is not mandatory.
 */
export function isAdminAuthorized(request, env) {
  const candidates = [env && env.ADMIN_API_KEY, env && env.API_KEY, env && env.UPDATE_API_KEY].filter(
    (v) => v !== undefined && v !== null && String(v).length > 0,
  );
  if (!candidates.length) return false;
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return false;
  const token = header.slice(7).trim();
  if (!token) return false;
  let ok = false;
  for (const expected of candidates) {
    if (safeEqual(token, String(expected))) ok = true;
  }
  return ok;
}

// ==========================================
// JSON validators
// ==========================================
function optionDefsFor(surface, format, providerSlug) {
  const base = BASE_PLACEMENT_OPTIONS[`${surface}:${format}`] || [];
  const prov = catalogProvider(providerSlug);
  const extra = (prov && prov.optionFields && prov.optionFields[format]) || [];
  const seen = new Set();
  const out = [];
  for (const def of [...base, ...extra]) {
    if (!def || !def.key || seen.has(def.key)) continue;
    seen.add(def.key);
    out.push(def);
  }
  return out;
}

function sanitizeOptions(surface, format, providerSlug, input) {
  const source = input && typeof input === "object" ? input : {};
  const out = {};
  for (const def of optionDefsFor(surface, format, providerSlug)) {
    const raw = Object.prototype.hasOwnProperty.call(source, def.key) ? source[def.key] : undefined;
    if (def.type === "switch") {
      out[def.key] = raw === undefined ? Boolean(def.default) : toBool(raw);
    } else if (def.type === "number") {
      out[def.key] = clampNumber(raw, Number(def.default) || 0, def.min ?? 0, def.max ?? 100000);
    } else if (def.type === "select") {
      const allowed = (def.options || []).map((o) => o.value);
      out[def.key] = allowed.includes(raw) ? raw : def.default;
    } else if (def.type === "textarea") {
      out[def.key] = raw === undefined || raw === null ? String(def.default || "") : String(raw).slice(0, 8000);
    } else {
      out[def.key] = raw === undefined || raw === null ? String(def.default || "") : String(raw).trim().slice(0, 500);
    }
  }
  return out;
}

function sanitizeSchedule(input) {
  const src = input && typeof input === "object" ? input : {};
  let days = Array.isArray(src.days)
    ? [...new Set(src.days.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
    : [];
  if (!days.length) days = [0, 1, 2, 3, 4, 5, 6];
  days.sort((a, b) => a - b);
  const hour = (v) => {
    if (v === "" || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 && n <= 23 ? Math.trunc(n) : null;
  };
  let startHour = hour(src.startHour);
  let endHour = hour(src.endHour);
  if (startHour === null || endHour === null) {
    startHour = null;
    endHour = null;
  }
  return {
    startAt: cleanString(src.startAt, 40),
    endAt: cleanString(src.endAt, 40),
    days,
    startHour,
    endHour,
  };
}

function sanitizeFrequency(input) {
  const src = input && typeof input === "object" ? input : {};
  return {
    everyN: clampNumber(src.everyN, 0, 0, 10000),
    perSession: clampNumber(src.perSession, 0, 0, 10000),
    minIntervalSec: clampNumber(src.minIntervalSec, 0, 0, 86400),
    maxPerPage: clampNumber(src.maxPerPage, 0, 0, 1000),
  };
}

// ==========================================
// Schema + lazy seed
// ==========================================
let adsSchemaReady = false;
let adsSeeded = false;

async function ensureAdsSchema(DB) {
  if (adsSchemaReady) return;
  await DB.batch([
    DB.prepare(`CREATE TABLE IF NOT EXISTS ad_providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      surface TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 0,
      test_mode INTEGER NOT NULL DEFAULT 0,
      priority INTEGER NOT NULL DEFAULT 0,
      credentials TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    )`),
    DB.prepare(`CREATE TABLE IF NOT EXISTS ad_placements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      placement_key TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      surface TEXT NOT NULL,
      format TEXT NOT NULL,
      provider_id INTEGER,
      unit_id_android TEXT NOT NULL DEFAULT '',
      unit_id_ios TEXT NOT NULL DEFAULT '',
      unit_id_web TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 0,
      test_mode INTEGER,
      device_targeting TEXT NOT NULL DEFAULT 'all',
      page_scope TEXT NOT NULL DEFAULT '',
      schedule_json TEXT NOT NULL DEFAULT '{}',
      frequency_json TEXT NOT NULL DEFAULT '{}',
      options_json TEXT NOT NULL DEFAULT '{}',
      priority INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    )`),
    DB.prepare(`CREATE TABLE IF NOT EXISTS ad_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    )`),
  ]);
  adsSchemaReady = true;
}

async function seedAdsIfNeeded(DB) {
  if (adsSeeded) return;
  const countRow = await DB.prepare("SELECT COUNT(*) AS c FROM ad_providers").first();
  if (Number(countRow && countRow.c) > 0) {
    adsSeeded = true;
    return;
  }

  const legacy = {};
  try {
    const { results } = await DB.prepare("SELECT key, value FROM app_config").all();
    for (const row of results || []) legacy[row.key] = row.value;
  } catch {
    return; // app_config not ready yet; try again next request
  }
  const lg = (key, def) => (legacy[key] === undefined || legacy[key] === null || legacy[key] === "" ? def : String(legacy[key]));
  const legacyBool = (key, def) => toBool(lg(key, def ? "true" : "false"));

  const master = legacyBool("ads_master_enabled", true);
  const testGlobal = legacyBool("test_ads_enabled", false);
  const adsenseEnabled = true;

  const settings = {
    global_enabled: master ? "true" : "false",
    app_enabled: "true",
    web_enabled: "true",
    test_ads_enabled: testGlobal ? "true" : "false",
  };

  const nowExpr = "unixepoch('now')";

  // Providers
  const admobCreds = sanitizeProviderCredentials("admob", {
    app_id_android: lg("admob_app_id_android", ""),
    app_id_ios: lg("admob_app_id_ios", ""),
  });
  const adsenseCreds = sanitizeProviderCredentials("adsense", {
    client_id: DEFAULT_ADSENSE_CLIENT,
  });

  const stmts = [];
  stmts.push(
    DB.prepare(
      `INSERT OR IGNORE INTO ad_providers (slug, name, surface, enabled, test_mode, priority, credentials, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ${nowExpr}, ${nowExpr})`,
    ).bind("admob", "Google AdMob", "app", master ? 1 : 0, 0, 10, jsonText(admobCreds)),
  );
  stmts.push(
    DB.prepare(
      `INSERT OR IGNORE INTO ad_providers (slug, name, surface, enabled, test_mode, priority, credentials, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ${nowExpr}, ${nowExpr})`,
    ).bind("adsense", "Google AdSense", "web", master && adsenseEnabled ? 1 : 0, 0, 10, jsonText(adsenseCreds)),
  );
  for (const key of SETTING_KEYS) {
    stmts.push(
      DB.prepare(`INSERT OR IGNORE INTO ad_settings (key, value, updated_at) VALUES (?, ?, ${nowExpr})`).bind(
        key,
        settings[key] || DEFAULT_SETTINGS[key],
      ),
    );
  }

  // Banner unit IDs (legacy app used one banner unit for every placement).
  const bannerAndroid = lg("banner_ad_unit_id_android", "");
  const bannerIos = lg("banner_ad_unit_id_ios", "");
  const bannerTest = legacyBool("banner_test_mode", false);
  const admobProviderIdExpr = "(SELECT id FROM ad_providers WHERE slug = 'admob')";
  const adsenseProviderIdExpr = "(SELECT id FROM ad_providers WHERE slug = 'adsense')";

  // The legacy app had a single banner unit shared by every placement; seed
  // each banner placement with it so existing builds keep working unchanged.
  const appBanners = AD_INVENTORY.filter((item) => item.surface === "app" && item.format === "banner");
  for (const item of appBanners) {
    const legacyKey = item.key === "app_search_top" ? "search_bottom" : item.key.replace(/^app_/, "");
    const defaultOn = !["app_between_search_results", "app_between_alternatives"].includes(item.key);
    const enabled = legacyBool(`ad_placement_${legacyKey}`, defaultOn);
    stmts.push(
      DB.prepare(
        `INSERT OR IGNORE INTO ad_placements
          (placement_key, name, surface, format, provider_id, unit_id_android, unit_id_ios, unit_id_web, enabled, test_mode,
           device_targeting, page_scope, schedule_json, frequency_json, options_json, priority, created_at, updated_at)
         VALUES (?, ?, 'app', 'banner', ${admobProviderIdExpr}, ?, ?, '', ?, ?, 'mobile', '', ?, ?, ?, 0, ${nowExpr}, ${nowExpr})`,
      ).bind(
        item.key,
        item.name,
        bannerAndroid,
        bannerIos,
        enabled ? 1 : 0,
        bannerTest ? 1 : null,
        jsonText(sanitizeSchedule({})),
        jsonText(sanitizeFrequency({})),
        jsonText(sanitizeOptions("app", "banner", "admob", {})),
      ),
    );
  }

  // Interstitial
  stmts.push(
    DB.prepare(
      `INSERT OR IGNORE INTO ad_placements
        (placement_key, name, surface, format, provider_id, unit_id_android, unit_id_ios, unit_id_web, enabled, test_mode,
         device_targeting, page_scope, schedule_json, frequency_json, options_json, priority, created_at, updated_at)
       VALUES ('app_interstitial', 'App interstitial', 'app', 'interstitial', ${admobProviderIdExpr}, ?, ?, '', ?, ?, 'mobile', '', ?, ?, '{}', 0, ${nowExpr}, ${nowExpr})`,
    ).bind(
      lg("interstitial_ad_unit_id_android", ""),
      lg("interstitial_ad_unit_id_ios", ""),
      legacyBool("interstitial_enabled", true) ? 1 : 0,
      legacyBool("interstitial_test_mode", false) ? 1 : null,
      jsonText(sanitizeSchedule({})),
      jsonText(sanitizeFrequency({ everyN: clampNumber(lg("interstitial_ad_frequency", "10"), 10, 0, 10000) })),
    ),
  );

  // Rewarded
  stmts.push(
    DB.prepare(
      `INSERT OR IGNORE INTO ad_placements
        (placement_key, name, surface, format, provider_id, unit_id_android, unit_id_ios, unit_id_web, enabled, test_mode,
         device_targeting, page_scope, schedule_json, frequency_json, options_json, priority, created_at, updated_at)
       VALUES ('app_rewarded', 'App rewarded', 'app', 'rewarded', ${admobProviderIdExpr}, ?, ?, '', ?, ?, 'mobile', '', ?, ?, '{}', 0, ${nowExpr}, ${nowExpr})`,
    ).bind(
      lg("rewarded_ad_unit_id_android", ""),
      lg("rewarded_ad_unit_id_ios", ""),
      legacyBool("rewarded_enabled", true) ? 1 : 0,
      legacyBool("rewarded_test_mode", false) ? 1 : null,
      jsonText(sanitizeSchedule({})),
      jsonText(sanitizeFrequency({})),
    ),
  );

  // Web Auto ads placement mirrors the previous web behaviour
  // (ads_master_enabled + banner_enabled -> AdSense script).
  stmts.push(
    DB.prepare(
      `INSERT OR IGNORE INTO ad_placements
        (placement_key, name, surface, format, provider_id, unit_id_android, unit_id_ios, unit_id_web, enabled, test_mode,
         device_targeting, page_scope, schedule_json, frequency_json, options_json, priority, created_at, updated_at)
       VALUES ('web_auto_ads', 'Website Auto ads (AdSense)', 'web', 'auto', ${adsenseProviderIdExpr}, '', '', '', ?, NULL, 'all', '', ?, ?, ?, 0, ${nowExpr}, ${nowExpr})`,
    ).bind(
      master && legacyBool("banner_enabled", true) ? 1 : 0,
      jsonText(sanitizeSchedule({})),
      jsonText(sanitizeFrequency({})),
      jsonText(sanitizeOptions("web", "auto", "adsense", {})),
    ),
  );

  // Manual website slots — pre-created disabled so they show up in the admin
  // dashboard and can be switched on with a unit ID once approved.
  const webSlots = AD_INVENTORY.filter((item) => item.surface === "web" && item.format === "banner");
  for (const item of webSlots) {
    stmts.push(
      DB.prepare(
        `INSERT OR IGNORE INTO ad_placements
          (placement_key, name, surface, format, provider_id, unit_id_android, unit_id_ios, unit_id_web, enabled, test_mode,
           device_targeting, page_scope, schedule_json, frequency_json, options_json, priority, created_at, updated_at)
         VALUES (?, ?, 'web', 'banner', ${adsenseProviderIdExpr}, '', '', '', 0, NULL, 'all', '', ?, ?, ?, 0, ${nowExpr}, ${nowExpr})`,
      ).bind(
        item.key,
        item.name,
        jsonText(sanitizeSchedule({})),
        jsonText(sanitizeFrequency({})),
        jsonText(sanitizeOptions("web", "banner", "adsense", {})),
      ),
    );
  }

  await DB.batch(stmts);
  adsSeeded = true;
}

/** Make sure tables + seed exist. Cheap (cached per isolate) after first call. */
export async function ensureAds(DB) {
  if (!DB) throw new Error("Database not configured");
  await ensureAdsSchema(DB);
  await seedAdsIfNeeded(DB);
}

// ==========================================
// Provider credentials
// ==========================================
const MASK = "••••••••";

function sanitizeProviderCredentials(slug, input) {
  const prov = catalogProvider(slug);
  const src = input && typeof input === "object" ? input : {};
  const out = {};
  for (const field of (prov && prov.fields) || []) {
    const raw = Object.prototype.hasOwnProperty.call(src, field.key) ? src[field.key] : field.default;
    if (field.type === "textarea") {
      out[field.key] = raw === undefined || raw === null ? String(field.default || "") : String(raw).slice(0, 12000);
    } else {
      out[field.key] = raw === undefined || raw === null ? String(field.default || "") : String(raw).trim().slice(0, 1000);
    }
  }
  return out;
}

function mergeProviderCredentials(slug, existing, incoming) {
  const prov = catalogProvider(slug);
  const prev = sanitizeProviderCredentials(slug, existing);
  if (!incoming || typeof incoming !== "object") return prev;
  const merged = { ...prev };
  for (const field of (prov && prov.fields) || []) {
    if (!Object.prototype.hasOwnProperty.call(incoming, field.key)) continue;
    const val = incoming[field.key];
    if (field.secret) {
      // Empty / masked means "keep the stored secret".
      if (val === "" || val === null || val === undefined || val === MASK) continue;
      merged[field.key] = String(val).trim().slice(0, 1000);
    } else if (field.type === "textarea") {
      merged[field.key] = val === null || val === undefined ? "" : String(val).slice(0, 12000);
    } else {
      merged[field.key] = val === null || val === undefined ? "" : String(val).trim().slice(0, 1000);
    }
  }
  return merged;
}

function displayProviderCredentials(slug, credentials) {
  const prov = catalogProvider(slug);
  const stored = sanitizeProviderCredentials(slug, credentials);
  const out = {};
  const secretsSet = {};
  for (const field of (prov && prov.fields) || []) {
    const value = stored[field.key] || "";
    if (field.secret) {
      out[field.key] = "";
      secretsSet[field.key] = Boolean(value);
    } else {
      out[field.key] = value;
    }
  }
  return { credentials: out, secretsSet };
}

function requiredCredentialsError(slug, credentials) {
  const prov = catalogProvider(slug);
  for (const field of (prov && prov.fields) || []) {
    if (!field.required) continue;
    if (!String(credentials[field.key] || "").trim()) {
      return `${prov.name}: ${field.label} is required`;
    }
  }
  return null;
}

// ==========================================
// Row serialisers
// ==========================================
function serializeProviderRow(row) {
  const { credentials, secretsSet } = displayProviderCredentials(row.slug, parseJson(row.credentials, {}));
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    surface: row.surface,
    enabled: Boolean(row.enabled),
    test_mode: Boolean(row.test_mode),
    priority: Number(row.priority) || 0,
    credentials,
    secrets_set: secretsSet,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function serializePlacementRow(row) {
  return {
    id: row.id,
    placement_key: row.placement_key,
    name: row.name,
    surface: row.surface,
    format: row.format,
    provider_id: row.provider_id === null || row.provider_id === undefined ? null : Number(row.provider_id),
    unit_id_android: row.unit_id_android || "",
    unit_id_ios: row.unit_id_ios || "",
    unit_id_web: row.unit_id_web || "",
    enabled: Boolean(row.enabled),
    test_mode: row.test_mode === null || row.test_mode === undefined ? null : Boolean(row.test_mode),
    device_targeting: DEVICE_TARGETS.includes(row.device_targeting) ? row.device_targeting : "all",
    page_scope: row.page_scope || "",
    schedule: sanitizeSchedule(parseJson(row.schedule_json, {})),
    frequency: sanitizeFrequency(parseJson(row.frequency_json, {})),
    options: parseJson(row.options_json, {}),
    priority: Number(row.priority) || 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function settingsFromRows(rows) {
  const map = { ...DEFAULT_SETTINGS };
  for (const row of rows || []) {
    if (SETTING_KEYS.includes(row.key)) map[row.key] = toBool(row.value) ? "true" : "false";
  }
  const out = {};
  for (const key of SETTING_KEYS) out[key] = map[key] === "true";
  return out;
}

async function loadAll(DB) {
  const [settingsRes, providersRes, placementsRes] = await DB.batch([
    DB.prepare("SELECT key, value, updated_at FROM ad_settings"),
    DB.prepare("SELECT * FROM ad_providers ORDER BY priority DESC, id ASC"),
    DB.prepare("SELECT * FROM ad_placements ORDER BY surface ASC, priority DESC, id ASC"),
  ]);
  return {
    settingsRows: settingsRes.results || [],
    settings: settingsFromRows(settingsRes.results || []),
    providers: providersRes.results || [],
    placements: placementsRes.results || [],
  };
}

// ==========================================
// Legacy app_config mirror
// ==========================================
async function syncLegacyAdConfig(DB, loaded) {
  const data = loaded || (await loadAll(DB));
  const providers = data.providers;
  const placements = data.placements;
  const settings = data.settings;

  const providerById = new Map(providers.map((p) => [p.id, p]));
  const providerSlug = (row) => {
    const p = providerById.get(row.provider_id);
    return p ? p.slug : "";
  };
  const enabledProviderSlug = (row) => {
    const p = providerById.get(row.provider_id);
    return p && p.enabled ? p.slug : "";
  };

  const master = Boolean(settings.global_enabled && settings.app_enabled);
  const admob = providers.find((p) => p.slug === "admob");
  const admobOn = master && Boolean(admob && admob.enabled);

  const appAdmob = placements.filter(
    (p) => p.surface === "app" && p.enabled && providerSlug(p) === "admob",
  );
  const byFormat = (format) => appAdmob.filter((p) => p.format === format);

  const banners = byFormat("banner");
  const interstitials = byFormat("interstitial");
  const rewardeds = byFormat("rewarded");

  const effectiveTest = (row) => {
    if (settings.test_ads_enabled) return true;
    const p = providerById.get(row.provider_id);
    if (row.test_mode === 1 || row.test_mode === true) return true;
    if (row.test_mode === 0 || row.test_mode === false) return false;
    return Boolean(p && p.test_mode);
  };

  const first = (rows) => rows[0] || null;

  const out = {
    ads_master_enabled: admobOn ? "true" : "false",
    test_ads_enabled: settings.test_ads_enabled ? "true" : "false",
    banner_enabled: admobOn && banners.length > 0 ? "true" : "false",
    interstitial_enabled: admobOn && interstitials.length > 0 ? "true" : "false",
    rewarded_enabled: admobOn && rewardeds.length > 0 ? "true" : "false",
    native_enabled: "false",
  };

  const banner1 = first(banners);
  if (banner1) {
    out.banner_ad_unit_id_android = banner1.unit_id_android || "";
    out.banner_ad_unit_id_ios = banner1.unit_id_ios || "";
    out.banner_test_mode = effectiveTest(banner1) ? "true" : "false";
  }
  const inter1 = first(interstitials);
  if (inter1) {
    out.interstitial_ad_unit_id_android = inter1.unit_id_android || "";
    out.interstitial_ad_unit_id_ios = inter1.unit_id_ios || "";
    out.interstitial_test_mode = effectiveTest(inter1) ? "true" : "false";
    const freq = sanitizeFrequency(parseJson(inter1.frequency_json, {}));
    out.interstitial_ad_frequency = String(freq.everyN > 0 ? freq.everyN : 10);
  }
  const reward1 = first(rewardeds);
  if (reward1) {
    out.rewarded_ad_unit_id_android = reward1.unit_id_android || "";
    out.rewarded_ad_unit_id_ios = reward1.unit_id_ios || "";
    out.rewarded_test_mode = effectiveTest(reward1) ? "true" : "false";
  }

  const legacyKeys = [
    "home_top",
    "home_mid",
    "home_bottom",
    "search_bottom",
    "drug_details_top",
    "drug_details_bottom",
    "between_search_results",
    "between_alternatives",
    "other_bottom",
  ];
  for (const key of legacyKeys) {
    const row = appAdmob.find((p) => p.placement_key === `app_${key}`);
    out[`ad_placement_${key}`] = admobOn && row ? "true" : "false";
  }

  const nowExpr = "unixepoch('now')";
  const stmts = Object.entries(out).map(([key, value]) =>
    DB.prepare(
      `INSERT INTO app_config (key, value, updated_at) VALUES (?, ?, ${nowExpr})
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ).bind(key, value),
  );
  if (stmts.length) await DB.batch(stmts);
  return out;
}

// ==========================================
// Public config builder
// ==========================================
function publicProviderConfig(slug, credentials, testMode) {
  const prov = catalogProvider(slug);
  const out = {};
  for (const field of (prov && prov.fields) || []) {
    if (field.secret || field.private) continue;
    if (field.testOnly && !testMode) continue;
    out[field.key] = credentials[field.key] ?? field.default ?? "";
  }
  return out;
}

function placementUnit(row, providerSlug) {
  // Effective unit IDs: the placement's own values, with a small legacy
  // compatibility fallback for AdMob banners that had no per-placement IDs.
  return {
    android: row.unit_id_android || "",
    ios: row.unit_id_ios || "",
    web: row.unit_id_web || "",
  };
}

export async function buildPublicAdsConfig(DB, surface) {
  await ensureAds(DB);
  const data = await loadAll(DB);
  const { settings, providers, placements } = data;
  const surf = surface === "app" ? "app" : "web";
  const surfaceKey = surf === "app" ? "app_enabled" : "web_enabled";
  const enabled = Boolean(settings.global_enabled && settings[surfaceKey]);

  const providerById = new Map(providers.map((p) => [p.id, p]));
  const publicProviders = providers
    .filter((p) => p.surface === surf && p.enabled)
    .map((p) => {
      const providerTest = Boolean(settings.test_ads_enabled || p.test_mode);
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        priority: Number(p.priority) || 0,
        testMode: providerTest,
        public: publicProviderConfig(p.slug, parseJson(p.credentials, {}), providerTest),
      };
    });

  let latest = 0;
  for (const row of [...data.settingsRows, ...providers, ...placements]) {
    const ts = Number(row.updated_at) || 0;
    if (ts > latest) latest = ts;
  }

  const publicPlacements = placements
    .filter((row) => row.surface === surf)
    .map((row) => {
      const provider = providerById.get(row.provider_id) || null;
      const pSlug = provider ? provider.slug : null;
      const pCat = pSlug ? catalogProvider(pSlug) : null;
      let inactiveReason = "";
      if (!row.enabled) inactiveReason = "placement_disabled";
      else if (!settings.global_enabled) inactiveReason = "global_disabled";
      else if (!settings[surfaceKey]) inactiveReason = "surface_disabled";
      else if (!provider) inactiveReason = "no_provider";
      else if (!provider.enabled) inactiveReason = "provider_disabled";
      else if (!pCat) inactiveReason = "unknown_provider";
      const active = inactiveReason === "";
      const testMode = Boolean(
        settings.test_ads_enabled ||
          row.test_mode === 1 ||
          (row.test_mode === null || row.test_mode === undefined ? provider && provider.test_mode : false),
      );
      const providerTestMode = Boolean(settings.test_ads_enabled || (provider && provider.test_mode));
      const options = parseJson(row.options_json, {});
      // Make sure option defaults exist even for options added after the row
      // was saved.
      const mergedOptions = { ...sanitizeOptions(surf, row.format, pSlug || "", {}), ...options };
      return {
        id: row.id,
        key: row.placement_key,
        name: row.name,
        format: row.format,
        provider: pSlug,
        providerId: row.provider_id,
        active,
        inactiveReason,
        enabled: Boolean(row.enabled),
        testMode,
        providerTestMode,
        unit: placementUnit(row, pSlug),
        deviceTargeting: DEVICE_TARGETS.includes(row.device_targeting) ? row.device_targeting : "all",
        pageScope: row.page_scope || "",
        schedule: sanitizeSchedule(parseJson(row.schedule_json, {})),
        frequency: sanitizeFrequency(parseJson(row.frequency_json, {})),
        options: mergedOptions,
        priority: Number(row.priority) || 0,
      };
    });

  return {
    surface: surf,
    enabled,
    testMode: Boolean(settings.test_ads_enabled),
    version: latest || Math.floor(Date.now() / 1000),
    providers: publicProviders,
    placements: publicPlacements,
  };
}

export async function handleGetPublicAds(request, env, url) {
  const DB = env.DB;
  const surface = (url.searchParams.get("surface") || "web").toLowerCase() === "app" ? "app" : "web";
  const config = await buildPublicAdsConfig(DB, surface);
  return new Response(JSON.stringify({ success: true, surface, ...config, timestamp: new Date().toISOString() }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=15, s-maxage=15",
    },
  });
}

// ==========================================
// Admin API
// ==========================================
const jsonHeaders = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "no-store",
};

function adminJson(data, status = 200) {
  return new Response(JSON.stringify({ success: true, data, timestamp: new Date().toISOString() }), {
    status,
    headers: jsonHeaders,
  });
}

function adminError(message, status = 400) {
  return new Response(
    JSON.stringify({ success: false, error: { message }, timestamp: new Date().toISOString() }),
    { status, headers: jsonHeaders },
  );
}

async function readJsonBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return null;
  }
}

export function handleAdminVerify() {
  return adminJson({ valid: true });
}

function placementWarnings(placement, provider) {
  const warnings = [];
  if (!provider) {
    warnings.push("No provider assigned — this placement cannot render.");
    return warnings;
  }
  if (!provider.enabled) warnings.push("Assigned provider is disabled.");
  const prov = catalogProvider(provider.slug);
  if (!prov) {
    warnings.push("Assigned provider type is unknown.");
    return warnings;
  }
  if (placement.surface === "app") {
    const missing = [];
    if (!placement.unit_id_android) missing.push("Android");
    if (!placement.unit_id_ios) missing.push("iOS");
    if (missing.length && !placement.test_mode) {
      warnings.push(`Missing ${missing.join(" & ")} unit ID${missing.length > 1 ? "s" : ""} (test mode would use Google test units for AdMob).`);
    }
  } else if (placement.format === "banner") {
    if (provider.slug === "adsense" || provider.slug === "yandex_rtb") {
      if (!placement.unit_id_web) warnings.push("Missing Web unit ID / block ID.");
    } else if (provider.slug === "custom") {
      if (!String((placement.options || {}).customHtml || "").trim()) {
        warnings.push("Custom provider has no ad HTML/JS code for this slot.");
      }
    } else if (provider.slug === "clickadilla") {
      if (!String((placement.options || {}).slotCode || "").trim()) {
        warnings.push("ClickAdilla zone / banner code is missing for this slot.");
      }
    }
  } else if (placement.format === "auto" && provider.slug === "custom") {
    const creds = parseJson(provider.credentials, {});
    if (!String((placement.options || {}).customHtml || "").trim() && !String(creds.head_code || "").trim()) {
      warnings.push("Custom provider has no auto snippet or global setup code.");
    }
  } else if (placement.format === "auto" && provider.slug === "clickadilla") {
    const creds = parseJson(provider.credentials, {});
    if (!String((placement.options || {}).autoCode || "").trim() && !String(creds.global_tag || "").trim()) {
      warnings.push("ClickAdilla has no one-tag script or global snippet configured.");
    }
  }
  return warnings;
}

async function adminOverview(DB) {
  await ensureAds(DB);
  const data = await loadAll(DB);
  const providerById = new Map(data.providers.map((p) => [Number(p.id), p]));
  return {
    settings: data.settings,
    providers: data.providers.map(serializeProviderRow),
    placements: data.placements.map((row) => {
      const serialized = serializePlacementRow(row);
      serialized.warnings = placementWarnings(serialized, providerById.get(Number(row.provider_id)) || null);
      return serialized;
    }),
    catalog: getAdsCatalog(),
    version: Math.max(
      0,
      ...[...data.settingsRows, ...data.providers, ...data.placements].map((r) => Number(r.updated_at) || 0),
    ),
  };
}

function validateProviderPayload(payload, slug, existingCreds) {
  const catalog = catalogProvider(slug);
  if (!catalog) return { error: "Unknown provider type" };
  const name = cleanString(payload.name || catalog.name, 100) || catalog.name;
  const priority = intOr(payload.priority, 0, -1000, 1000);
  const enabled = toBool(payload.enabled);
  const testMode = toBool(payload.test_mode);
  const credentials = mergeProviderCredentials(slug, existingCreds, payload.credentials);
  if (enabled) {
    const reqErr = requiredCredentialsError(slug, credentials);
    if (reqErr) return { error: reqErr };
  }
  return { name, priority, enabled, testMode, credentials };
}

function validatePlacementPayload(payload, ctx) {
  const { existing, providers, creating } = ctx;
  let surface = existing ? existing.surface : cleanString(payload.surface, 10);
  if (!["app", "web"].includes(surface)) return { error: "surface must be 'app' or 'web'" };

  let placementKey;
  let inventoryItem = null;
  if (creating) {
    placementKey = cleanString(payload.placement_key, 64).toLowerCase();
    if (!/^[a-z][a-z0-9_]{1,63}$/.test(placementKey)) {
      return { error: "placement_key must be 2-64 chars: lowercase letters, numbers, underscores; start with a letter" };
    }
    inventoryItem = catalogInventory(placementKey);
    if (!inventoryItem) {
      return {
        error: "Unknown placement slot. Placements must use one of the supported app/web anchors from the catalog.",
      };
    }
    // The slot determines its surface and format.
    surface = inventoryItem.surface;
  } else {
    placementKey = existing.placement_key;
    inventoryItem = catalogInventory(placementKey);
  }

  const name = cleanString(payload.name, 120) || (inventoryItem ? inventoryItem.name : "");
  if (!name) return { error: "Placement name is required" };

  let format = cleanString(payload.format, 20);
  if (!format && inventoryItem) format = inventoryItem.format;
  if (!catalogFormats(surface, format)) return { error: `Unknown format '${format}' for ${surface}` };
  if (inventoryItem && inventoryItem.format !== format) {
    return { error: `Slot '${placementKey}' only supports the '${inventoryItem.format}' format` };
  }

  const providerId = payload.provider_id === null || payload.provider_id === undefined || payload.provider_id === ""
    ? null
    : Number(payload.provider_id);
  if (!providerId || !Number.isInteger(providerId)) return { error: "A provider is required" };
  const provider = providers.find((p) => Number(p.id) === providerId);
  if (!provider) return { error: "Provider not found" };
  if (provider.surface !== surface) return { error: "Provider belongs to a different surface" };
  const pCat = catalogProvider(provider.slug);
  if (!pCat) return { error: "Unknown provider type" };
  if (!pCat.formats.includes(format)) return { error: `${pCat.name} does not support the '${format}' format` };

  let testMode = null;
  if (payload.test_mode !== undefined && payload.test_mode !== null && payload.test_mode !== "" && payload.test_mode !== "inherit") {
    testMode = toBool(payload.test_mode) ? 1 : 0;
  }
  const device = cleanString(payload.device_targeting || "all", 12);
  if (!DEVICE_TARGETS.includes(device)) return { error: "Invalid device targeting" };
  if (surface === "app" && device === "desktop") return { error: "App placements cannot target desktop" };

  return {
    placement_key: placementKey,
    name,
    surface,
    format,
    provider_id: providerId,
    unit_id_android: cleanString(payload.unit_id_android, 300),
    unit_id_ios: cleanString(payload.unit_id_ios, 300),
    unit_id_web: cleanString(payload.unit_id_web, 300),
    enabled: toBool(payload.enabled),
    test_mode: testMode,
    device_targeting: device,
    page_scope: surface === "web" ? cleanString(payload.page_scope, 500) : "",
    schedule_json: jsonText(sanitizeSchedule(payload.schedule)),
    frequency_json: jsonText(sanitizeFrequency(payload.frequency)),
    options_json: jsonText(sanitizeOptions(surface, format, provider.slug, payload.options)),
    priority: intOr(payload.priority, 0, -1000, 1000),
  };
}

export async function handleAdminAds(request, env, path, method) {
  const DB = env.DB;
  if (!DB) return adminError("Database not configured", 500);
  try {
    await ensureAds(DB);

    // GET /api/admin/ads/overview
    if (path === "/api/admin/ads/overview" && method === "GET") {
      return adminJson(await adminOverview(DB));
    }

    // GET /api/admin/ads/preview?surface=app|web
    if (path === "/api/admin/ads/preview" && method === "GET") {
      const url = new URL(request.url);
      const surface = (url.searchParams.get("surface") || "web").toLowerCase() === "app" ? "app" : "web";
      return adminJson(await buildPublicAdsConfig(DB, surface));
    }

    // GET /api/admin/ads/legacy — current mirrored app_config keys
    if (path === "/api/admin/ads/legacy" && method === "GET") {
      const { results } = await DB.prepare(
        "SELECT key, value FROM app_config WHERE key LIKE 'ad_%' OR key IN ('ads_master_enabled','test_ads_enabled','banner_enabled','banner_test_mode','interstitial_enabled','interstitial_test_mode','rewarded_enabled','rewarded_test_mode','native_enabled','native_test_mode','banner_ad_unit_id_android','banner_ad_unit_id_ios','interstitial_ad_unit_id_android','interstitial_ad_unit_id_ios','rewarded_ad_unit_id_android','rewarded_ad_unit_id_ios','interstitial_ad_frequency')",
      ).all();
      const out = {};
      for (const row of results || []) out[row.key] = row.value;
      return adminJson(out);
    }

    // PUT /api/admin/ads/settings
    if (path === "/api/admin/ads/settings" && (method === "PUT" || method === "POST")) {
      const body = await readJsonBody(request);
      if (!body) return adminError("Invalid JSON body");
      const input = body.settings && typeof body.settings === "object" ? body.settings : body;
      const updates = [];
      for (const key of SETTING_KEYS) {
        if (!Object.prototype.hasOwnProperty.call(input, key)) continue;
        updates.push([key, toBool(input[key]) ? "true" : "false"]);
      }
      if (!updates.length) return adminError("No valid settings supplied");
      const nowExpr = "unixepoch('now')";
      await DB.batch(
        updates.map(([key, value]) =>
          DB.prepare(
            `INSERT INTO ad_settings (key, value, updated_at) VALUES (?, ?, ${nowExpr})
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          ).bind(key, value),
        ),
      );
      await syncLegacyAdConfig(DB);
      return adminJson(await adminOverview(DB));
    }

    // Providers ------------------------------------------------
    if (path === "/api/admin/ads/providers" && method === "POST") {
      const body = await readJsonBody(request);
      if (!body) return adminError("Invalid JSON body");
      const slug = cleanString(body.slug, 40).toLowerCase();
      const catalog = catalogProvider(slug);
      if (!catalog) return adminError("Unknown provider type");
      const exists = await DB.prepare("SELECT id FROM ad_providers WHERE slug = ?").bind(slug).first();
      if (exists) return adminError("This provider has already been added", 409);
      const validated = validateProviderPayload(body, slug, {});
      if (validated.error) return adminError(validated.error);
      const nowExpr = "unixepoch('now')";
      const result = await DB.prepare(
        `INSERT INTO ad_providers (slug, name, surface, enabled, test_mode, priority, credentials, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ${nowExpr}, ${nowExpr})`,
      )
        .bind(
          slug,
          validated.name,
          catalog.surface,
          validated.enabled ? 1 : 0,
          validated.testMode ? 1 : 0,
          validated.priority,
          jsonText(validated.credentials),
        )
        .run();
      await syncLegacyAdConfig(DB);
      const row = await DB.prepare("SELECT * FROM ad_providers WHERE id = ?").bind(result.meta.last_row_id).first();
      return adminJson({ provider: serializeProviderRow(row) });
    }

    if (path.startsWith("/api/admin/ads/providers/")) {
      const id = Number(path.split("/")[5]);
      if (!Number.isInteger(id)) return adminError("Invalid provider id");
      const existing = await DB.prepare("SELECT * FROM ad_providers WHERE id = ?").bind(id).first();
      if (!existing) return adminError("Provider not found", 404);

      if (method === "PUT" || method === "PATCH") {
        const body = await readJsonBody(request);
        if (!body) return adminError("Invalid JSON body");
        const validated = validateProviderPayload(
          {
            name: body.name !== undefined ? body.name : existing.name,
            priority: body.priority !== undefined ? body.priority : existing.priority,
            enabled: body.enabled !== undefined ? body.enabled : Boolean(existing.enabled),
            test_mode: body.test_mode !== undefined ? body.test_mode : Boolean(existing.test_mode),
            credentials: body.credentials,
          },
          existing.slug,
          parseJson(existing.credentials, {}),
        );
        if (validated.error) return adminError(validated.error);
        await DB.prepare(
          `UPDATE ad_providers
              SET name = ?, enabled = ?, test_mode = ?, priority = ?, credentials = ?, updated_at = unixepoch('now')
            WHERE id = ?`,
        )
          .bind(
            validated.name,
            validated.enabled ? 1 : 0,
            validated.testMode ? 1 : 0,
            validated.priority,
            jsonText(validated.credentials),
            id,
          )
          .run();
        await syncLegacyAdConfig(DB);
        const row = await DB.prepare("SELECT * FROM ad_providers WHERE id = ?").bind(id).first();
        return adminJson({ provider: serializeProviderRow(row) });
      }

      if (method === "DELETE") {
        const url = new URL(request.url);
        const force = toBool(url.searchParams.get("force"));
        const used = await DB.prepare("SELECT id, placement_key, name FROM ad_placements WHERE provider_id = ?").bind(id).all();
        const usages = used.results || [];
        if (usages.length && !force) {
          return new Response(
            JSON.stringify({
              success: false,
              error: {
                message: `Provider is used by ${usages.length} placement(s). Reassign them first or pass force=1 to unassign.`,
                code: "PROVIDER_IN_USE",
                placements: usages,
              },
              timestamp: new Date().toISOString(),
            }),
            { status: 409, headers: jsonHeaders },
          );
        }
        if (usages.length) {
          await DB.batch([
            DB.prepare("UPDATE ad_placements SET provider_id = NULL, enabled = 0, updated_at = unixepoch('now') WHERE provider_id = ?").bind(id),
            DB.prepare("DELETE FROM ad_providers WHERE id = ?").bind(id),
          ]);
        } else {
          await DB.prepare("DELETE FROM ad_providers WHERE id = ?").bind(id).run();
        }
        await syncLegacyAdConfig(DB);
        return adminJson({ deleted: true, id });
      }
    }

    // Placements -----------------------------------------------
    if (path === "/api/admin/ads/placements" && method === "POST") {
      const body = await readJsonBody(request);
      if (!body) return adminError("Invalid JSON body");
      const { results: providers } = await DB.prepare("SELECT * FROM ad_providers").all();
      const validated = validatePlacementPayload(body, { creating: true, providers: providers || [] });
      if (validated.error) return adminError(validated.error);
      const dup = await DB.prepare("SELECT id FROM ad_placements WHERE placement_key = ?").bind(validated.placement_key).first();
      if (dup) return adminError("This placement key already exists", 409);
      const nowExpr = "unixepoch('now')";
      const result = await DB.prepare(
        `INSERT INTO ad_placements
          (placement_key, name, surface, format, provider_id, unit_id_android, unit_id_ios, unit_id_web, enabled, test_mode,
           device_targeting, page_scope, schedule_json, frequency_json, options_json, priority, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${nowExpr}, ${nowExpr})`,
      )
        .bind(
          validated.placement_key,
          validated.name,
          validated.surface,
          validated.format,
          validated.provider_id,
          validated.unit_id_android,
          validated.unit_id_ios,
          validated.unit_id_web,
          validated.enabled ? 1 : 0,
          validated.test_mode,
          validated.device_targeting,
          validated.page_scope,
          validated.schedule_json,
          validated.frequency_json,
          validated.options_json,
          validated.priority,
        )
        .run();
      await syncLegacyAdConfig(DB);
      const row = await DB.prepare("SELECT * FROM ad_placements WHERE id = ?").bind(result.meta.last_row_id).first();
      return adminJson({ placement: serializePlacementRow(row) });
    }

    if (path.startsWith("/api/admin/ads/placements/")) {
      const id = Number(path.split("/")[5]);
      if (!Number.isInteger(id)) return adminError("Invalid placement id");
      const existing = await DB.prepare("SELECT * FROM ad_placements WHERE id = ?").bind(id).first();
      if (!existing) return adminError("Placement not found", 404);

      if (method === "PUT" || method === "PATCH") {
        const body = await readJsonBody(request);
        if (!body) return adminError("Invalid JSON body");
        const { results: providers } = await DB.prepare("SELECT * FROM ad_providers").all();
        const merged = {
          name: existing.name,
          format: existing.format,
          provider_id: existing.provider_id,
          unit_id_android: existing.unit_id_android,
          unit_id_ios: existing.unit_id_ios,
          unit_id_web: existing.unit_id_web,
          enabled: Boolean(existing.enabled),
          test_mode: existing.test_mode,
          device_targeting: existing.device_targeting,
          page_scope: existing.page_scope,
          schedule: parseJson(existing.schedule_json, {}),
          frequency: parseJson(existing.frequency_json, {}),
          options: parseJson(existing.options_json, {}),
          priority: existing.priority,
          ...body,
        };
        // Surface is immutable; key is immutable.
        merged.surface = existing.surface;
        merged.placement_key = existing.placement_key;
        const validated = validatePlacementPayload(merged, {
          creating: false,
          existing,
          providers: providers || [],
        });
        if (validated.error) return adminError(validated.error);
        await DB.prepare(
          `UPDATE ad_placements SET
             name = ?, format = ?, provider_id = ?,
             unit_id_android = ?, unit_id_ios = ?, unit_id_web = ?,
             enabled = ?, test_mode = ?, device_targeting = ?, page_scope = ?,
             schedule_json = ?, frequency_json = ?, options_json = ?, priority = ?,
             updated_at = unixepoch('now')
           WHERE id = ?`,
        )
          .bind(
            validated.name,
            validated.format,
            validated.provider_id,
            validated.unit_id_android,
            validated.unit_id_ios,
            validated.unit_id_web,
            validated.enabled ? 1 : 0,
            validated.test_mode,
            validated.device_targeting,
            validated.page_scope,
            validated.schedule_json,
            validated.frequency_json,
            validated.options_json,
            validated.priority,
            id,
          )
          .run();
        await syncLegacyAdConfig(DB);
        const row = await DB.prepare("SELECT * FROM ad_placements WHERE id = ?").bind(id).first();
        return adminJson({ placement: serializePlacementRow(row) });
      }

      if (method === "DELETE") {
        await DB.prepare("DELETE FROM ad_placements WHERE id = ?").bind(id).run();
        await syncLegacyAdConfig(DB);
        return adminJson({ deleted: true, id });
      }
    }

    return adminError(`Not found: ${method} ${path}`, 404);
  } catch (error) {
    console.error("Admin ads error:", error);
    return adminError(error && error.message ? error.message : "Internal error", 500);
  }
}
