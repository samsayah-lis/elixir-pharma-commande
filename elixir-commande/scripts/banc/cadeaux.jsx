// Entrée Vite de développement uniquement, absente du build de production.
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../src/styles/tokens.css";
import tokenStyles from "../../src/styles/tokens.css?raw";
const darkTokens = tokenStyles.match(/@media screen and \(prefers-color-scheme: dark\)\s*{\s*:root\s*{([\s\S]*?)}/)?.[1] || "";
import GroupOrders from "../../src/components/GroupOrders.jsx";
import AdminGifts from "../../src/components/AdminGifts.jsx";
import { Dashboard } from "../../src/components/AdminGroupPurchases.jsx";

const scenarios = ["sans", "ouverture", "cours", "references", "petite", "maximum", "repeat", "individuel", "clos", "sans-image", "sans-remise"];
function Banc() {
  const [scenario, setScenario] = useState(new URLSearchParams(location.search).get("etat") || "cours");
  const [mode, setMode] = useState("pharmacie"), [dark, setDark] = useState(false), [locked, setLocked] = useState(false);
  const [detail, setDetail] = useState(null), [form, setForm] = useState(null), [error, setError] = useState("");
  useEffect(() => {
    let alive = true; setDetail(null); setError("");
    const load = async () => {
      await fetch(`/banc-gp?cadeaux=${encodeURIComponent(scenario)}`);
      const r = await fetch("/.netlify/functions/gp-admin", { method: "POST", body: JSON.stringify({ action: "banc_detail" }) });
      if (!r.ok) throw new Error("Banc indisponible");
      const d = await r.json(); if (alive) { setDetail(d); setForm(d.op); }
    };
    load().catch(e => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [scenario]);
  const call = async body => {
    const r = await fetch("/.netlify/functions/gp-admin", { method: "POST", body: JSON.stringify(body) });
    const data = await r.json(); if (!r.ok) throw new Error(data.error); return data;
  };
  return <main className={dark ? undefined : "ex-clair"} data-theme={dark ? "dark" : "light"} style={{ minHeight: "100vh", background: "var(--surface)", color: "var(--ink)", padding: 14 }}>
    {dark && <style>{`:root{${darkTokens}}`}</style>}
    <div style={{ maxWidth: 1050, margin: "auto", minWidth: 0 }}>
      <h1 style={{ fontSize: 22 }}>Cadeaux — données fictives</h1>
      <nav style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
        <label>État <select value={scenario} onChange={e => setScenario(e.target.value)}>{scenarios.map(x => <option key={x}>{x}</option>)}</select></label>
        <label>Vue <select value={mode} onChange={e => setMode(e.target.value)}><option value="pharmacie">Pharmacie</option><option value="pour">Saisie Elixir</option><option value="admin">Éditeur et suivi admin</option></select></label>
        <label><input type="checkbox" checked={dark} onChange={e => setDark(e.target.checked)} /> Thème sombre</label>
        {mode === "admin" && <label><input type="checkbox" checked={locked} onChange={e => setLocked(e.target.checked)} /> Cadeaux figés</label>}
      </nav>
      {error && <p role="alert">{error}</p>}
      {detail && (mode === "admin" ? <>
        <AdminGifts key={scenario} op={form} lines={detail.lines} setForm={setForm} disabled={locked}
          call={async () => ({ products: {} })} adminFetch={async () => { throw new Error("Banc : aucun envoi au stockage réel."); }} />
        <Dashboard detail={detail} />
      </> : <GroupOrders key={`${scenario}-${mode}`} pour={mode === "pour" ? { odooId: "9100", nom: "Pharmacie fictive", call } : null} />)}
    </div>
  </main>;
}
createRoot(document.getElementById("root")).render(<Banc />);
