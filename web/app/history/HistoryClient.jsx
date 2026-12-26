"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppHeader from "../../components/AppHeader";
import DrugCard from "../../components/DrugCard";
import { getHistory, clearHistory } from "../../lib/store";
import { HistoryIcon, TrashIcon } from "../../components/Icons";

export default function HistoryClient() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    setItems(getHistory());
    function onFocus() {
      setItems(getHistory());
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  return (
    <>
      <AppHeader />
      <div className="section-head" style={{ paddingTop: 18 }}>
        <span className="icon-tile tone-blue">
          <HistoryIcon size={20} />
        </span>
        <div className="titles">
          <h1 style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.2 }}>History</h1>
          <p>Recently viewed medicines</p>
        </div>
        {items.length ? (
          <button
            onClick={() => {
              clearHistory();
              setItems([]);
            }}
            className="see-all"
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--danger)" }}
          >
            <TrashIcon size={14} />
            Clear
          </button>
        ) : null}
      </div>

      {items.length ? (
        <section className="cards-col">
          {items.map((drug) => (
            <DrugCard key={drug.id} drug={drug} />
          ))}
        </section>
      ) : (
        <div className="empty-state">
          Your history is empty — open any medicine and it will be recorded here automatically.
          <br />
          <Link href="/search" className="empty-cta">
            Find a medicine
          </Link>
        </div>
      )}
    </>
  );
}
