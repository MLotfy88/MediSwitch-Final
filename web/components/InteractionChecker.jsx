"use client";

import { useState } from "react";
import { api } from "../lib/site";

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
    setSelected((prev) => [...prev, drug]);
    setOptions([]);
    setQuery("");
    setSearched(false);
    check([...selected, drug]);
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
          api(`/api/interactions?med_id=${encodeURIComponent(d.id)}&limit=100`, 0).catch(() => []),
        ),
      );
      // Interactions whose BOTH ingredients match two of the selected drugs'
      // actives are the direct pair hits; the rest are informational.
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

  return (
    <div>
      <form onSubmit={searchDrugs} className="search-bar" style={{ padding: "4px 16px 10px" }}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث وأضف دواء (كرر لعدة أدوية)…"
        />
        <button type="submit">إضافة</button>
      </form>

      {selected.length ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "0 16px 8px" }}>
          {selected.map((d) => (
            <span
              key={d.id}
              className="drug-card"
              style={{ padding: "6px 10px", display: "inline-flex", alignItems: "center", gap: 8 }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 700 }}>{d.trade_name}</span>
              <button
                onClick={() => removeDrug(d.id)}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--danger)",
                  cursor: "pointer",
                  fontWeight: 800,
                  fontSize: 14,
                }}
                aria-label="إزالة"
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {options.length ? (
        <div style={{ padding: "0 16px 10px" }}>
          {options.map((d) => (
            <button
              key={d.id}
              onClick={() => addDrug(d)}
              className="drug-card"
              style={{ width: "100%", marginBottom: 8, textAlign: "right", cursor: "pointer", fontFamily: "inherit" }}
            >
              <div className="name">{d.trade_name}</div>
              <div className="ar-name">
                {d.arabic_name} {d.active ? `— ${d.active}` : ""}
              </div>
            </button>
          ))}
        </div>
      ) : null}

      {loading ? <div className="empty-state">جاري الفحص…</div> : null}

      {!loading && searched && selected.length >= 2 ? (
        interactions.length ? (
          <section className="section">
            {interactions
              .filter((i) => i.bothSelected)
              .map((item) => (
                <div
                  key={`pair-${item.id}`}
                  className="drug-card"
                  style={{ borderLeft: "4px solid var(--danger)", marginBottom: 10 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <div className="name" style={{ fontSize: 13.5 }}>
                      {item.ingredient1} + {item.ingredient2}
                    </div>
                    <span className={`badge ${severityClass(item.severity)}`}>{item.severity}</span>
                  </div>
                  {item.arabic_effect && item.arabic_effect !== "None" ? (
                    <div style={{ fontSize: 13, marginTop: 4, color: "var(--muted-foreground)" }}>
                      {item.arabic_effect}
                    </div>
                  ) : null}
                </div>
              ))}
            {interactions.filter((i) => !i.bothSelected).length ? (
              <>
                <h2 className="section-title" style={{ marginTop: 14 }}>
                  تفاعلات مرتبطة بالأدوية المختارة
                </h2>
                {interactions
                  .filter((i) => !i.bothSelected)
                  .slice(0, 20)
                  .map((item) => (
                    <div key={`info-${item.id}`} className="drug-card" style={{ marginBottom: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <div className="name" style={{ fontSize: 13 }}>
                          {item.ingredient1} + {item.ingredient2}
                        </div>
                        <span className={`badge ${severityClass(item.severity)}`}>{item.severity}</span>
                      </div>
                    </div>
                  ))}
              </>
            ) : null}
          </section>
        ) : (
          <div className="empty-state">
            ✅ لا توجد تفاعلات مسجلة بين الأدوية المختارة في قاعدة البيانات.
          </div>
        )
      ) : null}

      {!searched && selected.length < 2 ? (
        <div className="empty-state">
          أضف دواءين على الأقل لبدء فحص التفاعلات بينهما.
        </div>
      ) : null}
    </div>
  );
}
