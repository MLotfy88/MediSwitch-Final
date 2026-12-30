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

    (async () => {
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
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
