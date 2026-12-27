"use client";

import { useState } from "react";
import { api } from "../lib/site";
import { SearchIcon, XIcon, PlusIcon } from "./Icons";

/**
 * Web port of InteractionCheckerScreen: pick several medicines, then list the
 * recorded interactions for each selected medicine's active ingredient,
 * highlighting pairs that both appear in the selection.
 */
export default function InteractionChecker() {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState([]);
  const [selected, setSelected] = useState([]);
  const [interactions, setInteractions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  async function searchDrugs(e) {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const data = await api(`/api/web/search?q=${encodeURIComponent(query)}&limit=10`, 600);
      setOptions(data.results || []);
    } catch {
      setOptions([]);
    }
    setLoading(false);
  }

  function addDrug(drug) {
    if (selected.some((d) => String(d.id) === String(drug.id))) return;
    const next = [...selected, drug];
    setSelected(next);
    setOptions([]);
    setQuery("");
    check(next);
  }

  function removeDrug(id) {
    const next = selected.filter((d) => String(d.id) !== String(id));
    setSelected(next);
    check(next);
  }

  async function check(drugs) {
    if (drugs.length < 2) {
      setInteractions([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      const results = await Promise.all(
        drugs.map((d) =>
          api(`/api/interactions?med_id=${encodeURIComponent(d.id)}&limit=100&v=2`, 0).catch(() => []),
        ),
      );
      const actives = new Set(
        drugs.map((d) => (d.active || "").toLowerCase().trim()).filter(Boolean),
      );
      const all = [];
      const seen = new Set();
      results.flat().forEach((item) => {
        const key = `${item.ingredient1}|${item.ingredient2}`;
        if (seen.has(key)) return;
        seen.add(key);
        const a = (item.ingredient1 || "").toLowerCase();
        const b = (item.ingredient2 || "").toLowerCase();
        const bothSelected = actives.has(a) && actives.has(b) && a !== b;
        all.push({ ...item, bothSelected });
      });
      all.sort((x, y) => (y.bothSelected ? 1 : 0) - (x.bothSelected ? 1 : 0));
      setInteractions(all.slice(0, 60));
    } catch {
      setInteractions([]);
    }
    setLoading(false);
  }

  function severityClass(severity) {
    const s = String(severity || "").toLowerCase();
    if (s.includes("major") || s.includes("contraindicated")) return "major";
    if (s.includes("moderate")) return "moderate";
    if (s.includes("minor")) return "minor";
    return "unknown";
  }

  const pairHits = interactions.filter((i) => i.bothSelected);
  const relatedHits = interactions.filter((i) => !i.bothSelected);

  return (
    <div>
      <form onSubmit={searchDrugs} className="search-card picker-search" style={{ margin: "0 16px 12px" }}>
        <SearchIcon size={21} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث وأضف دواء..."
          aria-label="ابحث وأضف دواء"
          autoComplete="off"
        />
        <button type="submit" className="search-filter-btn" aria-label="Add medicine" title="Add medicine">
          <PlusIcon size={21} />
        </button>
      </form>

      {selected.length ? (
        <div className="chips-row">
          {selected.map((d) => (
            <span key={d.id} className="chip">
              {d.trade_name}
              <button onClick={() => removeDrug(d.id)} aria-label={`Remove ${d.trade_name}`}>
                <XIcon size={14} />
              </button>
            </span>
          ))}
          {selected.length >= 2 ? (
            <button
              type="button"
              className="chip-clear"
              onClick={() => {
                setSelected([]);
                setInteractions([]);
                setSearched(false);
              }}
            >
              مسح الكل
            </button>
          ) : null}
        </div>
      ) : null}

      {options.length ? (
        <div className="picker-list">
          {options.map((d) => (
            <button key={d.id} onClick={() => addDrug(d)} className="picker-item">
              <div className="name">{d.trade_name}</div>
              <div className="sub">
                {d.arabic_name}
                {d.active ? ` — ${d.active}` : ""}
              </div>
            </button>
          ))}
        </div>
      ) : null}

      {loading ? <div className="empty-state">Checking...</div> : null}

      {!loading && searched && selected.length >= 2 ? (
        interactions.length ? (
          <>
            <div className="ix-summary" role="status">
              <span className="s-item s-major">
                خطيرة <b>{interactions.filter((i) => severityClass(i.severity) === "major").length}</b>
              </span>
              <span className="s-item s-moderate">
                متوسطة{" "}
                <b>{interactions.filter((i) => severityClass(i.severity) === "moderate").length}</b>
              </span>
              <span className="s-item s-minor">
                بسيطة <b>{interactions.filter((i) => severityClass(i.severity) === "minor").length}</b>
              </span>
              <span className="s-item s-total">الإجمالي {interactions.length}</span>
            </div>

            {pairHits.length ? (
              <section className="cards-col">
                <div className="section-head" style={{ padding: 0, marginBottom: 2 }}>
                  <div className="titles">
                    <h2 style={{ fontSize: 15, fontFamily: "Cairo, sans-serif" }}>
                      تفاعلات بين الأدوية المختارة
                    </h2>
                  </div>
                </div>
                {pairHits.map((item) => (
                  <div key={`pair-${item.id}`} className="ix-card pair" style={{ marginBottom: 0 }}>
                    <div className="ix-top">
                      <div className="ix-name">
                        {item.ingredient1} + {item.ingredient2}
                      </div>
                      <span className={`badge ${severityClass(item.severity)}`}>{item.severity}</span>
                    </div>
                    {item.arabic_effect && item.arabic_effect !== "None" ? (
                      <div className="ix-body">{item.arabic_effect}</div>
                    ) : null}
                  </div>
                ))}
              </section>
            ) : null}

            {relatedHits.length ? (
              <section className="cards-col" style={{ marginTop: 16 }}>
                <div className="section-head" style={{ padding: 0, marginBottom: 2 }}>
                  <div className="titles">
                    <h2 style={{ fontSize: 15, fontFamily: "Cairo, sans-serif" }}>
                      تفاعلات مرتبطة (مادة واحدة مختارة)
                    </h2>
                  </div>
                </div>
                {relatedHits.slice(0, 20).map((item) => (
                  <div key={`info-${item.id}`} className="ix-card" style={{ marginBottom: 0 }}>
                    <div className="ix-top">
                      <div className="ix-name">
                        {item.ingredient1} + {item.ingredient2}
                      </div>
                      <span className={`badge ${severityClass(item.severity)}`}>{item.severity}</span>
                    </div>
                  </div>
                ))}
              </section>
            ) : null}

            {!pairHits.length && !relatedHits.length ? (
              <div className="empty-state" style={{ fontFamily: "Cairo, sans-serif" }}>
                لا توجد تفاعلات مسجلة بين الأدوية المختارة.
              </div>
            ) : null}
          </>
        ) : (
          <div className="empty-state" style={{ fontFamily: "Cairo, sans-serif" }}>
            لا توجد تفاعلات مسجلة بين الأدوية المختارة.
          </div>
        )
      ) : null}

      {!searched && selected.length < 2 ? (
        <div className="empty-state" style={{ fontFamily: "Cairo, sans-serif" }}>
          أضف دواءين على الأقل لفحص التفاعلات بينهما.
        </div>
      ) : null}
    </div>
  );
}
