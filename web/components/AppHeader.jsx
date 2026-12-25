"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  BellIcon,
  RefreshIcon,
  HomeIcon,
  SearchIcon,
  HistoryIcon,
  HeartIcon,
  UserIcon,
  BookOpenIcon,
  HelpCircleIcon,
} from "./Icons";
import ThemeToggle from "./ThemeToggle";
import { formatShortDate } from "../lib/format";
import { API_BASE } from "../lib/site";
import fallback from "../data/fallback.json";

const FALLBACK_DATE = formatShortDate(fallback.generated_at);

const NAV_ITEMS = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/search", label: "Search", Icon: SearchIcon },
  { href: "/history", label: "History", Icon: HistoryIcon },
  { href: "/favorites", label: "Favorites", Icon: HeartIcon },
  { href: "/profile", label: "Profile", Icon: UserIcon },
  { href: "/blog", label: "Blog", Icon: BookOpenIcon },
  { href: "/faq", label: "FAQ", Icon: HelpCircleIcon },
];

export default function AppHeader({ lastUpdate = "", todayUpdates = null }) {
  const pathname = usePathname() || "/";
  const [notifOpen, setNotifOpen] = useState(false);
  const [dateLabel, setDateLabel] = useState(FALLBACK_DATE);
  const [liveStats, setLiveStats] = useState(null);

  useEffect(() => {
    if (lastUpdate) {
      const formatted = formatShortDate(lastUpdate);
      if (formatted) setDateLabel(formatted);
    }
  }, [lastUpdate]);

  useEffect(() => {
    if (lastUpdate) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/web/stats`, {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const payload = await res.json();
        const data = payload && payload.data;
        if (!data || cancelled) return;
        const formatted = formatShortDate(data.last_update || "");
        if (formatted) setDateLabel(formatted);
        if (Number.isFinite(Number(data.today_updates))) {
          setLiveStats(data);
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [lastUpdate]);

  const updates =
    todayUpdates === null || todayUpdates === undefined
      ? liveStats
        ? Number(liveStats.today_updates) || 0
        : fallback.today_updates || 0
      : todayUpdates;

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

      <nav className="desktop-nav" aria-label="Primary navigation">
        {NAV_ITEMS.map(({ href, label, Icon }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={active ? "active" : ""}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={16} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="header-actions">
        <ThemeToggle />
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
