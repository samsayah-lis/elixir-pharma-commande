import React, { useState, useEffect, useMemo } from "react";
import { DEMO } from "../demo/actif.js";
import { T, R, tone, ui, fmtEur } from "../theme.js";
import { Icone } from "../icons.jsx";
import { Chargement } from "./ui/EtatVide.jsx";

// ── CROSS-SELL : "Les pharmacies qui commandent X commandent aussi Y" ──
// Refonte charte (lot 6) : carte neutre (paper, filet), pertinence en ton info (menthe + sarcelle), « Ajouter » en
// pastille pétrole ; la couleur verte passée par le panier (accent) n'est plus utilisée. Recherche et onAdd inchangés.
const TON_PERTINENCE = tone("info");
// Nom, prix et photo viennent du catalogue de la pharmacie (demande de Zineb du 13/12/2026 : un CIP seul « ne sert à
// rien ») : le serveur ne connaît que les noms des menus fixes, pas ceux des offres promo. Un produit absent du catalogue
// affiché ne peut pas être ajouté (onAdd range la quantité dans un menu) : il n'est pas proposé.
export default function CrossSellBanner({ cartCips = [], onAdd, catalogue }) {
  const [recs, setRecs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState(new Set());
  // Clé stable PAR VALEUR : le compte à rebours re-rend App chaque seconde, donc
  // cartCips change de référence à chaque render. Sans clé stable, l'effet ci-dessous
  // refetchait ml-recommend ~1×/s en continu. On ne relance que si l'ensemble change.
  const cipsKey = useMemo(() => [...new Set(cartCips.filter(Boolean))].sort().join(","), [cartCips]);

  useEffect(() => {
    const uniqueCips = cipsKey ? cipsKey.split(",") : [];
    if (uniqueCips.length === 0) { setRecs([]); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const all = await Promise.all(
          uniqueCips.slice(0, 5).map(async cip => {
            const res = await fetch(`/.netlify/functions/ml-recommend?cip=${cip}&limit=3`);
            const d = await res.json();
            return (d.recommendations || []).map(r => ({ ...r, sourceCip: cip }));
          })
        );
        if (cancelled) return;
        const seen = new Set(uniqueCips);
        const deduped = [];
        for (const r of all.flat().sort((a, b) => b.lift - a.lift)) {
          if (!seen.has(r.cip) && !dismissed.has(r.cip)) { seen.add(r.cip); deduped.push(r); }
        }
        setRecs(deduped);
      } catch (e) { console.warn("[cross-sell]", e.message); }
      finally { if (!cancelled) setLoading(false); }
    }, 800);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [cipsKey, dismissed]);

  const fiche = (cip) => { for (const c of Object.values(catalogue || {})) { const p = (c.products || []).find(x => x.cip === cip); if (p) return p; } return null; };
  const visibles = recs.map(r => { const p = fiche(r.cip); return p && { ...r, name: p.name || r.name, pn: p.pn ?? r.pn, image_url: p.image_url || r.image_url }; }).filter(r => r && r.name).slice(0, 4);
  if (visibles.length === 0 && !(loading && recs.length === 0)) return null;

  return (
    <section aria-label="Produits complémentaires" style={{ background: T.paper, border: `1px solid ${T.line}`, borderRadius: R.m, padding: "14px 16px", marginTop: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10 }}>
        <Icone nom="ampoule" taille={18} style={{ color: T.teal, marginTop: 1 }} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: T.ink }}>Produits complémentaires</div>
          <div style={{ fontSize: 11, color: T.inkMute, marginTop: 1 }}>{DEMO ? "Suggestions d'exemple" : "Basé sur les commandes d'autres pharmacies"}</div>
        </div>
      </div>
      {loading && recs.length === 0 ? (
        <Chargement compact texte="Recherche de recommandations…" style={{ fontSize: 12, padding: "8px 0" }} />
      ) : (
        <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>
          {visibles.map(rec => (
            <div key={rec.cip} style={{ background: T.surface, borderRadius: R.s, padding: "10px 12px", minWidth: 168, maxWidth: 200, border: `1px solid ${T.line}`, display: "flex", flexDirection: "column", gap: 6, flexShrink: 0 }}>
              {rec.image_url && <img className="ex-clair" src={rec.image_url} alt="" draggable={false} style={{ width: "100%", height: 60, objectFit: "contain", borderRadius: 6, background: T.surface }} />}
              <div style={{ fontWeight: 600, fontSize: 12, color: T.ink, lineHeight: 1.3, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{rec.name}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 700, lineHeight: 1.4, color: TON_PERTINENCE.fg, background: TON_PERTINENCE.bg, borderRadius: R.pill, padding: "1px 8px" }}>
                  {rec.lift >= 3 ? "Très pertinent" : rec.lift >= 2 ? "Pertinent" : "Suggéré"}
                </span>
              </div>
              {rec.pn != null && <div className="num" style={{ fontSize: 14, fontWeight: 700, color: T.ink }}>{fmtEur(rec.pn)}</div>}
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: "auto" }}>
                {/* 36 px sous 768 px (ex-suggestion-btn, lot 9) */}
                <button className="ex-btn-petrole ex-suggestion-btn" onClick={() => onAdd?.(rec.cip, 1)} aria-label={`Ajouter ${rec.name} au panier`}
                  style={{ ...ui.btn("primaire", "s"), background: undefined, color: undefined, flex: 1, height: 30, padding: "0 10px", fontSize: 12, gap: 4 }}>
                  <Icone nom="plus" taille={14} epaisseur={2.4} />Ajouter
                </button>
                <button className="ex-btn-discret ex-suggestion-btn" onClick={() => setDismissed(p => new Set([...p, rec.cip]))} title="Masquer" aria-label={`Masquer ${rec.name}`}
                  style={{ width: 28, height: 28, padding: 0, border: "none", borderRadius: R.pill, cursor: "pointer", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Icone nom="fermer" taille={14} epaisseur={2.4} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
