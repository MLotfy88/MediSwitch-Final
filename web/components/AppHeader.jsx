"use client";

import Link from "next/link";
import ThemeToggle from "./ThemeToggle";
import { api } from "../lib/site";
import { useState } from "react";

export default function AppHeader() {
  const [syncing, setSyncing] = useState(false);

  async function refresh() {
    if (syncing) return;
    setSyncing(true);
    try {
      await api("/api/web/recent?limit=1", 0);
    } catch {}
    setSyncing(false);
    window.location.reload();
  }

  return (
    <header className="app-header">
      <Link href="/" className="logo">
        Medi<span>Switch</span>
      </Link>
      <div className="header-actions">
        <button
          className="icon-btn"
          onClick={refresh}
          aria-label="تحديث"
          title="تحديث البيانات"
          style={syncing ? { opacity: 0.4 } : undefined}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            style={syncing ? { animation: "spin 1s linear infinite" } : undefined}>
            <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
            <path d="M21 3v5h-5" />
            <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
            <path d="M3 21v-5h5" />
          </svg>
        </button>
        <ThemeToggle />
      </div>
      <style jsx>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </header>
  );
}
