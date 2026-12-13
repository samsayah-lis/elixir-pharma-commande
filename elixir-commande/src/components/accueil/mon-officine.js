// Résolution locale uniquement : les suggestions ne sont jamais une source de prix ou de stock.
import { produitDuCatalogue, nombre } from "./resolution.js";

export function cadence(s = {}) {
  const jours = v => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : null;
  const intervalle = jours(s.avg_interval_days), dernier = jours(s.days_since_last);
  return [intervalle === null ? "" : `Tous les ${intervalle} j`, dernier === null ? "" : dernier === 0 ? "Dernier achat aujourd'hui" : `Dernier achat il y a ${dernier} j`].filter(Boolean).join(" · ");
}

export function ligne(cip, catalogue, stockData = {}, extra = {}) {
  const trouve = produitDuCatalogue(catalogue, cip), p = trouve?.p;
  // menu sans mention de stock (précommande) : ni rupture ni état de stock, comme dans le menu lui-même
  const sansStock = !!(trouve && catalogue[trouve.catKey]?.sansStock);
  const stock = sansStock ? undefined : stockData[cip], rupture = stock?.dispo === 0 || stock?.dispo === false;
  const pn = p ? nombre(p.pn) : null;
  return { ...extra, cip, nom: p?.name || extra.nom || cip, labo: p?.labo || null,
    menu: trouve ? { key: trouve.catKey, label: trouve.label } : null,
    pn, pv: p ? nombre(p.pv) : null, pct: p ? Math.abs(nombre(p.pct) ?? 0) : null,
    tiers: p?.price_tiers || null, stock, rupture, commandable: !!p && pn > 0 && !rupture };
}

export function palier(tiers) {
  const t = (Array.isArray(tiers) ? tiers : []).filter(t => t && Number.isFinite(Number(t.min_qty)) && t.min_qty >= 2 && Number.isFinite(Number(t.price)) && t.price > 0).sort((a, b) => a.min_qty - b.min_qty)[0];
  return t ? `${Number(t.price).toFixed(2).replace(".", ",")} € dès ${t.min_qty}` : null;
}

export function listes({ renouveler = [], retours = [], attente = [], favoris = new Set(), masques = new Set() } = {}, catalogue = {}, stockData = {}) {
  const uniques = items => [...new Map(items.filter(x => x.cip).map(x => [x.cip, x])).values()];
  const revenus = new Set(retours.filter(s => s?.retour).flatMap(s => [s.cip, s.retour_cip]));
  const qte = v => Number.isFinite(Number(v)) ? Math.max(1, Math.round(Number(v))) : 1;
  return {
    renouveler: uniques(renouveler.filter(s => s?.cip && !masques.has(s.cip)).map(s => ligne(s.cip, catalogue, stockData, { nom: s.name, cadence: cadence(s), quantite: qte(s.suggested_qty) }))),
    retours: uniques(retours.filter(s => s?.cip && s.retour).map(s => ligne(s.retour_cip || s.cip, catalogue, stockData, { nom: s.product_name, alerteCip: s.cip, quantite: 1 }))),
    attente: uniques(attente.filter(s => typeof s?.cip === "string" && s.cip.trim() && !s.notified && !s.retour && !revenus.has(s.cip)).map(s => ligne(s.cip, catalogue, stockData, { nom: s.product_name, alerteCip: s.cip }))),
    favoris: uniques([...favoris].map(cip => ligne(cip, catalogue, stockData, { quantite: 1 }))),
  };
}
