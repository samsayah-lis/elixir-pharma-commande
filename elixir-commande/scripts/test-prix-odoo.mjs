// Banc hors ligne du calcul partagé ; barèmes fictifs uniquement.
import { arrondiCentime, CHAMPS_REGLE_PRIX, regleCompacte, indexRegles, regleApplicable, prixRegle, prixUnitaire, prixCatalogue, etatBareme } from "../netlify/functions/_prix-odoo.js";
let ok = 0, ko = 0;
const eq = (nom, obtenu, attendu) => { if (JSON.stringify(obtenu) === JSON.stringify(attendu)) ok++; else { ko++; console.log("✗", nom, obtenu, "attendu", attendu); } };
const vrai = (nom, valeur) => eq(nom, !!valeur, true);
const jour = "2026-12-08";
const globale = (pmin, pmax, pd = 0, ps = 0) => ({ ao: "3_global", cp: "formula", mq: 0, pmin, pmax, pd, ps });
const A = [globale(0, 10, 0, -0.9), globale(10, 200, 8), globale(200.01, 0, 0, -16)];
const B = [A[0], globale(10.01, 200, 8), globale(250, 0, 0, -16)];
const produit = lp => ({ list_price: lp, odoo_pid: 1, odoo_tmpl_id: 2, categ_id: 3 });
const calcul = (lp, regles = A) => prixCatalogue(produit(lp), indexRegles(regles, jour), { 3: 4 });
for (const [lp, prix] of [[9.99, 9.09], [10, 9.1], [10.01, 9.21], [200, 184], [200.01, 184.01], [1000, 984]]) eq(`barème A à ${lp}`, calcul(lp).discounted_price, prix);
eq("plafond zéro", calcul(1000).discounted_price, 984);
eq("grand plafond", calcul(1000, [globale(200.01, 999999999, 0, -16)]).discounted_price, 984);
for (const [lp, prix] of [[10, 9.1], [10.01, 9.21], [220, null]]) eq(`barème B à ${lp}`, calcul(lp, B).discounted_price, prix);
eq("trou du barème : prix de base", prixUnitaire(produit(220), indexRegles(B), {}), 220);
const modele = { ao: "1_product", tid: 2, cp: "fixed", fp: 9.8, mq: 0, pmin: 0, pmax: 0 };
eq("règle propre moins avantageuse", calcul(10.5, [...A, modele]).discounted_price, 9.66);
eq("règle propre plus avantageuse", calcul(10.5, [...A, { ...modele, fp: 9 }]).discounted_price, 9);
eq("catégorie parente", calcul(10.5, [...A, { ...modele, ao: "2_product_category", cid: 4, fp: 9 }]).discounted_price, 9);
eq("variante", calcul(10.5, [...A, { ...modele, ao: "0_product_variant", pid: 1, fp: 9 }]).discounted_price, 9);
const bornee = { ...modele, cp: "percentage", pp: 8, pmin: 5, pmax: 20 };
for (const [lp, prix] of [[4.99, null], [5, 4.6], [20, 18.4], [20.01, null]]) eq(`bornes article ${lp}`, calcul(lp, [bornee]).discounted_price, prix);
vrai("tolérance basse", regleApplicable(bornee, 5 - 1e-10));
vrai("tolérance haute", regleApplicable(bornee, 20 + 1e-10));
const modifie = [globale(0, 6, 0, -0.3), globale(6.01, 0, 8)];
eq("changement de configuration", [calcul(5).discounted_price, calcul(10).discounted_price, calcul(5, modifie).discounted_price, calcul(10, modifie).discounted_price], [4.1, 9.1, 4.7, 9.2]);
const palier = (mq, fp, autres = {}) => ({ ...modele, mq, fp, ...autres });
eq("paliers : minimum, tri, bornes et quantités", calcul(10, [...A, palier(6, 8), palier(3, 9), palier(3, 9.8), palier(2, 9.1), palier(5.92, 1), palier(4, 1, { pmin: 20 }), { ...globale(0, 0, 0, -16), mq: 5 }]).price_tiers,
  [{ min_qty: 3, price: 9, pct: 10 }, { min_qty: 6, price: 8, pct: 20 }]);
eq("globale et catégorie de quantité ignorées", calcul(10, [...A, { ...globale(0, 0, 0, -0.9), mq: 5 }, { ...palier(3, 1), ao: "2_product_category", cid: 3 }]).price_tiers, null);
for (const dates of [{ ds: "2027-01-01" }, { de: "2026-01-01" }]) eq("règle hors dates", calcul(10, [...A, { ...modele, fp: 1, ...dates }]).discounted_price, 9.1);
eq("dates incluses", calcul(10, [{ ...modele, fp: 9, ds: jour, de: jour }]).discounted_price, 9);
for (const r of [{ ...modele, fp: 0 }, { ...modele, fp: -1 }, globale(0, 0, 0, -16)]) eq("prix non positif ignoré", calcul(10, [r]).discounted_price, null);
eq("prix fixe global nul ignoré", calcul(10, [{ ...globale(0, 0), cp: "fixed", fp: 0 }]).discounted_price, null);
eq("dates vides aplaties tolérées", calcul(10, [{ ...modele, fp: 9, ds: "0", de: "0" }]).discounted_price, 9);
eq("base nulle", calcul(0), null);
eq("base négative", calcul(-1), null);
eq("prix supérieur au catalogue", calcul(5, [modele]), { discounted_price: null, discount_pct: 0, price_tiers: null });
for (const [n, attendu] of [[6.35 - 6.35 * 30 / 100, 4.45], [4.775, 4.78], [1.005, 1.01], [2.675, 2.68], [1.234, 1.23], [0, 0], [-1.005, -1.01]]) eq(`arrondi ${n}`, arrondiCentime(n), attendu);
eq("type inconnu", prixRegle({ cp: "inconnu" }, 10), null);
const json = { id: 1, applied_on: "0_product_variant", compute_price: "formula", product_id: [1, "Article fictif"], product_tmpl_id: [2, "Modèle fictif"], categ_id: [3, "Catégorie fictive"], fixed_price: 0, percent_price: 0, price_discount: 8, price_surcharge: 0, min_quantity: 0, date_start: false, date_end: false, base: "list_price", price_min: 5, price_max: 20, price_round: 0, price_min_margin: 0, price_max_margin: 0 };
const xml = Object.fromEntries(Object.entries(json).map(([k, v]) => [k, Array.isArray(v) ? String(v[0]) : v === false ? "0" : String(v)]));
eq("JSON-RPC et XML-RPC aplati", regleCompacte(json), regleCompacte(xml));
eq("modèle : pid effacé", regleCompacte({ ...json, applied_on: "1_product" }).pid, 0);
eq("bornes vides", [regleCompacte({ price_min: false, price_max: "" }).pmin, regleCompacte({ price_max: "0" }).pmax], [0, 0]);
eq("dates normalisées", [regleCompacte({ date_start: `${jour} 12:00:00`, date_end: "" }).ds, regleCompacte({ date_end: "0" }).de], [jour, ""]);
for (const champs of [{ base: "standard_price" }, { compute_price: "percentage", base: "standard_price" }, { price_round: 1 }, { price_min_margin: 1 }, { price_max_margin: 1 }]) {
  const r = regleCompacte({ ...json, ...champs });
  vrai("nc détectée", r.nc);
  vrai("nc bloque malgré bornes", calcul(1000, [...A, r]).non_calculable);
  eq("nc ne bloque pas un autre article", prixCatalogue({ ...produit(10), odoo_pid: 9 }, indexRegles([...A, r]), {}).discounted_price, 9.1);
  eq("nc prixRegle", prixRegle(r, 10), null);
}
for (const champs of [
  { compute_price: "fixed", fixed_price: 9, price_round: 1, price_min_margin: 1, price_max_margin: 1, base: "standard_price" },
  { compute_price: "percentage", percent_price: 8, price_round: 1 },
]) {
  const r = regleCompacte({ ...json, ...champs });
  eq("champs ignorés par Odoo : pas nc", r.nc, undefined);
  eq("champs ignorés par Odoo : prix calculé", calcul(10, [r]).discounted_price, champs.compute_price === "fixed" ? 9 : 9.2);
}
eq("palier plus cher que le précédent écarté", calcul(10, [...A, palier(3, 8), palier(6, 8.5)]).price_tiers, [{ min_qty: 3, price: 8, pct: 20 }]);
eq("paliers strictement décroissants conservés", calcul(10, [...A, palier(3, 9), palier(6, 8)]).price_tiers, [{ min_qty: 3, price: 9, pct: 10 }, { min_qty: 6, price: 8, pct: 20 }]);
eq("palier égal au précédent écarté", calcul(10, [...A, palier(3, 8), palier(6, 8)]).price_tiers, [{ min_qty: 3, price: 8, pct: 20 }]);
const globaleNc = { ...A[0], id: 77, nc: 1 };
eq("globale nc : barème refusé avec son numéro", etatBareme([...A, globaleNc], jour), { ok: false, motif: "Règle globale n° 77 non calculable par le site (base autre que le prix de vente, arrondi ou marge)" });
eq("globale nc expirée : barème utilisable", etatBareme([...A, { ...globaleNc, de: "2026-01-01" }], jour).ok, true);
eq("globale nc de quantité : barème refusé", etatBareme([...A, { ...globaleNc, mq: 5 }], jour).ok, false);
vrai("nc palier hors bornes bloque", calcul(10, [...A, palier(3, 9, { nc: 1, pmin: 200 })]).non_calculable);
eq("nc expirée ne bloque pas", calcul(10, [...A, { ...modele, nc: 1, de: "2026-01-01" }]).discounted_price, 9.1);
eq("compte nc en vigueur", indexRegles([{ ...modele, nc: 1 }, { ...modele, nc: 1, de: "2026-01-01" }], jour).nonCalculables, 1);
for (const regles of [[], [{ ao: "3_global" }], A.map(r => ({ ...r, de: "2026-01-01" })), A.map(r => ({ ...r, mq: 5 })), A.map(r => ({ ...r, nc: 1 }))]) eq("barème inutilisable", etatBareme(regles, jour).ok, false);
eq("barème utilisable", etatBareme(A, jour), { ok: true, globales: 3 });
eq("ancien classement sans ao", calcul(10, [{ ...modele, ao: "", pid: 1, fp: 9 }]).discounted_price, 9);
eq("ao impose la cible", calcul(10, [{ ...modele, pid: 9, fp: 9 }]).discounted_price, 9);
// Le chargement est injectable ; aucun accès réseau même en cas d'erreur du banc.
process.env.ODOO_APIKEY = "test-hors-ligne";
process.env.CRON_SECRET = "cron-fictif-hors-ligne";
process.env.SUPABASE_URL = "https://supabase.faux";
const fetchAvant = globalThis.fetch;
globalThis.fetch = async () => { throw new Error("Réseau interdit dans ce banc"); };
const { lireReglesOdoo, handler, clientOdoo } = await import("../netlify/functions/odoo-price-sync.js");
const clientAvant = { ...clientOdoo };
try {
  const appels = [];
  const charge = await lireReglesOdoo({ authenticate: async () => 1, liste: 5, odooCall: async (uid, modele, methode, domaine, options) => {
    appels.push({ uid, modele, methode, domaine, options });
    if (methode === "search_count") return 501;
    if (modele === "product.category") return [{ id: "3", parent_id: "4" }];
    return options.offset === 0 ? Array.from({ length: 500 }, (_, i) => ({ ...xml, id: String(i + 1) })) : [{ ...xml, id: "501" }];
  } });
  eq("nombre attendu entier", charge.attendu, 501);
  eq("nombre d’identifiants distincts", charge.distinctes, 501);
  for (const compte of [[], "501"]) {
    const resultat = await lireReglesOdoo({ authenticate: async () => 1, odooCall: async (uid, modele, methode) => methode === "search_count" ? compte : [] });
    eq("nombre attendu normalisé", resultat.attendu, typeof compte === "string" ? 501 : null);
  }
  eq("appel de comptage", appels[2], { uid: 1, modele: "product.pricelist.item", methode: "search_count", domaine: [["pricelist_id", "=", 5]], options: {} });
  eq("chargement deux pages", charge.rules.length, 501);
  eq("offsets de pagination", appels.slice(0, 2).map(a => a.options.offset), [0, 500]);
  eq("champs de lecture", appels[0].options.fields, CHAMPS_REGLE_PRIX);
  eq("liste demandée", appels[0].domaine, [["pricelist_id", "=", 5]]);
  eq("règles normalisées", charge.rules[0], regleCompacte(json));
  eq("parents aplatis", charge.parentMap, { 3: 4 });
  let regles = [{ ao: "3_global", cp: "formula" }];
  let ecritures = [];
  let cleRefusee = null;
  const produits = [{ cip: "0000000000001", ...produit(10) }, { cip: "0000000000002", ...produit(10.01), odoo_pid: 9 }];
  globalThis.fetch = async (url, options = {}) => {
    if (options.method === "POST") { const corps = JSON.parse(options.body); ecritures.push(...(Array.isArray(corps) ? corps : [corps])); return new Response("[]", { status: corps.key && corps.key === cleRefusee ? 500 : 200 }); }
    if (url.includes("pricelist_rules")) return Response.json(regles === null ? [] : [{ value: JSON.stringify(regles) }]);
    if (url.includes("category_parents")) return Response.json([{ value: "{}" }]);
    if (url.includes("odoo_catalog")) return Response.json(produits, { headers: { "content-range": "0-1/2" } });
    throw new Error(`URL imprévue : ${url}`);
  };
  const evenement = { httpMethod: "GET", headers: { "x-cron-secret": process.env.CRON_SECRET }, queryStringParameters: { step: "apply" } };
  for (const cache of [regles, null]) {
    regles = cache;
    const refus = await handler(evenement);
    const corps = JSON.parse(refus.body);
    eq("handler cache ancien ou absent : 200", refus.statusCode, 200);
    vrai("handler cache ancien ou absent : relance expliquée", corps.error.includes("step=load"));
    eq("handler cache ancien ou absent : non terminé", corps.done, false);
    eq("handler cache ancien ou absent : aucune écriture", ecritures, []);
  }
  regles = A;
  eq("handler barème valide : 200", (await handler(evenement)).statusCode, 200);
  eq("handler écrit les prix", ecritures.map(r => r.discounted_price), [9.1, 9.21]);
  ecritures = [];
  regles = [...A, { ...regleCompacte(json), nc: 1 }];
  const reponse = await handler(evenement);
  eq("handler compte nc", JSON.parse(reponse.body).non_calcules, 1);
  eq("handler nc : seul autre article écrit", ecritures.map(r => r.cip), [produits[1].cip]);
  // Lecture de load entièrement simulée : XML-RPC ne peut pas appeler le réseau.
  const brutes = [...A.map((r, i) => ({ id: i + 1, applied_on: r.ao, compute_price: r.cp, min_quantity: r.mq,
    price_min: r.pmin, price_max: r.pmax, price_discount: r.pd, price_surcharge: r.ps })), { ...json, id: 4 }];
  let lues = brutes, compte = brutes.length, categories = [{ id: "3", parent_id: "4" }];
  clientOdoo.authenticate = async () => 1;
  clientOdoo.odooCall = async (uid, modele, methode, domaine, options) => {
    if (modele === "product.category") return categories;
    if (methode === "search_count") return compte;
    if (methode === "search_read") return lues.slice(options.offset, options.offset + options.limit);
    throw new Error(`Appel Odoo imprévu : ${modele}.${methode}`);
  };
  const chargement = { ...evenement, queryStringParameters: { step: "load" } };
  ecritures = [];
  const saine = await handler(chargement);
  const corpsSain = JSON.parse(saine.body);
  eq("load sain : réponse", [saine.statusCode, corpsSain.done, corpsSain.global_rules], [200, true, 3]);
  eq("load sain : exactement les deux clés", ecritures.map(r => r.key).sort(), ["category_parents", "pricelist_rules"]);
  const enregistrees = JSON.parse(ecritures.find(r => r.key === "pricelist_rules").value);
  eq("load sain : toutes les règles enregistrées", enregistrees.length, brutes.length);
  vrai("load sain : bornes numériques", enregistrees.every(r => typeof r.pmin === "number" && typeof r.pmax === "number"));
  eq("load sain : parents enregistrés", JSON.parse(ecritures.find(r => r.key === "category_parents").value), { 3: 4 });
  for (const cle of ["pricelist_rules", "category_parents"]) {
    cleRefusee = cle;
    ecritures = [];
    const refus = await handler(chargement);
    const corps = JSON.parse(refus.body);
    eq(`load cache ${cle} refusé : réponse`, [refus.statusCode, corps.done, corps.step], [200, false, "load"]);
    vrai(`load cache ${cle} refusé : motif`, corps.error?.includes("non enregistrées") && corps.error.includes("500"));
    eq(`load cache ${cle} refusé : les deux écritures tentées`, ecritures.map(r => r.key).sort(), ["category_parents", "pricelist_rules"]);
  }
  cleRefusee = null;
  const doublonnees = [...Array.from({ length: 500 }, (_, i) => ({ ...brutes[0], id: i + 1 })), { ...brutes[0], id: 500 }];
  const cas = [
    { nom: "doublon entre deux pages", regles: doublonnees, compte: doublonnees.length, motif: "lecture incomplète" },
    { nom: "aucune globale", regles: [json], compte: 1, motif: "Aucune règle globale" },
    { nom: "lecture tronquée", regles: brutes, compte: brutes.length + 1, motif: "lecture incomplète" },
    { nom: "comptage illisible", regles: brutes, compte: [], motif: "lecture incomplète" },
    { nom: "catégories absentes", regles: brutes, compte: brutes.length, categories: [], motif: "arbre des catégories illisible" },
    { nom: "globale nc", regles: [...brutes, { ...brutes[0], id: 77, price_round: 1 }], compte: brutes.length + 1, motif: "77" },
  ];
  for (const casLu of cas) {
    lues = casLu.regles; compte = casLu.compte; categories = casLu.categories ?? [{ id: "3", parent_id: "4" }];
    ecritures = [];
    const refus = await handler(chargement);
    const corps = JSON.parse(refus.body);
    eq(`load ${casLu.nom} : 200 et non terminé`, [refus.statusCode, corps.done, corps.step], [200, false, "load"]);
    vrai(`load ${casLu.nom} : motif`, corps.error?.includes(casLu.motif));
    eq(`load ${casLu.nom} : aucune écriture`, ecritures, []);
  }
} finally { globalThis.fetch = fetchAvant; Object.assign(clientOdoo, clientAvant); }
console.log(`${ok} OK, ${ko} échec(s)`);
process.exitCode = ko ? 1 : 0;
