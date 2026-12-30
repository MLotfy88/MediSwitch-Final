"use client";

import { useEffect } from "react";
import { ADSENSE_CLIENT } from "../lib/adsense";

const SCRIPT_ID = "mediswitch-adsense";

function loadAdsenseScript() {
  if (typeof document === "undefined") return;
  if (document.getElementById(SCRIPT_ID)) return;
  // AdSense may have been loaded by a previous SPA navigation or another
  // integration; avoid injecting the script twice.
  const existing = document.querySelector(
    'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]',
  );
  if (existing) return;
  const script = document.createElement("script");
  script.id = SCRIPT_ID;
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
    ADSENSE_CLIENT,
  )}`;
  document.head.appendChild(script);
}

/**
 * AdSense Auto ads only (no manual <ins> units).
 *
 * The server HTML carries no ad markup and no per-request ad decision, so
 * pre-rendered pages never need to be rebuilt when an ad switch changes.
 * The browser asks the same-origin /api/ad-config route (15s edge + browser
 * cache, with the build-time seed fallback) which mirrors the dashboard's
 * ads_master_enabled + banner_enabled switches, and only then injects the
 * async AdSense script. Google Auto ads chooses the placements.
 */
export default function AutoAds() {
  useEffect(() => {
    let cancelled = false;
    let idleId = null;

    async function boot() {
      try {
        const res = await fetch("/api/ad-config", {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data && data.adsEnabled === true) {
          loadAdsenseScript();
        }
      } catch {
        // Ad config unreachable: keep ads off rather than showing ads the
        // dashboard may have disabled.
      }
    }

    // The AdSense runtime is ~250 KB of third-party JS. Waiting for the load
    // event + an idle callback keeps it out of the hydration/critical path so
    // it no longer inflates TBT/TTI in field and lab metrics; the 4 s cap
    // guarantees ads still appear promptly on busy devices.
    const idle = (cb) => {
      if (typeof window.requestIdleCallback === "function") {
        return window.requestIdleCallback(cb, { timeout: 4000 });
      }
      return setTimeout(cb, 2000);
    };

    const start = () => {
      if (cancelled) return;
      idleId = idle(() => {
        if (!cancelled) boot();
      });
    };

    if (document.readyState === "complete") {
      start();
    } else {
      window.addEventListener("load", start, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", start);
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
