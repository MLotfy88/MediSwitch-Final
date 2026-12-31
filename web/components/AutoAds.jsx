"use client";

import { useEffect } from "react";
import { ADSENSE_CLIENT } from "../lib/adsense";

const ADSENSE_SCRIPT_ID = "mediswitch-adsense";
const ADSENSE_SCRIPT_SELECTOR =
  'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]';
const YANDEX_SCRIPT_ID = "mediswitch-yandex-rtb";
const DEFAULT_YANDEX_LOADER = "https://yandex.ru/ads/system/context.js";

let slotUid = 0;

// ============================================================
// Small helpers
// ============================================================
function isHttpUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function readSession(key) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key, value) {
  try {
    window.sessionStorage.setItem(key, String(value));
  } catch {
    // storage unavailable (privacy mode) — caps simply reset
  }
}

function detectMobile() {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    navigator.userAgent || "",
  );
}

function matchesDevice(targeting, mobile) {
  if (targeting === "mobile") return mobile;
  if (targeting === "desktop") return !mobile;
  return true;
}

function matchesScope(pageScope, pathname) {
  const raw = String(pageScope || "").trim();
  if (!raw) return true;
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return true;
  return parts.some((prefix) => pathname.startsWith(prefix));
}

function isScheduleActive(schedule, now = new Date()) {
  if (!schedule || typeof schedule !== "object") return true;
  if (schedule.startAt) {
    const t = Date.parse(schedule.startAt);
    if (Number.isFinite(t) && now.getTime() < t) return false;
  }
  if (schedule.endAt) {
    const t = Date.parse(schedule.endAt);
    if (Number.isFinite(t) && now.getTime() > t) return false;
  }
  const days = Array.isArray(schedule.days) ? schedule.days : [];
  if (days.length && !days.includes(now.getDay())) return false;
  const hasStart =
    schedule.startHour !== null &&
    schedule.startHour !== undefined &&
    schedule.startHour !== "";
  const hasEnd =
    schedule.endHour !== null &&
    schedule.endHour !== undefined &&
    schedule.endHour !== "";
  if (hasStart && hasEnd) {
    const start = Number(schedule.startHour);
    const end = Number(schedule.endHour);
    if (Number.isFinite(start) && Number.isFinite(end) && start !== end) {
      const hour = now.getHours();
      if (start < end) {
        if (hour < start || hour >= end) return false;
      } else if (!(hour >= start || hour < end)) {
        // window wraps past midnight, e.g. 22 -> 04
        return false;
      }
    }
  }
  return true;
}

// ============================================================
// Script / snippet injection
// ============================================================
function ensureAdsense(clientId) {
  if (typeof document === "undefined") return;
  if (
    document.getElementById(ADSENSE_SCRIPT_ID) ||
    document.querySelector(ADSENSE_SCRIPT_SELECTOR)
  ) {
    return;
  }
  const script = document.createElement("script");
  script.id = ADSENSE_SCRIPT_ID;
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
    clientId || ADSENSE_CLIENT,
  )}`;
  document.head.appendChild(script);
}

function ensureYandex(loaderUrl) {
  if (document.getElementById(YANDEX_SCRIPT_ID)) return;
  const script = document.createElement("script");
  script.id = YANDEX_SCRIPT_ID;
  script.async = true;
  script.src = isHttpUrl(loaderUrl) ? loaderUrl : DEFAULT_YANDEX_LOADER;
  document.head.appendChild(script);
}

function ensureExternalScript(id, url) {
  if (!isHttpUrl(url)) return;
  if (document.getElementById(id)) return;
  if (Array.from(document.scripts).some((s) => s.src === url)) return;
  const script = document.createElement("script");
  script.id = id;
  script.async = true;
  script.src = url;
  document.head.appendChild(script);
}

/**
 * Provider snippets are HTML/JS copied from the network dashboard. A snippet
 * without any markup is treated as raw JavaScript and wrapped in <script>.
 */
function normalizeSnippet(code) {
  const text = String(code || "").trim();
  if (!text) return "";
  // Only treat the snippet as HTML when it actually starts with a tag;
  // otherwise wrap raw JavaScript in a <script> tag.
  if (!/^</.test(text)) {
    return `<script>${text.replace(/<\/script/gi, "<\\/script")}</script>`;
  }
  return text;
}

/**
 * Insert HTML containing <script> tags into a live container, re-creating
 * scripts so the browser executes them (innerHTML never executes scripts).
 */
function injectHtml(container, html) {
  if (!html) return;
  const template = document.createElement("template");
  template.innerHTML = html;
  const nodes = Array.from(template.content.childNodes);
  for (const node of nodes) {
    if (node.nodeType === 1 && node.tagName === "SCRIPT") {
      const script = document.createElement("script");
      for (const attr of Array.from(node.attributes)) {
        script.setAttribute(attr.name, attr.value);
      }
      script.text = node.textContent || "";
      container.appendChild(script);
    } else {
      container.appendChild(node);
    }
  }
}

// ============================================================
// Runtime
// ============================================================
function runAdRuntime(config) {
  const providers = new Map();
  for (const provider of config.providers || []) {
    if (provider && provider.slug && provider.public && typeof provider.public === "object") {
      providers.set(provider.slug, provider);
    }
  }

  const autoPlacements = [];
  const bannersByKey = new Map();
  for (const placement of config.placements || []) {
    if (!placement || !placement.key) continue;
    if (placement.format === "auto") autoPlacements.push(placement);
    else if (placement.format === "banner") bannersByKey.set(placement.key, placement);
  }

  const timers = new Set();
  const injectedAuto = new Set();
  const pageCounts = Object.create(null);
  const pendingLazy = new Map();
  const mobile = detectMobile();
  let lastPath = location.pathname;
  let scanTimer = null;
  let io = null;

  const providerCreds = (slug) => {
    const provider = providers.get(slug);
    return provider && provider.public ? provider.public : {};
  };

  // ----- Auto / global placements (AdSense Auto ads, custom scripts, ClickAdilla tag) -----
  const runAuto = () => {
    for (const placement of autoPlacements) {
      if (!placement.active || !placement.provider) continue;
      if (!providers.has(placement.provider)) continue;
      if (!matchesDevice(placement.deviceTargeting, mobile)) continue;
      if (!matchesScope(placement.pageScope, location.pathname)) continue;
      if (!isScheduleActive(placement.schedule)) continue;

      const creds = providerCreds(placement.provider);
      const options = placement.options || {};
      const delaySeconds = Math.max(
        0,
        Math.min(60, Number(options.deferSeconds) || 0),
      );

      const execute = () => {
        if (injectedAuto.has(placement.key)) return;
        injectedAuto.add(placement.key);

        if (placement.provider === "adsense") {
          ensureAdsense(creds.client_id);
        } else if (placement.provider === "custom") {
          if (isHttpUrl(creds.library_url)) {
            ensureExternalScript(`ms-ad-lib-${placement.key}`, creds.library_url);
          }
          const code = [
            normalizeSnippet(creds.head_code),
            normalizeSnippet(options.customHtml),
          ]
            .filter(Boolean)
            .join("\n");
          if (code) injectHtml(document.body, code);
        } else if (placement.provider === "clickadilla") {
          const code = [
            normalizeSnippet(creds.global_tag),
            normalizeSnippet(options.autoCode),
          ]
            .filter(Boolean)
            .join("\n");
          if (code) injectHtml(document.body, code);
        }
      };

      if (delaySeconds > 0) {
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          execute();
        }, delaySeconds * 1000);
        timers.add(timer);
      } else {
        execute();
      }
    }
  };

  // ----- Banner placements (manual slots) -----
  const canShowBanner = (placement) => {
    const key = placement.key;
    const frequency = placement.frequency || {};
    if (readSession(`ms_ad_closed_${key}`) === "1") return false;

    const maxPerPage = Number(frequency.maxPerPage) || 0;
    if (maxPerPage > 0 && (pageCounts[key] || 0) >= maxPerPage) return false;

    const perSession = Number(frequency.perSession) || 0;
    if (perSession > 0) {
      const seen = Number(readSession(`ms_ad_session_${key}`) || 0);
      if (seen >= perSession) return false;
    }

    const minIntervalSec = Number(frequency.minIntervalSec) || 0;
    if (minIntervalSec > 0) {
      const last = Number(readSession(`ms_ad_last_${key}`) || 0);
      if (last > 0 && Date.now() - last < minIntervalSec * 1000) return false;
    }
    return true;
  };

  const hasRenderableContent = (placement) => {
    const provider = providers.get(placement.provider);
    if (!provider) return false;
    const creds = provider.public || {};
    const options = placement.options || {};
    const unitWeb = String((placement.unit && placement.unit.web) || "").trim();
    if (placement.provider === "adsense") return Boolean(unitWeb);
    if (placement.provider === "yandex_rtb") return Boolean(unitWeb);
    if (placement.provider === "custom") return Boolean(String(options.customHtml || "").trim());
    if (placement.provider === "clickadilla") return Boolean(String(options.slotCode || "").trim());
    return false;
  };

  const mountAdContent = (host, placement, options) => {
    const creds = providerCreds(placement.provider);
    const unitWeb = String((placement.unit && placement.unit.web) || "").trim();

    if (placement.provider === "adsense") {
      ensureAdsense(creds.client_id);
      const ins = document.createElement("ins");
      ins.className = "adsbygoogle";
      ins.style.display = "block";
      ins.style.width = "100%";
      ins.setAttribute("data-ad-client", String(creds.client_id || ADSENSE_CLIENT));
      ins.setAttribute("data-ad-slot", unitWeb);
      ins.setAttribute("data-ad-format", String(options.adFormat || "auto"));
      ins.setAttribute(
        "data-full-width-responsive",
        options.fullWidthResponsive === false ? "false" : "true",
      );
      if (options.layoutKey) ins.setAttribute("data-ad-layout-key", String(options.layoutKey));
      if (options.layout) ins.setAttribute("data-ad-layout", String(options.layout));
      host.appendChild(ins);
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // AdSense loader not ready / blocked — nothing else to do
      }
      return;
    }

    if (placement.provider === "yandex_rtb") {
      ensureYandex(creds.loader_url);
      const id = `yandex_rtb_${placement.key.replace(/[^a-z0-9_]/gi, "_")}_${++slotUid}`;
      const holder = document.createElement("div");
      holder.id = id;
      holder.style.display = "block";
      holder.style.width = "100%";
      host.appendChild(holder);
      window.yaContextCb = window.yaContextCb || [];
      window.yaContextCb.push(() => {
        try {
          const advManager =
            window.Ya && window.Ya.Context && window.Ya.Context.AdvManager;
          if (!advManager || typeof advManager.render !== "function") return;
          advManager.render({
            renderTo: id,
            blockId: unitWeb,
            async: options.async !== false,
          });
        } catch {
          // Yandex SDK blocked / not ready
        }
      });
      return;
    }

    if (placement.provider === "custom") {
      injectHtml(host, normalizeSnippet(options.customHtml));
      return;
    }

    if (placement.provider === "clickadilla") {
      injectHtml(host, normalizeSnippet(options.slotCode));
    }
  };

  const fillSlot = (marker, placement) => {
    if (!marker.isConnected) return;
    if (marker.dataset.msAdFilled === "1") return;
    if (!isScheduleActive(placement.schedule)) {
      marker.dataset.msAdState = "schedule";
      return;
    }
    if (!canShowBanner(placement)) {
      marker.dataset.msAdState = "capped";
      return;
    }
    if (!hasRenderableContent(placement)) {
      marker.dataset.msAdState = "unconfigured";
      return;
    }

    marker.dataset.msAdFilled = "1";
    marker.dataset.msAdState = "filled";

    const options = placement.options || {};
    const align = ["start", "center", "end", "stretch"].includes(options.align)
      ? options.align
      : "center";
    const alignItems =
      align === "start"
        ? "flex-start"
        : align === "end"
          ? "flex-end"
          : align === "stretch"
            ? "stretch"
            : "center";

    const wrap = document.createElement("div");
    wrap.className = "ms-ad-slot-inner";
    wrap.dataset.msAdKey = placement.key;
    wrap.style.display = "flex";
    wrap.style.flexDirection = "column";
    wrap.style.alignItems = alignItems;
    wrap.style.width = "100%";
    wrap.style.maxWidth = "100%";
    wrap.style.boxSizing = "border-box";
    wrap.style.position = "relative";

    const maxWidth = Number(options.maxWidth) || 0;
    if (maxWidth > 0) {
      wrap.style.maxWidth = `${maxWidth}px`;
      if (align === "center") {
        wrap.style.marginLeft = "auto";
        wrap.style.marginRight = "auto";
      } else if (align === "end") {
        wrap.style.marginLeft = "auto";
      }
    }
    const minHeight = Number(options.minHeight) || 0;
    if (minHeight > 0) wrap.style.minHeight = `${minHeight}px`;
    const marginTop = Number(options.marginTop) || 0;
    if (marginTop > 0) wrap.style.marginTop = `${marginTop}px`;
    const marginBottom = Number(options.marginBottom) || 0;
    if (marginBottom > 0) wrap.style.marginBottom = `${marginBottom}px`;

    if (options.showLabel) {
      const label = document.createElement("div");
      label.className = "ms-ad-label";
      label.textContent = String(options.labelText || "إعلان");
      label.style.width = "100%";
      label.style.fontSize = "11px";
      label.style.lineHeight = "1.5";
      label.style.opacity = "0.65";
      label.style.marginBottom = "2px";
      label.style.textAlign =
        align === "start" ? "left" : align === "end" ? "right" : "center";
      wrap.appendChild(label);
    }

    if (options.closeable) {
      const close = document.createElement("button");
      close.type = "button";
      close.setAttribute("aria-label", "إغلاق الإعلان");
      close.textContent = "×";
      close.style.cssText =
        "position:absolute;top:2px;inset-inline-end:4px;width:22px;height:22px;line-height:20px;padding:0;border-radius:9999px;border:1px solid rgba(127,127,127,.35);background:rgba(0,0,0,.25);color:inherit;font-size:14px;cursor:pointer;z-index:2";
      close.addEventListener("click", () => {
        writeSession(`ms_ad_closed_${placement.key}`, "1");
        marker.dataset.msAdState = "closed";
        marker.innerHTML = "";
      });
      wrap.appendChild(close);
    }

    const host = document.createElement("div");
    host.className = "ms-ad-slot-ad";
    host.style.width = "100%";
    host.style.minWidth = "0";
    wrap.appendChild(host);

    // Attach to the page first so ad scripts see a live DOM node.
    marker.appendChild(wrap);

    // Record the impression for frequency caps.
    pageCounts[placement.key] = (pageCounts[placement.key] || 0) + 1;
    const sessionKey = `ms_ad_session_${placement.key}`;
    writeSession(sessionKey, Number(readSession(sessionKey) || 0) + 1);
    writeSession(`ms_ad_last_${placement.key}`, Date.now());

    try {
      mountAdContent(host, placement, options);
    } catch {
      // A broken third-party snippet must never break the page.
    }
  };

  const enqueueLazy = (marker, placement) => {
    if (typeof IntersectionObserver === "undefined") {
      fillSlot(marker, placement);
      return;
    }
    if (!io) {
      const offset = Math.max(
        0,
        Math.min(2000, Number(placement.options.lazyOffset) || 0),
      );
      io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const el = entry.target;
            io.unobserve(el);
            const queued = pendingLazy.get(el);
            pendingLazy.delete(el);
            if (queued && el.isConnected) fillSlot(el, queued);
          }
        },
        { rootMargin: `${offset}px 0px` },
      );
    }
    pendingLazy.set(marker, placement);
    io.observe(marker);
  };

  const scan = () => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      for (const key of Object.keys(pageCounts)) delete pageCounts[key];
    }

    const markers = document.querySelectorAll("[data-ad-slot]");
    for (const marker of markers) {
      if (marker.dataset.msAdBound === "1") continue;
      const key = marker.dataset.adSlot;
      if (!key) continue;
      marker.dataset.msAdBound = "1";

      const placement = bannersByKey.get(key);
      if (
        !placement ||
        !placement.active ||
        !placement.provider ||
        !providers.has(placement.provider)
      ) {
        marker.dataset.msAdState = "inactive";
        continue;
      }
      if (!matchesDevice(placement.deviceTargeting, mobile)) {
        marker.dataset.msAdState = "device";
        continue;
      }
      if (!matchesScope(placement.pageScope, location.pathname)) {
        marker.dataset.msAdState = "scope";
        continue;
      }
      if (!isScheduleActive(placement.schedule)) {
        marker.dataset.msAdState = "schedule";
        continue;
      }
      if (!canShowBanner(placement)) {
        marker.dataset.msAdState = "capped";
        continue;
      }
      if (!hasRenderableContent(placement)) {
        marker.dataset.msAdState = "unconfigured";
        continue;
      }

      if (placement.options && placement.options.lazyLoad === false) {
        fillSlot(marker, placement);
      } else {
        marker.dataset.msAdState = "lazy";
        enqueueLazy(marker, placement);
      }
    }
  };

  const scheduleScan = () => {
    if (scanTimer !== null) return;
    scanTimer = window.setTimeout(() => {
      scanTimer = null;
      scan();
    }, 120);
  };

  runAuto();
  scan();

  // Client-side navigations (next/link) and ad slots inserted by client
  // components are picked up automatically; removed slots disappear with
  // their wrapper because the wrapper lives inside the marker element.
  let observer = null;
  if (typeof MutationObserver !== "undefined" && document.body) {
    observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, { childList: true, subtree: true });
  }

  return () => {
    if (observer) observer.disconnect();
    if (io) io.disconnect();
    if (scanTimer !== null) window.clearTimeout(scanTimer);
    for (const timer of timers) window.clearTimeout(timer);
  };
}

/**
 * Client-side multi-provider web ad runtime.
 *
 * Mounted once in the root layout. The server HTML carries no ad markup and
 * no per-request ad decision — only empty `[data-ad-slot]` marker divs that
 * collapse to zero height. After the page load event (inside an idle
 * callback, so third-party scripts never inflate TBT/TTI), this component
 * fetches the same-origin `/api/ad-config` (15 s edge + browser cache, with a
 * 24 h fallback and build-time seed) and:
 *
 *   - runs active "auto" placements: AdSense Auto ads, Yandex/custom global
 *     scripts or a ClickAdilla one-tag;
 *   - fills active manual banner slots for AdSense display units, Yandex RTB
 *     blocks, custom HTML/JS or ClickAdilla zone code — fully controlled from
 *     the admin Ads Control Center (provider, unit ID, schedule, device
 *     targeting, page scope, lazy loading, frequency caps, alignment,
 *     margins, close button and "Ad" label).
 *
 * When ads are disabled (or no config is reachable) nothing is injected and
 * the site renders exactly as before.
 */
export default function AutoAds() {
  useEffect(() => {
    let cancelled = false;
    let idleId = null;
    let cleanup = null;

    async function boot() {
      try {
        const res = await fetch("/api/ad-config", {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !data || data.enabled !== true) return;
        cleanup = runAdRuntime(data);
      } catch {
        // Ad config unreachable: keep ads off rather than showing ads the
        // dashboard may have disabled.
      }
    }

    // Third-party ad runtimes are heavy; waiting for the load event + an idle
    // callback keeps them out of the hydration/critical path. The 4 s cap
    // guarantees ads still appear promptly on busy devices.
    const idle = (cb) => {
      if (typeof window.requestIdleCallback === "function") {
        return window.requestIdleCallback(cb, { timeout: 4000 });
      }
      return setTimeout(cb, 2000);
    };

    let startTimer = null;
    const start = () => {
      if (cancelled) return;
      idleId = idle(() => {
        if (!cancelled) boot();
      });
    };

    if (document.readyState === "complete") {
      startTimer = setTimeout(start, 0);
    } else {
      window.addEventListener("load", start, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", start);
      if (startTimer !== null) clearTimeout(startTimer);
      if (cleanup) cleanup();
      if (idleId === null) return;
      if (typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      } else {
        clearTimeout(idleId);
      }
    };
  }, []);

  return null;
}
