"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import { getFavorites } from "../../lib/store";
import { formatPrice } from "../../lib/site";

export default function FavoritesPage() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    setItems(getFavorites());
    function onFocus() {
      setItems(getFavorites());
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  return (
    <>
      <AppHeader />
      <main style={{ paddingBottom: 10 }}>
        <div className="section">
          <h2 className="section-title" style={{ marginBottom: 0 }}>
            ❤️ المفضلة
          </h2>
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
          <div className="empty-state">
            مفيش أدوية في المفضلة — افتح أي دواء واضغط ❤️ لإضافته.
          </div>
        )}
      </main>
    </>
  );
}
