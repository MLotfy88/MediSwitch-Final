"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BellIcon, RefreshIcon } from "./Icons";
import { formatShortDate } from "../lib/format";
import fallback from "../data/fallback.json";

const FALLBACK_DATE = formatShortDate(fallback.generated_at);

export default function AppHeader({ lastUpdate = "", todayUpdates = null }) {
  const [syncing, setSyncing] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [dateLabel, setDateLabel] = useState(FALLBACK_DATE);

  useEffect(() => {
    if (lastUpdate) {
      const formatted = formatShortDate(lastUpdate);
      if (formatted) setDateLabel(formatted);
    }
  }, [lastUpdate]);

  function refresh() {
    if (syncing) return;
    setSyncing(true);
    try {
      sessionStorage.removeItem("mediswitch_refresh_at");
    } catch {}
    window.setTimeout(() => {
      window.location.reload();
    }, 350);
  }

  const updates = todayUpdates === null || todayUpdates === undefined ? fallback.today_updates || 0 : todayUpdates;

  return (
    <header className="app-header">
      <Link href="/" className="brand" aria-label="MediSwitch home">
        <span className="brand-logo">
          <img src="/icon-512.png" alt="" width="54" height="54" />
        </span>
        <span className="brand-text">
          <span className="brand-title">MediSwitch</span>
          <span className="brand-sub" title="Last database update">
            <RefreshIcon size={13} />
            {dateLabel}
          </span>
        </span>
      </Link>
      <div className="header-actions">
        <button
          className={`icon-btn ${syncing ? "spinning" : ""}`}
          onClick={refresh}
          aria-label="Refresh data"
          title="Refresh data"
        >
          <RefreshIcon size={21} />
        </button>
        <button
          className="icon-btn"
          onClick={() => setNotifOpen((v) => !v)}
          aria-label="Notifications"
          title="Notifications"
          aria-expanded={notifOpen}
        >
          <BellIcon size={21} />
        </button>
        {notifOpen ? (
          <>
            <button
              className="notif-backdrop"
              aria-label="Close notifications"
              onClick={() => setNotifOpen(false)}
            />
            <div className="notif-pop" role="dialog" aria-label="Notifications">
              <h4>Notifications</h4>
              <p>
                Prices are checked against the public DwaPrices catalog continuously.
                The database is updated automatically.
              </p>
              <span className="notif-badge">
                +{Number(updates).toLocaleString("en-US")} updates today
              </span>
            </div>
          </>
        ) : null}
      </div>
    </header>
  );
}
