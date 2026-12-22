"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import { getHistory, clearHistory } from "../../lib/store";
import { formatPrice } from "../../lib/site";

export default function HistoryPage() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    setItems(getHistory());
  }, []);

  return (
    <>
      <AppHeader />
      <main style={{ paddingBottom: 10 }}>
        <div className="section" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="section-title" style={{ marginBottom: 0 }}>
            🕘 السجل — آخر ما شاهدته
          </h2>
          {items.length ? (
            <button
              onClick={() => {
                clearHistory();
                setItems([]);
              }}
              style={{
                background: "none",
                border: "1px solid var(--border)",
                borderRadius: 10,
                color: "var(--danger)",
                fontFamily: "inherit",
                fontSize: 12,
                padding: "5px 12px",
                cursor: "pointer",
              }}
            >
              مسح السجل
            </button>
          ) : null}
        </div>

        {items.length ? (
          <section className="section">
            <div className="cards-col">
              {items.map((drug) => (
                <Link key={drug.id} href={`/drug/${drug.id}`} className="drug-card">
                  <div className="name">{drug.trade_name}</div>
                  <div className="ar-name">{drug.arabic_name}</div>
                  <div className="price-row">
                    <span className="price-now">
                      {formatPrice(drug.price)} <span className="egp">ج.م</span>
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : (
          <div className="empty-state">السجل فاضي — افتح أي دواء وهيتسجل هنا تلقائيًا.</div>
        )}
      </main>
    </>
  );
}
