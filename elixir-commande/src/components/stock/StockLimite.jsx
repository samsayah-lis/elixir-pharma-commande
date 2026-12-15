import React, { useEffect, useRef, useState } from "react";
import { needsJustif, qtyByCip } from "../../lab-justif-client.js";
import { estPeremption } from "../../peremption-panier.js";
import { cipsRupture, depassementsStock } from "../../stock-limite.js";
import { Icone } from "../../icons.jsx";
import { tone, ui, R } from "../../theme.js";

// Toute la lecture reste dans le module du panier. Une réponse ancienne ne remplace jamais la demande courante.
export function Controle({ items, promos, justifs, regle, appel, identite, statut, onEtat }) {
  const [etat, setEtat] = useState({});
  const dernier = useRef({ at: 0 }), precedent = useRef(statut), courant = useRef(null);
  const totaux = qtyByCip(items.filter(i => !estPeremption(i)));
  const forces = cipsRupture(promos);
  const exempts = new Set(promos.filter(p => p.active && p.sansStock).flatMap(p => (p.products || []).map(x => x.cip)));
  const lignes = items.filter(i => i.cip && !i.supplierCode && !i.supplier_code && !i.justif && (!exempts.has(i.cip) || forces.has(String(i.cip)))
    && (estPeremption(i) || !needsJustif(i, justifs, totaux)));
  const signature = JSON.stringify(lignes.map(i => [i.key, i.cip, i.qty]));
  const cle = `${identite}|${signature}`;
  courant.current = cle;
  useEffect(() => {
    let actif = true, timer;
    const force = precedent.current && !["sending", "success"].includes(statut);
    precedent.current = statut;
    if (statut === "success" || statut === "sending") return;
    const lire = async () => {
      dernier.current = { at: Date.now(), identite };
      try {
        const totals = qtyByCip(lignes);
        const demandes = Object.entries(totals).map(([cip, qty]) => ({ cip, qty }));
        const stock = {};
        for (let k = 0; k < demandes.length; k += 300) {
          const r = await appel("/.netlify/functions/stock-limite", { method: "POST", body: JSON.stringify({ lignes: demandes.slice(k, k + 300) }), signal: AbortSignal.timeout(12000) });
          if (!r.ok) throw new Error("Stock illisible");
          Object.assign(stock, (await r.json()).stock || {});
        }
        if (actif && courant.current === cle) setEtat({ identite, stock });
      } catch { if (actif && courant.current === cle) setEtat({}); }
    };
    const attente = force || dernier.current.identite !== identite ? 0 : Math.max(0, 60000 - (Date.now() - dernier.current.at));
    timer = setTimeout(lire, attente);
    return () => { actif = false; clearTimeout(timer); };
  }, [cle, statut, appel]); // eslint-disable-line react-hooks/exhaustive-deps
  const resultat = JSON.stringify(statut !== "success" && etat.identite === identite ? depassementsStock(lignes, etat.stock, i => regle(i.cip) || {}) : {});
  useEffect(() => { onEtat(JSON.parse(resultat)); }, [resultat, onEtat]);
  return null;
}
const style = { marginTop: 8, padding: "7px 10px", borderRadius: R.s, fontSize: 12, lineHeight: 1.45, background: tone("danger").bg, color: tone("danger").fg };
export function Encart({ max, onQte }) {
  return <div style={style} role="alert">
    <strong>{max > 0 ? `Stock insuffisant : ${max} disponibles` : "Rupture de stock : ce produit ne peut pas être commandé pour l'instant"}</strong>{" "}
    <button className="ex-btn-danger-ligne" style={ui.btn("ligne", "s")} onClick={() => onQte(max)}>{max > 0 ? `Ramener à ${max}` : "Retirer"}</button>
  </div>;
}
export function Alerte() {
  return <div role="alert" style={{ ...style, marginBottom: 10 }}>Stock insuffisant : ajustez ou retirez les lignes signalées pour envoyer la commande.</div>;
}

// Affichage existant déplacé pour tenir le budget du bundle initial.
export function AlerteQuota({ over, encart, ligneEncart }) {
  return (<div role="alert" style={{ ...encart("danger"), ...ligneEncart, gap: 8, marginTop: 0, marginBottom: 10, fontWeight: 600 }}>
                      <Icone nom="cadenas" taille={16} style={{ marginTop: 1 }} />
                      <span>Contingentement dépassé : {over.map(o => `${o.name} (${o.qty} demandés, reste ${o.remaining})`).join(" ; ")}. Ajustez ces lignes pour envoyer la commande.</span>
                    </div>);
}
