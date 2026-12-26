"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import DrugCard from "../../components/DrugCard";
import { getFavorites } from "../../lib/store";
import { HeartIcon } from "../../components/Icons";

export default function FavoritesClient() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    setItems(getFavorites());
    function onFocus() {
      setItems(getFavorites());
    }
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onFocus);
    };
  }, []);

  return (
    <>
      <AppHeader />
      <div className="section-head" style={{ paddingTop: 18 }}>
        <span className="icon-tile tone-red">
          <HeartIcon size={20} filled />
        </span>
        <div className="titles">
          <h1 style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.2 }}>Favorites</h1>
          <p>Your saved medicines</p>
        </div>
      </div>

      {items.length ? (
        <section className="cards-col">
          {items.map((drug) => (
            <DrugCard key={drug.id} drug={drug} />
          ))}
        </section>
      ) : (
        <div className="empty-state">
          No favorite medicines yet — open any medicine and tap the heart to save it here.
          <br />
          <Link href="/search" className="empty-cta">
            Find a medicine
          </Link>
        </div>
      )}
    </>
  );
}
