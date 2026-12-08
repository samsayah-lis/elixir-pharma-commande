// ── Prix d'un article sur une liste de prix Odoo, calculé « comme Odoo » (module pur, sans réseau) ──
// Source unique du calcul pour la synchro « Prix remisés » (odoo-price-sync.js) et pour la Péremption courte
// (_peremption.js). Rien n'est écrit en dur : le barème général (règles globales, applied_on = 3_global) et ses bornes
// se lisent dans Odoo ; quand la configuration d'Odoo change, les prix du site suivent à la synchro suivante.
//
// Règle constatée sur l'Odoo d'Elixir et vérifiée contre son rapport de liste de prix
// (report.product.report_pricelist) :
//  • le prix est le MINIMUM des prix donnés par toutes les règles applicables de la liste : variante, modèle, catégorie
//    et catégories parentes, règles globales — pas « la règle la plus spécifique » ;
//  • une règle s'applique si elle est en vigueur (dates), si la quantité atteint min_quantity et si le prix de base
//    (list_price) est dans ses bornes price_min / price_max, bornes INCLUSES (price_max à 0 = pas de plafond) : sur une
//    borne commune à deux tranches, les deux s'appliquent et la moins chère gagne ;
//  • fixed : fixed_price ; percentage : base − base × percent_price / 100 ; formula : base − base × price_discount / 100
//    + price_surcharge ; arrondi au centime, demi au-dessus (arrondiCentime) ;
//  • sans règle applicable : le prix de base (pas de remise).
// Choix du site, gardés : un prix de règle nul ou négatif est ignoré (le site n'affiche jamais 0 €) ; un prix calculé
// supérieur ou égal au prix de base n'est pas une remise (le site montre le prix de base) ; paliers de quantité =
// règles variante / modèle à quantité minimale entière ≥ 2, gardés s'ils sont strictement moins chers que le prix
// obtenu aux quantités inférieures. Dates : comparées au jour (UTC), pas à l'heure.
// Règle « nc » (non calculable ici : base autre que list_price, ou formule avec arrondi ou marges) : l'article visé
// n'a pas de prix calculé et son prix du site n'est pas réécrit (jamais un prix faux) ; une règle GLOBALE nc rend tout
// le barème inutilisable (etatBareme le refuse, avec le numéro de la règle).
// Format compact d'une règle (kv_store « pricelist_rules ») : { id, ao, cp, fp, pp, pd, ps, mq, pid, tid, cid, ds, de,
// pmin, pmax, nc? } — pmin et pmax toujours en nombres : leur absence signale des règles enregistrées par une ancienne
// version du site (etatBareme les refuse).
export const CHAMPS_REGLE_PRIX = ["id", "applied_on", "compute_price", "fixed_price", "percent_price", "price_discount", "price_surcharge", "min_quantity", "product_id", "product_tmpl_id", "categ_id", "date_start", "date_end", "base", "price_min", "price_max", "price_round", "price_min_margin", "price_max_margin"];
const nombre = v => Number(Array.isArray(v) ? v[0] : v) || 0;
const dateOdoo = v => /^(\d{4}-\d{2}-\d{2})/.exec(String(v ?? ""))?.[1] || "";
const aujourdHui = () => new Date().toISOString().slice(0, 10);
const enVigueur = (r, jour) => {
  const debut = dateOdoo(r.ds), fin = dateOdoo(r.de);
  return (!debut || debut <= jour) && (!fin || fin >= jour);
};
// Rend le montant arrondi au centime, demi à l’écart de zéro.
export function arrondiCentime(n) {
  return n < 0 ? -Math.floor(-n * 100 + 0.5 + 1e-7) / 100 : Math.floor(n * 100 + 0.5 + 1e-7) / 100;
}
// Rend une règle compacte normalisée depuis JSON-RPC ou XML-RPC aplati.
export function regleCompacte(it) {
  const base = it.base && it.base !== "0" ? it.base : "";
  const nc = (["percentage", "formula"].includes(it.compute_price) && base && base !== "list_price") ||
    (it.compute_price === "formula" && [it.price_round, it.price_min_margin, it.price_max_margin].some(v => nombre(v) !== 0));
  return { id: nombre(it.id), ao: it.applied_on || "", cp: it.compute_price || "", fp: nombre(it.fixed_price), pp: nombre(it.percent_price),
    pd: nombre(it.price_discount), ps: nombre(it.price_surcharge), mq: nombre(it.min_quantity),
    pid: String(it.applied_on).startsWith("1") ? 0 : nombre(it.product_id), tid: nombre(it.product_tmpl_id), cid: nombre(it.categ_id),
    ds: dateOdoo(it.date_start), de: dateOdoo(it.date_end), pmin: nombre(it.price_min), pmax: nombre(it.price_max), ...(nc ? { nc: 1 } : {}) };
}
// Rend les règles en vigueur indexées par cible, avec paliers et compteur des règles nc.
export function indexRegles(regles, jour = aujourdHui()) {
  const ix = { byPid: {}, byTid: {}, byCid: {}, globales: [], tiersByPid: {}, tiersByTid: {}, nonCalculables: 0 };
  for (const r of regles) {
    if (!enVigueur(r, jour)) continue;
    if (r.nc) ix.nonCalculables++;
    // Cible donnée par applied_on, repli sur pid / tid / cid ; paliers de quantité classés à part.
    const ao = String(r.ao || "")[0];
    const cible = ["0", "1", "2", "3"].includes(ao) ? ao : r.pid > 0 ? "0" : r.tid > 0 ? "1" : r.cid > 0 ? "2" : "";
    if (r.mq > 1 && (!Number.isInteger(r.mq) || r.mq < 2 || !["0", "1"].includes(cible))) continue;
    if (cible === "3") { ix.globales.push(r); continue; }
    const cle = { 0: "pid", 1: "tid", 2: "cid" }[cible];
    const index = r.mq > 1 ? { 0: "tiersByPid", 1: "tiersByTid" }[cible] : { 0: "byPid", 1: "byTid", 2: "byCid" }[cible];
    if (index && r[cle] > 0) (ix[index][r[cle]] ||= []).push(r);
  }
  return ix;
}
// Rend vrai si le prix de base respecte les bornes inclusives de la règle.
export function regleApplicable(r, lp) {
  return lp + 1e-9 >= (r.pmin || 0) && (!r.pmax || lp <= r.pmax + 1e-9);
}
// Rend le prix arrondi de la règle, ou null si elle ne peut pas être calculée.
export function prixRegle(r, lp) {
  if (r.nc) return null;
  if (r.cp === "fixed") return r.fp > 0 ? arrondiCentime(r.fp) : null;
  if (r.cp === "percentage") return arrondiCentime(lp - lp * ((r.pp || 0) / 100));
  if (r.cp === "formula") return arrondiCentime(lp - lp * ((r.pd || 0) / 100) + (r.ps || 0));
  return null;
}
function reglesArticle(p, ix, parentMap = {}) {
  const regles = [...(ix.globales || []), ...(ix.byPid[p.odoo_pid] || []), ...(ix.byTid[p.odoo_tmpl_id] || [])];
  let c = nombre(p.categ_id), garde = 0;
  while (c > 0 && garde++ < 20) { regles.push(...(ix.byCid[c] || [])); c = parentMap[c] || 0; }
  return regles;
}
// Rend le minimum positif applicable, le prix de base à défaut, ou null si la base est nulle ou négative.
export function prixUnitaire(p, ix, parentMap) {
  const lp = nombre(p.list_price);
  if (lp <= 0) return null;
  const prix = reglesArticle(p, ix, parentMap).filter(r => regleApplicable(r, lp)).map(r => prixRegle(r, lp)).filter(v => v > 0);
  return prix.length ? Math.min(...prix) : lp;
}
// Rend les prix du site et paliers, un refus non_calculable, ou null si la base est nulle ou négative.
export function prixCatalogue(p, ix, parentMap) {
  const lp = nombre(p.list_price);
  if (lp <= 0) return null;
  const paliers = [...(ix.tiersByPid[p.odoo_pid] || []), ...(ix.tiersByTid[p.odoo_tmpl_id] || [])];
  const inconnue = [...reglesArticle(p, ix, parentMap), ...paliers].find(r => r.nc);
  if (inconnue) return { non_calculable: true, motif: `Règle Odoo n° ${inconnue.id || "inconnue"} non calculable : prix du site inchangé` };
  const prix = prixUnitaire(p, ix, parentMap);
  const unite = prix > 0 && prix < lp ? prix : lp;
  const tiers = [];
  for (const r of paliers) {
    if (!regleApplicable(r, lp)) continue;
    const tp = prixRegle(r, lp);
    if (!(tp > 0) || tp >= unite) continue;
    const precedent = tiers.find(t => t.min_qty === r.mq);
    if (precedent) precedent.price = Math.min(precedent.price, tp);
    else tiers.push({ min_qty: r.mq, price: tp });
  }
  tiers.sort((a, b) => a.min_qty - b.min_qty);
  let meilleurPrix = unite;
  const paliersUtiles = tiers.filter(t => {
    if (t.price >= meilleurPrix) return false;
    meilleurPrix = t.price;
    return true;
  });
  paliersUtiles.forEach(t => { t.pct = Math.round((1 - t.price / lp) * 1000) / 10; });
  return { discounted_price: unite < lp ? unite : null, discount_pct: unite < lp ? Math.round((1 - unite / lp) * 1000) / 10 : 0, price_tiers: paliersUtiles.length ? paliersUtiles : null };
}
// Rend la disponibilité du barème et son nombre de globales, ou le motif du refus.
export function etatBareme(regles, jour = aujourdHui()) {
  if (!Array.isArray(regles) || !regles.length) return { ok: false, motif: "Aucune règle de prix lue" };
  if (regles.some(r => typeof r.pmin !== "number" || typeof r.pmax !== "number")) return { ok: false, motif: "Bornes absentes : ancien format des règles de prix" };
  const inconnue = regles.find(r => String(r.ao || "").startsWith("3") && r.nc && enVigueur(r, jour));
  if (inconnue) return { ok: false, motif: `Règle globale n° ${inconnue.id} non calculable par le site (base autre que le prix de vente, arrondi ou marge)` };
  const globales = indexRegles(regles, jour).globales.filter(r => !r.nc && ["fixed", "percentage", "formula"].includes(r.cp)).length;
  return globales ? { ok: true, globales } : { ok: false, motif: "Aucune règle globale calculable en vigueur pour le prix unitaire" };
}
