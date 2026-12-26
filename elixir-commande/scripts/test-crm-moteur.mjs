import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { creerBancCrm } from "./banc/crm-banc.mjs";
import { stockMemoire } from "./push-stock-memoire.mjs";
import { creerHandlerCrm } from "../netlify/functions/crm.js";
import { creerHandlerMoteur } from "../netlify/functions/crm-moteur-background.js";
import { creerStockCrm } from "../netlify/functions/_crm-stock.js";
import { classerFiches, lireFiches, tableFusion, traiter } from "../netlify/functions/_crm-fiches.js";
import { creerSeriesCrm } from "../netlify/functions/_crm-series.js";
import { appliquerPlans } from "../netlify/functions/_crm-plans.js";
import { PLANS_DEFAUT } from "../netlify/functions/_crm-contenus.js";
import { jourIndex, dateDe } from "../netlify/functions/_crm-ml.js";

globalThis.fetch = () => { throw new Error("Réseau interdit"); };
let ok = 0, ko = 0;
async function test(nom, fn) {
  try { await fn(); ok++; }
  catch (e) { ko++; console.error("✗", nom, e); }
}
const date = "2027-03-10T05:00:00Z", veille = "2027-03-09", aujourd = "2027-03-10";
const nuit = { mode: "nuit" }, reprise = { mode: "reprise" }, envoi = { mode: "envoi", message: randomUUID() };
const erreur = () => { throw new Error("secret@exemple.test"); };
const cles = (objet, noms) => assert.deepEqual(Object.keys(objet).sort(), noms.split(" ").sort());
const etapes = "series reprise fiches comptes lecture modeles scores plans promotions objectifs cloture".split(" ");
const effectifs = { alerte: { risque: 2 } }, apercu = { lancement: { total: 3 } };
const plan = { sorties: 0, entrees: 2, planifiees: 1, progressions: 1, annulees: 0, signalements: [], apercu, journal: 4 };
const noms = ["reconquete", "lancement", "developpement"];

async function banc(n = 2, schemaLot = true, instant = date) {
  const b = await creerBancCrm({ date: instant, schemaLot });
  const { tables: t, deps, odoo } = b;
  const trace = [], suites = [], fenetres = [], vues = { plages: [] };
  const etats = { reprise: { terminee: true }, moteur: null }, registre = {}, demandes = {};
  let heure = Date.parse(instant);
  const horloge = deps.maintenant();
  const avancer = ms => { heure += ms; horloge.setTime(heure); };
  const serie = {
    manifeste: () => ({ dernier_jour_complet: veille, mois: {} }),
    lireEtat: nom => structuredClone(etats[nom]),
    ecrireEtat: (nom, valeur) => { trace.push(nom); etats[nom] = structuredClone(valeur); return true; },
    lireEffacements: () => demandes,
    noterEffacement(ids, { fait = false } = {}) {
      trace.push(fait ? "fait" : "demande");
      for (const id of ids) demandes[id] = { demande_le: date, fait_le: fait ? date : null };
      return true;
    },
    effacerCompte: ids => { trace.push(["effacer", ids]); return { lignes_retirees: 1 }; },
    lireOfficines: () => registre,
    enregistrerOfficines: o => { trace.push("registre"); Object.assign(registre, o); return true; },
    lireProduits: () => ({ 1: { nom: "Produit fictif", cip: "2990001", tva: 2.1 } }),
    lire: ({ depuis, jusqua }) => {
      vues.plages.push({ depuis, jusqua });
      return { complet: true, lignes: [veille, "2026-09-01"].filter(d => d >= depuis && d <= jusqua)
      .map(d => [jourIndex(d), 1, 1, 2, 20]) };
    },
    lireLignes: () => [[jourIndex(veille), 1, 1, 2, 20]],
    ecrirePaniers: p => { vues.paniers = p; return true; },
    purger: p => { trace.push("purge"); vues.purge = p; return { mois_supprimes: 0 }; },
    lignesDepuisNuit: (d, options) => { vues.options = options; return { lignes: d.lignes }; },
    enregistrerFenetre: (d, bornes) => { fenetres.push(bornes); return { ok: true, mois: [] }; },
    ecrireModele: () => ({ empreinte: "a".repeat(64) }),
    lireModele: () => ({ empreinte: "a".repeat(64), parametres: {} }),
  };
  const modules = {
    contenus: { PLANS_DEFAUT: Object.fromEntries(noms.map(modele => [modele, { modele, etapes: {} }])) },
    series: { creerSeriesCrm: () => serie },
    scores: {
      entrainerModeles(ctx) {
        ctx.modeles.risque ??= { fiable: true, entraine_le: ctx.aujourdhui, mesures: {}, parametres: {} };
        return { modeles: [ctx.modeles.risque] };
      },
      calculerScores(ctx) {
        vues.scores = ctx.comptes.size;
        return { scores: [...ctx.comptes.keys()].map(compte_id => ({ compte_id })), effectifs };
      },
    },
    plans: { appliquerPlans(ctx) { vues.ctx = ctx; vues.plans = ctx.comptes.size; return plan; } },
    canaux: {
      joignabilite: ctx => new Map([...ctx.scores.keys()].map(id => [id, { email: 1, whatsapp: false, push: false, site: false }])),
      messagesDuJour: () => ({ annonces: 0, rapproches: 1, constates: 1, annulees: 0 }),
      envoyerEmails: () => ({ restants: 0, envoyes: 1 }),
    },
    promotions: { mesurerPromotions: () => ({ mesurees: 1, provisoires: 0, definitives: 1, statuts: {} }) },
    objectifs: { mettreAJourObjectifs: ctx => { vues.objectifs = ctx.bilan.plans; return { proposes: 0, realises: 2 }; } },
  };
  const compte = t.crm_comptes[0], fiche = odoo.partenaires[0];
  t.crm_comptes = Array.from({ length: n }, (_, i) => ({ ...compte, id: randomUUID(), odoo_id: i + 1,
    cip: String(2990001 + i), nom: "Pharmacie fictive " + (i + 1), mobile: "+33600000001", tournee: "1",
    inscrit_le: "2026-10-01", commercial_odoo_email: "commercial@banc.test" }));
  odoo.partenaires = t.crm_comptes.map(c => ({ ...fiche, id: c.odoo_id, commercial_partner_id: [c.odoo_id],
    name: c.nom, cip: c.cip, create_date: "2026-10-01 10:00:00" }));
  const fetch = deps.fetch, { set, setJSON } = deps.cacheMagasin;
  deps.cacheMagasin.setJSON = (...args) => { trace.push("cache"); return setJSON(...args); };
  deps.cacheMagasin.set = (...args) => { trace.push("cache"); return set(...args); };
  Object.assign(deps, { modules, maintenant: () => new Date(heure), pauseRepriseMs: 0, pauseEmailMs: 0,
    async fetch(url, options) {
      if (url.endsWith("crm-moteur-background")) { trace.push("lancer"); suites.push(JSON.parse(options.body)); }
      if (url.includes("crm_effacer_communications")) trace.push("F14");
      if (url.includes("crm_purger_promotions")) trace.push("F13");
      const r = await fetch(url, options);
      if (url.includes("crm_moteur_passages") && options.method === "PATCH") trace.push("clos");
      return r;
    },
  });
  const jouer = async (corps = nuit, options = {}) => {
    const r = await creerHandlerMoteur(deps)({ httpMethod: "POST", headers: { "x-cron-secret": deps.cronSecret }, body: JSON.stringify(corps), ...options });
    return { statut: r.statusCode, donnees: JSON.parse(r.body) };
  };
  const dernier = () => t.crm_moteur_passages.at(-1);
  const lancements = () => b.appels.filter(a => a.url.endsWith("crm-moteur-background")).length;
  return { ...b, t, trace, vues, modules, serie, suites, etats, fenetres, registre, demandes, avancer, jouer, dernier, lancements };
}

await test("Gardes dans l'ordre et initialisation du cache", async () => {
  assert.match(readFileSync("netlify/functions/crm-moteur-background.js", "utf8"), /return async event => \{\s*initialiserCacheCrm\(event\)/);
  const b = await banc(2, false), headers = { host: "essai--commandes-elixir.netlify.app" };
  assert.equal((await b.jouer({}, { headers, httpMethod: "GET" })).statut, 403);
  headers["x-cron-secret"] = b.deps.cronSecret;
  assert.equal((await b.jouer({}, { headers, httpMethod: "GET" })).statut, 405);
  assert.equal((await b.jouer({}, { headers })).statut, 409);
  for (const corps of [{}, { ...nuit, saut: 0 }, { ...reprise, saut: 21 }, { ...envoi, message: "x" }])
    assert.equal((await b.jouer(corps)).statut, 400);
  assert.equal(b.appels.length, 0);
  assert.deepEqual(await b.jouer(), { statut: 200, donnees: { schema: false } });
  assert.equal(b.appels.length, 1);
});

await test("Nuit complète, bilan, contexte et invalidation unique", async () => {
  const b = await banc();
  const r = await b.jouer();
  const { bilan, statut } = b.dernier();
  assert.equal(statut, "termine", JSON.stringify(bilan));
  assert.equal(r.statut, 200);
  cles(bilan, "etapes signalements effectifs plans memoire_mo");
  assert.deepEqual(bilan.etapes.map(e => e.etape), etapes);
  for (const e of bilan.etapes) {
    cles(e, "etape statut code duree_ms compteurs");
    assert.equal(e.statut, "ok", JSON.stringify(e));
    assert.ok(e.duree_ms >= 0 && e.code === null);
  }
  assert.deepEqual(bilan.etapes[3].compteurs, { crees: 0, modifies: 0, inchanges: 2, ignores: 0 });
  assert.deepEqual(bilan.effectifs, effectifs);
  assert.deepEqual(bilan.plans, { apercu, journal: 4 });
  assert.deepEqual(b.vues.objectifs, bilan.plans);
  assert.ok(Number.isInteger(bilan.memoire_mo) && bilan.memoire_mo > 0);
  assert.deepEqual(b.etats.moteur.bilan, bilan);
  assert.deepEqual(b.trace, ["registre", "purge", "F13", "moteur", "cache", "clos"]);
  const c = b.vues.ctx;
  cles(c, "date aujourdhui maintenant passage stock deps series budget reglages equipe comptes parOdoo fiches seriesParCompte achats produits lireLignes plans inscriptions oppositions scoresPrecedents modeles scores etat bilan historiqueEntrees");
  assert.deepEqual(c.historiqueEntrees, { entrees: [], refus_entrees: 0 });
  assert.equal(c.date, veille);
  assert.equal(c.aujourdhui, aujourd);
  assert.equal(c.maintenant().toISOString(), new Date(date).toISOString());
  assert.equal(c.passage.id, b.dernier().id);
  assert.equal(c.deps, b.deps);
  assert.equal(c.series, b.serie);
  assert.equal(typeof c.stock.toutes, "function");
  c.budget.verifier();
  assert.ok(c.budget.restant() > 0);
  assert.equal(c.reglages.service_le, aujourd);
  assert.equal(c.reglages.pression.email_jour, 200);
  assert.ok(c.equipe.length && c.equipe[0].role);
  for (const k of ["comptes", "parOdoo", "fiches", "seriesParCompte", "achats", "produits", "scoresPrecedents", "scores"])
    assert.ok(c[k] instanceof Map, k);
  const id = c.parOdoo.get(1);
  assert.equal(c.comptes.get(id).odoo_id, 1);
  assert.deepEqual(c.fiches.get(1), { etat: "eligible", confirme: false, depuis: null, tournee: "1", mobile: "+33600000001",
    departement: "75", commercial_odoo_email: "commercial@banc.test", premiere_facture: "2027-03-05", inscrit_le: "2026-10-01" });
  assert.deepEqual(c.seriesParCompte.get(id).at(-1), [jourIndex(veille), 20, 20, 0, 0, 20, 1, 0]);
  assert.equal(c.achats.get(id).size, 1);
  assert.equal(c.achats.get(id).get("2027-03").get(1), 2);
  assert.equal(c.produits.get(1).tva, 2.1);
  assert.deepEqual(await c.lireLignes({ depuis: veille, jusqua: veille }), [[jourIndex(veille), 1, 1, 2, 20]]);
  assert.equal(b.vues.paniers.mois.length, 6);
  assert.equal(b.vues.purge.avant, "2025-02");
  assert.equal(b.vues.plages.length, 26);
  assert.equal(b.vues.plages[0].depuis, "2025-02-01");
  assert.equal(b.vues.plages.at(-1).jusqua, veille);
  assert.deepEqual(c.plans.map(p => p.code), noms);
  assert.deepEqual(c.inscriptions, []);
  assert.deepEqual(c.oppositions, []);
  assert.equal(c.scores.get(id).joignable.email, 1);
  assert.equal(c.scores.get(id).date_calcul, veille);
  assert.deepEqual(c.modeles.risque, { fiable: true, entraine_le: aujourd, mesures: {}, parametres: {} });
  assert.deepEqual(c.etat, { fichesOk: true, seriesCompletes: true, seriesEnRetard: false, scoresPublies: true,
    volumesVerifies: false, coupeCircuit: false, suspendu: false, repriseALancer: false });
  assert.deepEqual((await b.jouer({ ...nuit, si_absent: true })).donnees, { deja: true });
});

for (const [nom, panne, code, fatal] of [
  ["comptes", b => { b.serie.enregistrerOfficines = () => false; }, "blobs_indisponible", false],
  ["lecture", b => { b.serie.ecrirePaniers = () => false; }, "blobs_indisponible", true],
  ["cloture", b => { b.demandes[7] = {}; b.serie.noterEffacement = () => false; }, "blobs_indisponible", true],
  ["cloture", b => { b.serie.ecrireEtat = nom => nom !== "moteur"; }, "blobs_indisponible", true],
  ["series", b => { b.serie.manifeste = erreur; }, "series_illisibles", true],
  ["fiches", b => { b.deps.odoo = erreur; }, "odoo_indisponible", true],
  ["comptes", b => { b.serie.enregistrerOfficines = erreur; }, "base_indisponible", false],
  ["lecture", b => { b.serie.lire = () => ({ complet: false }); }, "series_incompletes", true],
  ["modeles", b => { b.modules.scores.entrainerModeles = erreur; }, "modele", false],
  ["scores", b => { b.modules.scores.calculerScores = erreur; }, "base_indisponible", true],
  ["plans", b => { b.modules.plans.appliquerPlans = erreur; }, "base_indisponible", false],
  ["promotions", b => { b.modules.promotions.mesurerPromotions = erreur; }, "base_indisponible", false],
  ["objectifs", b => { b.modules.objectifs.mettreAJourObjectifs = erreur; }, "base_indisponible", false],
  ["cloture", b => { b.serie.ecrireEtat = erreur; }, "blobs_indisponible", true],
]) await test("Panne de l'étape " + nom, async () => {
  const b = await banc();
  panne(b);
  if (nom === "scores") tenterEcritures(b);
  const r = await b.jouer(), p = b.dernier();
  assert.equal(p.statut, fatal ? "echec" : "termine");
  assert.equal(p.erreur_code, fatal ? code : null);
  assert.equal(p.bilan.etapes.find(e => e.etape === nom).code, code);
  assert.equal(b.lancements(), 0);
  assert.doesNotMatch(JSON.stringify([p, r, b.etats, b.registre]), /secret@/);
  if (nom === "scores") verifierProgression(b);
  if (nom === "series") {
    assert.deepEqual(p.bilan.effectifs, {});
    assert.deepEqual(p.bilan.plans, { apercu: {}, journal: 0 });
  }
  if (["lecture", "fiches", "scores"].includes(nom)) assert.equal(b.vues.ctx.etat.scoresPublies, false);
  if (nom === "modeles") assert.equal(b.vues.ctx.etat.scoresPublies, true);
});

await test("Quatre états et confirmations par jour civil", () => {
  const comptes = Array.from({ length: 7 }, (_, i) => ({ odoo_id: i + 1 }));
  const c = classerFiches([1, 2, 3, 7].map(odoo_id => ({ odoo_id, active: odoo_id !== 3,
    cip: odoo_id === 2 || odoo_id === 7 ? null : "2990001", ref: "2990002" })),
  { comptes, aujourdhui: aujourd, precedent: { 3: { sans_cip_depuis: veille }, 5: { absente_depuis: veille },
    6: { absente_depuis: aujourd }, 7: { sans_cip_depuis: aujourd } } });
  assert.deepEqual([...c.values()], [
    { etat: "eligible", depuis: null, confirme: false },
    { etat: "bloquee", depuis: aujourd, confirme: false },
    { etat: "bloquee", depuis: veille, confirme: true },
    { etat: "inconnu", depuis: aujourd, confirme: false },
    { etat: "disparue", depuis: veille, confirme: true },
    { etat: "inconnu", depuis: aujourd, confirme: false },
    { etat: "bloquee", depuis: aujourd, confirme: false },
  ]);
});

await test("Registre antérieur, absence, CIP revenu et commerciaux refusés", async () => {
  const b = await banc(3);
  const ex = b.deps.odoo;
  let archives = false;
  b.deps.odoo = (modele, methode, args, options, delai) => {
    assert.deepEqual(options.context.allowed_company_ids, [2]);
    assert.equal(options.context.lang, "fr_FR");
    assert.equal(delai.timeoutMs, 20000);
    if (modele === "res.users") erreur();
    if (modele === "res.partner" && options.context.active_test === false) archives = true;
    return ex(modele, methode, args, options);
  };
  b.odoo.partenaires[0].cip = false;
  b.odoo.partenaires.pop();
  const r = await lireFiches({ ex: b.deps.odoo, connus: [1, 2, 3] });
  assert.ok(archives && r.ok);
  assert.equal(r.fiches[0].commercial_odoo_email, null);
  await b.jouer();
  const avant = b.vues.ctx.fiches;
  const registre = b.serie.lireOfficines();
  assert.equal(registre[1].sans_cip_depuis, aujourd);
  assert.equal(registre[3].absente_depuis, aujourd);
  assert.equal(avant.get(1).confirme, false);
  await b.jouer();
  assert.equal(b.vues.ctx.fiches.get(3).confirme, false);
  b.avancer(86400000);
  await b.jouer();
  assert.equal(b.vues.ctx.fiches.get(1).confirme, true);
  assert.equal(b.vues.ctx.fiches.get(3).etat, "disparue");
  b.odoo.partenaires[0].cip = "2990001";
  await b.jouer();
  assert.equal(b.vues.ctx.fiches.get(1).etat, "eligible");
  assert.equal(registre[1].sans_cip_depuis, null);
  assert.equal(b.t.crm_comptes[0].sans_cip_depuis, null);
  assert.equal(avant.get(1).etat, "bloquee");
});

for (const taille of [0, 1, -1]) await test("Lecture douteuse ou en erreur " + taille, async () => {
  const b = await banc();
  b.etats.moteur = { fiches_lues: 2 };
  if (taille < 0) b.deps.odoo = erreur;
  else b.odoo.partenaires.length = taille;
  await b.jouer();
  const p = b.dernier();
  assert.equal(p.erreur_code, taille < 0 ? "odoo_indisponible" : "odoo_douteux");
  assert.equal(b.vues.ctx.fiches, null);
  for (const i of [3, 5, 6]) assert.equal(p.bilan.etapes[i].statut, "saute");
  assert.equal(p.bilan.etapes[7].compteurs.sorties, 0);
});

await test("Des comptes d'inscrites uniquement après démarrage", async () => {
  const b = await banc();
  for (const [id,zip,creation] of [[101,"75001","2026-10-01"],[102,"13001","2026-10-01"],[103,"75001","2026-01-01"]])
    b.odoo.partenaires.push({ ...b.odoo.partenaires[0], id, commercial_partner_id: [id], cip: String(2990000+id),
      zip, create_date: creation+" 10:00:00" });
  await b.jouer();
  assert.equal(b.t.crm_comptes.length, 2);
  b.t.crm_plans.push({ code: "lancement", modele: "lancement", etat: "actif", version: 1, etapes: {} });
  await b.jouer();
  assert.equal(b.dernier().bilan.etapes[3].compteurs.crees, 1);
  assert.equal(b.vues.ctx.parOdoo.size, 3);
  assert.ok(b.vues.ctx.parOdoo.has(101));
});

for (const n of [10,11]) await test(n+" sorties confirmées", async () => {
  const b = await banc(n);
  for (const f of b.odoo.partenaires) {
    f.active = false;
    b.registre[f.id] = { sans_cip_depuis: veille };
  }
  b.t.crm_plans.push({ code: "reconquete", modele: "reconquete", etat: "actif" });
  b.t.crm_plan_inscriptions = b.t.crm_comptes.map(c => ({ id: randomUUID(), rang: 0, version: 1, statut: "en_cours",
    compte_id: c.id, source: "moteur", plan: "reconquete", motif: "perdue", assigne_email: "admin@banc.test",
    entree: veille, temoin: false, sequence: [] }));
  let refusees = 0;
  b.modules.plans.appliquerPlans = async ctx => {
    for (const i of ctx.inscriptions) {
      try { await ctx.stock.avancerInscription(i.id, 0, null, { statut: "sorti", motif_sortie: "bloquee", sortie: aujourd }, { email: "admin@banc.test" }, "plans.moteur"); }
      catch (e) { if (e.status === 409) refusees++; }
    }
    return plan;
  };
  await b.jouer();
  assert.equal(refusees, n > 10 ? n : 0);
  assert.equal(b.t.crm_plan_inscriptions.filter(i => i.statut === "sorti").length, n > 10 ? 0 : n);
  assert.equal(b.dernier().bilan.signalements.includes("sorties_en_masse"), n > 10);
  assert.equal(b.appels.filter(a => a.url.includes("avancer_inscription")).length, n > 10 ? 0 : n);
});

for (const [n, nb, lignes, attendu] of [[4, 5, 8, false], [6, 5, 12, false], [3, 5, 6, true], [7, 5, 7, true], [5, 5, 11, true]])
  await test("Coupe-circuit " + [n, nb, lignes], async () => {
    const b = await banc(n);
    if (attendu) tenterEcritures(b);
    b.etats.moteur = { facturees_30j: nb, lignes_veille: lignes };
    b.serie.lire = ({ jusqua }) => ({ complet: true, lignes: jusqua === veille ?
      b.t.crm_comptes.map(c => [jourIndex(veille), c.odoo_id, 1, 2, 20]) : [] });
    await b.jouer();
    if (attendu) verifierProgression(b);
    assert.equal(b.vues.ctx.etat.coupeCircuit, attendu);
    assert.equal(b.dernier().bilan.signalements.includes("coupe_circuit"), attendu);
  });

await test("Entrées en masse sur plusieurs paquets, médiane des sept nuits", async () => {
  const b = await banc(37);
  b.t.crm_plan_inscriptions.push({ id: randomUUID(), plan: "reconquete", source: "moteur", statut: "sorti" });
  b.etats.moteur = { entrees: [12, 12, 11, 10, 9, 14, 14] };
  b.t.crm_plans.push({ code: "reconquete", modele: "reconquete", etat: "actif", version: 1, etapes: {} });
  b.modules.scores.calculerScores = ctx => ({
    scores: [...ctx.comptes.keys()].map(compte_id => ({ compte_id, plan_conseille: "reconquete", motif_conseille: "silence" })),
    effectifs,
  });
  b.modules.plans.appliquerPlans = async ctx => {
    const lignes = [...ctx.scores.values()].map(s => ({ ...s, plan: s.plan_conseille }));
    const a = await ctx.stock.entrerEnPlan(lignes.slice(0, 19));
    const d = await ctx.stock.entrerEnPlan(lignes.slice(19));
    return { ...plan, entrees: a.length + d.length };
  };
  await b.jouer();
  assert.ok(b.dernier().bilan.signalements.includes("entrees_en_masse"));
  assert.equal(b.dernier().bilan.etapes[7].compteurs.entrees, 0);
  assert.ok(!b.appels.some(a => a.url.includes("entrer_en_plan")));
});

await test("Suspension, retard et progression seule", async () => {
  const b = await banc();
  b.t.crm_reglages[0].moteur = { suspendu: true };
  b.serie.manifeste = () => ({ dernier_jour_complet: "2027-02-20" });
  b.modules.plans.appliquerPlans = async ctx => {
    b.vues.etat = ctx.etat;
    return { ...plan, entrees: (await ctx.stock.entrerEnPlan([{}])).length };
  };
  await b.jouer();
  assert.ok(b.vues.etat.suspendu && b.vues.etat.seriesEnRetard && !b.vues.etat.scoresPublies);
  assert.equal(b.dernier().bilan.etapes[7].compteurs.entrees, 0);
  assert.ok(b.dernier().bilan.signalements.includes("series_en_retard"));
  assert.ok(!b.appels.some(a => a.url.includes("entrer_en_plan")));
});

await test("Budget et fermeture même si le cache est indisponible", async () => {
  const b = await banc();
  b.deps.budgetMs = 0;
  b.cacheMagasin.etat.panne = true;
  await b.jouer();
  assert.equal(b.dernier().erreur_code, "delai_depasse");
  assert.equal(b.dernier().statut, "echec");
  assert.deepEqual(b.trace, ["clos"]);
});

await test("Signalement de mémoire au-delà de 800 Mo", async () => {
  const mesure = process.memoryUsage;
  try {
    for (const [mo, signale] of [[800, false], [801, true]]) {
      const b = await banc();
      process.memoryUsage = () => ({ rss: mo * 1048576 });
      await b.jouer();
      const { memoire_mo, signalements } = b.dernier().bilan;
      assert.deepEqual([memoire_mo, signalements.includes("memoire")], [mo, signale]);
    }
  } finally { process.memoryUsage = mesure; }
});

await test("Deux nuits concurrentes", async () => {
  const b = await banc();
  const resultats = await Promise.all([b.jouer(), b.jouer()]);
  assert.equal(resultats.filter(r => r.donnees.en_cours).length, 1);
  assert.equal(b.t.crm_moteur_passages.length, 1);
  assert.equal(b.dernier().statut, "termine");
});

await test("Toutes les pages de 1 200 comptes", async () => {
  const b = await banc(1200);
  for (const c of b.t.crm_comptes) {
    b.t.crm_plan_inscriptions.push({ id: randomUUID(), compte_id: c.id, statut: "en_cours" });
    b.t.crm_oppositions.push({ id: randomUUID(), compte_id: c.id, leve_le: null });
    b.t.crm_scores.push({ compte_id: c.id });
  }
  await b.jouer();
  assert.equal(b.dernier().statut, "termine", JSON.stringify(b.dernier().bilan));
  assert.deepEqual(b.dernier().bilan.etapes[2].compteurs, { lues: 1200, eligibles: 1200, bloquees: 0 });
  assert.equal([...b.vues.ctx.fiches.values()].filter(f => f.etat === "eligible").length, 1200);
  assert.equal(b.vues.scores, 1200);
  assert.equal(b.vues.plans, 1200);
  const c = b.vues.ctx;
  for (const k of ["comptes", "parOdoo", "fiches", "scoresPrecedents"]) assert.equal(c[k].size, 1200);
  for (const k of ["inscriptions", "oppositions"]) assert.equal(c[k].length, 1200);
});

await test("Reprise complète puis une coupure après chaque fenêtre", async () => {
  const b = await banc(), coupe = await banc();
  for (const monde of [b, coupe]) monde.etats.reprise = null;
  b.demandes[7] = { demande_le: date };
  await b.jouer(reprise);
  assert.deepEqual(b.vues.options.effaces, new Set([7]));
  const bornes = Array.from({ length: 13 }, (_, k) => {
    const avant = n => new Date(Date.parse(veille) - n * 86400000).toISOString().slice(0, 10);
    return { debut: avant(60 * (k + 1) + 4), fin: avant(60 * k) };
  });
  assert.deepEqual(b.fenetres, bornes);
  assert.deepEqual(b.suites, [{ mode: "nuit", apres_reprise: true }]);
  assert.equal(b.dernier().bilan.etapes.length, 13);
  cles(b.dernier().bilan, "etapes signalements memoire_mo");
  const enregistrer = coupe.serie.enregistrerFenetre;
  coupe.serie.enregistrerFenetre = (...args) => { coupe.avancer(541000); return enregistrer(...args); };
  for (let k = 0; k < 13; k++) {
    await coupe.jouer(k ? coupe.suites[k - 1] : reprise);
    assert.equal(coupe.dernier().statut, "termine");
    assert.equal(coupe.lancements(), k + 1);
    assert.deepEqual(coupe.trace.slice(-3), ["reprise", "clos", "lancer"]);
    assert.equal(coupe.etats.reprise.fenetres_faites.length, k + 1);
    if (k < 12) {
      cles(coupe.dernier().bilan, "etapes signalements memoire_mo a_suivre");
      assert.equal(coupe.dernier().bilan.a_suivre, true);
      assert.deepEqual(coupe.suites[k], { mode: "reprise", saut: k + 1 });
    }
  }
  assert.deepEqual(coupe.fenetres, bornes);
  assert.deepEqual(coupe.etats.reprise.fenetres_faites, b.etats.reprise.fenetres_faites);
  assert.equal(coupe.etats.reprise.terminee, true);
  assert.deepEqual(coupe.suites.at(-1), b.suites[0]);
  assert.ok(!coupe.trace.includes("cache"));
  await coupe.jouer({ ...reprise, tout_refaire: true });
  assert.deepEqual(coupe.etats.reprise.fenetres_faites, [0]);
});

for (const panne of ["base", "lecture", "etat", "fenetre", "sans_avancee", "dernier_saut"]) await test("Reprise bornée " + panne, async () => {
  const b = await banc();
  b.etats.reprise = null;
  if (panne === "base") {
    const fetch = b.deps.fetch;
    b.deps.fetch = (url, opts) => url.includes("crm_comptes?") ? erreur() : fetch(url, opts);
  }
  if (panne === "lecture") b.deps.odoo = erreur;
  if (panne === "etat") b.serie.ecrireEtat = () => false;
  if (panne === "fenetre") b.serie.enregistrerFenetre = () => ({ ok: false });
  if (panne === "sans_avancee") b.serie.manifeste = () => b.avancer(550000);
  if (panne === "dernier_saut") b.serie.enregistrerFenetre = () => { b.avancer(550000); return { ok: true }; };
  await b.jouer({ ...reprise, saut: panne === "dernier_saut" ? 20 : 0 });
  assert.equal(b.dernier().statut, "echec");
  assert.equal(b.lancements(), 0);
  assert.equal(b.dernier().erreur_code, panne === "base" ? "base_indisponible" : panne === "lecture" ? "odoo_indisponible" :
    ["etat", "fenetre"].includes(panne) ? "blobs_indisponible" : "delai_depasse");
});

await test("Lancement après clôture, refus F1 puis trois jours sans progression", async () => {
  const b = await banc();
  b.etats.reprise = null;
  const stock = creerStockCrm(b.deps);
  const p = await stock.commencerMoteur("nuit", veille);
  assert.deepEqual((await b.jouer(reprise)).donnees, { en_cours: true });
  assert.equal(b.etats.reprise, null);
  assert.equal(b.trace.length, 0);
  await stock.cloreMoteur(p.id, { statut: "echec", bilan: {} });
  await b.jouer({ ...nuit, apres_reprise: true });
  assert.equal(b.lancements(), 0);
  b.serie.enregistrerFenetre = () => ({ ok: false });
  for (let i = 1; i <= 3; i++) {
    await b.jouer();
    assert.equal(b.vues.ctx.etat.repriseALancer, true);
    assert.equal(b.vues.ctx.etat.scoresPublies, false);
    assert.deepEqual(b.trace.slice(-3), ["cache", "clos", "lancer"]);
    assert.deepEqual(b.suites.at(-1), reprise);
    assert.equal(b.lancements(), i);
    const appels = b.appels;
    assert.ok(appels.findLastIndex(a => a.method === "PATCH" && a.url.includes("moteur_passages")) <
      appels.findLastIndex(a => a.url.endsWith("crm-moteur-background")));
    if (i === 1) assert.equal(b.etats.reprise, null);
    await b.jouer(b.suites.at(-1));
    assert.equal(b.etats.reprise.tentatives, i);
    assert.equal(b.etats.reprise.lancee_le, b.vues.ctx.aujourdhui);
    await b.jouer();
    assert.equal(b.lancements(), i);
    b.avancer(86400000);
  }
  await b.jouer();
  assert.ok(b.dernier().bilan.signalements.includes("reprise_bloquee"));
  assert.equal(b.lancements(), 3);
});

await test("Envoi, relance bornée et arrêt propre", async () => {
  const b = await banc();
  let nombre = 1, arret;
  b.modules.canaux.envoyerEmails = ({ message }, { budget, stock }) => {
    assert.equal(message, envoi.message);
    assert.equal(b.dernier().statut, "en_cours");
    assert.ok(stock.ouvrirEnvois);
    budget.verifier();
    b.avancer(550000);
    return { envoyes: nombre, restants: 10, arret };
  };
  await b.jouer(envoi);
  assert.deepEqual(b.suites, [{ ...envoi, saut: 1 }]);
  assert.deepEqual(b.trace, ["clos", "lancer"]);
  cles(b.dernier().bilan, "etapes signalements memoire_mo a_suivre");
  assert.equal(b.dernier().bilan.a_suivre, true);
  await b.jouer({ ...envoi, saut: 20 });
  nombre = 0;
  await b.jouer(envoi);
  arret = "suspendu";
  await b.jouer(envoi);
  assert.equal(b.lancements(), 1);
  assert.equal(b.dernier().statut, "termine");
  cles(b.dernier().bilan, "etapes signalements memoire_mo");
  assert.equal(b.dernier().bilan.etapes[0].compteurs.arret, arret);
  assert.ok(!b.trace.includes("cache"));
});

for (const cas of ["sans", "envoi", "erreur", "refus"]) await test("Notification admin " + cas, async () => {
  const b = await banc();
  let appels = 0;
  b.deps.push = { config: () => ({ ok: true, cles: {} }), stock: stockMemoire({ lignes: [{ role: "admin" }] }),
    envoyer: () => { appels++; return cas === "erreur" ? erreur() : { envoyes: cas === "refus" ? 0 : 1 }; } };
  b.serie.manifeste = erreur;
  await b.jouer({ ...nuit, si_absent: cas !== "sans" });
  assert.equal(appels, cas === "sans" ? 0 : 1);
  assert.equal(b.dernier().statut, "echec");
  assert.equal(b.dernier().erreur_code, "series_illisibles");
  assert.equal(b.dernier().bilan.etapes[0].code, "series_illisibles");
  assert.equal(b.trace.at(-1), "clos");
});

function action(b, verbe, c, donnees) {
  return traiter({ verbe, b: { action: "comptes." + verbe, id: c.id, version: c.version, donnees },
    stock: creerStockCrm(b.deps), deps: b.deps, maintenant: b.deps.maintenant, u: b.utilisateurs.admin });
}
await test("Fusion, report des seuls refus actifs avant rattachement à la principale finale", async () => {
  const b = await banc(3), [a, relais, principale] = b.t.crm_comptes;
  relais.fusion_vers = principale.id;
  const refus = b.t.crm_oppositions;
  const commun = { compte_id: a.id, source: "manuel", empreinte: null, motif: "Demande fictive",
    created_at: "2026-06-08T22:30:00Z", leve_le: null };
  refus.push({ ...commun, canal: "tous" }, { ...commun, canal: "telephone" },
    { ...commun, canal: "email", source: "lien", empreinte: "a".repeat(64) },
    { ...commun, canal: "visite", leve_le: "2026-06-10T12:00:00Z" });
  const suites = [];
  b.modules.plans.sortirCompte = () => {};
  b.modules.plans.apresOpposition = cible => suites.push({ ...cible, rattache: !!a.fusion_vers });
  await assert.rejects(action(b, "fusionner", { ...a, version: a.version + 1 }, { vers: relais.id }), { status: 409 });
  assert.equal(refus.length, 4);
  const { donnees } = await action(b, "fusionner", a, { vers: relais.id });
  const copies = refus.filter(r => r.compte_id === principale.id);
  assert.equal(refus.filter(r => r.compte_id === a.id).length, 4);
  assert.equal(copies.length, 3);
  for (const original of refus.slice(0, 3)) {
    const copie = copies.find(r => r.canal === original.canal);
    assert.equal(copie.empreinte, original.empreinte);
    assert.equal(copie.source, original.source);
    assert.match(copie.motif, /09\/06\/2026/);
    assert.match(copie.motif, /Demande fictive/);
  }
  assert.ok(suites.some(x => x.compte_id === principale.id && x.canal === "tous" && !x.rattache));
  const libre = await action(b, "defusionner", donnees);
  await action(b, "fusionner", libre.donnees, { vers: relais.id });
  assert.equal(refus.filter(r => r.compte_id === principale.id).length, 3);
});
await test("Fusion, cinq sauts, défusion et lecture des séries", async () => {
  const b = await banc(7), comptes = b.t.crm_comptes;
  const chaine = comptes.map((c, i) => ({ ...c, fusion_vers: comptes[i + 1]?.id }));
  const f = tableFusion(chaine);
  assert.equal(f.size, 5);
  assert.equal(f.get(2), 7);
  assert.ok(!f.has(1));
  let sortie;
  b.modules.plans.sortirCompte = p => { sortie = p; };
  const [a, principal] = comptes;
  const { donnees } = await action(b, "fusionner", a, { vers: principal.id });
  assert.equal(donnees.fusion_vers, principal.id);
  assert.deepEqual(sortie, { compte_id: a.id, motif_sortie: "fusion" });
  await b.jouer();
  assert.equal(b.vues.ctx.parOdoo.get(1), principal.id);
  assert.ok(b.vues.ctx.seriesParCompte.has(principal.id));
  assert.equal((await b.vues.ctx.lireLignes({}))[0][1], 2);
  assert.equal((await action(b, "defusionner", donnees)).donnees.fusion_vers, null);
});

await test("Effacement confirmé, F14 seule puis nettoyage différé une fois", async () => {
  const b = await banc(), [c, sans] = b.t.crm_comptes;
  const effacer = (compte = c, confirmation = "EFFACER") => action(b, "effacer_communications", compte, { confirmation });
  await assert.rejects(effacer(c, "non"), { status: 400 });
  await assert.rejects(effacer(), { status: 409, message: "Archivez d'abord le compte." });
  c.archive = sans.archive = true;
  const refus = await creerHandlerCrm(b.deps)({ httpMethod: "POST",
    headers: { authorization: "Bearer crm-banc-admin", host: "essai--commandes-elixir.netlify.app" },
    body: JSON.stringify({ action: "comptes.effacer_communications", id: c.id, donnees: { confirmation: "EFFACER" } }) });
  assert.equal(refus.statusCode, 409);
  assert.deepEqual(b.trace, []);
  sans.odoo_id = null;
  assert.equal((await effacer(sans)).donnees.series, "aucune");
  const noter = b.serie.noterEffacement;
  b.serie.noterEffacement = () => false;
  await assert.rejects(effacer(), { status: 503, message: "Effacement incomplet : réessayez." });
  b.serie.noterEffacement = noter;
  assert.deepEqual((await effacer()).donnees, { envois: 0, cibles: 0, scores: 0, series: "a_la_prochaine_nuit" });
  assert.deepEqual(b.trace, ["F14", "F14", "F14", "demande"]);
  assert.equal(b.seriesMagasin.entrees.size, 0);
  b.etats.reprise = null;
  await b.jouer();
  assert.deepEqual(b.trace.slice(-8), ["purge", "F13", ["effacer", [1]], "fait", "moteur", "cache", "clos", "lancer"]);
  await b.jouer();
  assert.equal(b.trace.filter(Array.isArray).length, 1);
});

await test("Fiche jumelle par CIP ou adresse, aucune fusion automatique", async () => {
  const b = await banc(3);
  const [a, c, d] = b.t.crm_comptes;
  c.cip = a.cip;
  a.adresse = "1 rue Fictive";
  d.adresse = "1 R Fictive";
  b.modules.scores.calculerScores = () => ({
    scores: [c, d].map(compte => ({ compte_id: compte.id, plan_conseille: "lancement",
      motif_conseille: "inscrite_recente", raisons: ["Fiche récente"] })), effectifs,
  });
  await b.jouer();
  assert.equal(b.t.crm_scores.length, 2);
  for (const s of b.t.crm_scores) {
    assert.equal(b.vues.ctx.scores.get(s.compte_id).plan_conseille, null);
    assert.ok(s.raisons.includes("Fiche jumelle possible"));
  }
  assert.ok(b.t.crm_comptes.every(c => !c.fusion_vers));
});

await test("Registre illisible, aucune reprise ni mise à jour des fiches", async () => {
  const b = await banc();
  b.etats.reprise = null;
  b.serie.lireOfficines = erreur;
  await b.jouer();
  assert.equal(b.dernier().erreur_code, "blobs_indisponible");
  assert.equal(b.lancements(), 0);
  assert.ok(!b.trace.includes("registre"));
});

await test("Seuil de 90 %, signaux dédupliqués et mois lourd", async () => {
  const b = await banc(9);
  b.etats.moteur = { fiches_lues: 10 };
  b.serie.manifeste = () => ({ dernier_jour_complet: veille, mois: { "2027-03": { octets: 3200000 } } });
  b.modules.plans.appliquerPlans = () => ({ ...plan, journal: 301, signalements: ["sans_responsable", "sans_responsable"] });
  await b.jouer();
  assert.equal(b.dernier().statut, "termine");
  assert.deepEqual(b.dernier().bilan.signalements.sort(), ["journal_lourd", "mois_lourd", "sans_responsable"]);
});

function tenterEcritures(b) {
  b.modules.plans.appliquerPlans = async ctx => {
    b.vues.ctx = ctx;
    await ctx.stock.entrerEnPlan([{}]);
    try { await ctx.stock.avancerInscription(randomUUID(), 0, null, { statut: "sorti", motif_sortie: "bloquee" }); }
    catch (e) { if (e.status !== 409) throw e; }
    return { ...plan, entrees: 0 };
  };
}
function verifierProgression(b) {
  assert.equal(b.dernier().bilan.etapes[7].statut, "ok");
  assert.ok(!b.appels.some(a => /crm_(entrer_en_plan|avancer_inscription)/.test(a.url)));
}

await test("Référence conservée deux nuits, troisième alerte puis reprise", async () => {
  const b = await banc();
  b.etats.moteur = { facturees_30j: 4, lignes_veille: 6 };
  tenterEcritures(b);
  for (const n of [1,2,3,4]) {
    if (n === 4) b.modules.plans.appliquerPlans = () => plan;
    await b.jouer();
    if (n < 4) verifierProgression(b);
    const e = b.etats.moteur;
    assert.equal(e.coupures_de_suite, n < 3 ? n : 0);
    assert.deepEqual([e.facturees_30j,e.lignes_veille], n < 3 ? [4,6] : [1,1]);
    assert.equal(e.bilan.signalements.includes("coupe_circuit"), n < 4);
    // La date de la dernière coupure survit à l'acceptation de la nouvelle référence.
    assert.equal(e.derniere_coupure, dateDe(jourIndex(aujourd) + Math.min(n, 3) - 1));
    assert.equal(b.vues.ctx.etat.volumesVerifies, n === 1);
    b.avancer(86400000);
  }
});

await test("Délai dépassé pendant la lecture", async () => {
  const b = await banc();
  b.serie.lire = () => { b.avancer(721000); return { complet: true, lignes: [] }; };
  await b.jouer();
  assert.equal(b.dernier().statut, "echec");
  assert.equal(b.dernier().erreur_code, "delai_depasse");
  assert.ok(b.dernier().bilan.etapes.slice(5).every(e => e.statut === "saute"));
});

await test("Purge entre minuit à Paris et minuit UTC", async () => {
  const b = await banc(2,true,"2027-03-09T23:30:00Z");
  b.t.crm_reglages[0].moteur = { conservation: { envois_mois: 1, cibles_mois: 1 } };
  await b.jouer();
  assert.equal(b.dernier().statut, "termine");
});

await test("Fiche rattachée connue, inconnue et CIP non conforme", async () => {
  const b = await banc(), f = b.odoo.partenaires[0];
  f.commercial_partner_id = [9999];
  b.odoo.partenaires.push({ ...f, id: 701 }, { ...f, id: 700, commercial_partner_id: [700], cip: "GROSSISTE" });
  for (let n = 0; n < 2; n++) {
    await b.jouer();
    assert.equal(b.vues.ctx.fiches.get(1).etat, "eligible");
    assert.equal(b.registre[701], undefined);
    assert.equal(b.registre[700], undefined);
    b.avancer(86400000);
  }
});

await test("Panne des commerciaux après une lecture réussie", async () => {
  const b = await banc(), ex = b.deps.odoo;
  await b.jouer();
  b.avancer(86400000);
  b.deps.odoo = (modele,...args) => modele === "res.users" ? erreur() : ex(modele,...args);
  await b.jouer();
  assert.equal(b.dernier().bilan.etapes[3].compteurs.modifies, 0);
  assert.ok(b.t.crm_comptes.every(c => c.commercial_odoo_email === "commercial@banc.test"));
});

await test("Archives et historique du doublon", async () => {
  const b = await banc(), [a,p] = b.t.crm_comptes;
  a.fusion_vers = p.id;
  for (const [archive,principal] of [[false,false],[true,false],[false,true]]) {
    a.archive = archive;
    p.archive = principal;
    await b.jouer();
    const ctx = b.vues.ctx, cible = principal ? a : p;
    assert.equal(ctx.parOdoo.get(1), cible.id);
    assert.equal(ctx.seriesParCompte.get(cible.id).at(-1)[1], 20);
    assert.equal((await ctx.lireLignes({}))[0][1], cible.odoo_id);
  }
});

for (const panne of ["lecture","empreinte"]) await test("Modèle isolé en erreur de "+panne, async () => {
  const b = await banc();
  const noms = "risque baisse croissance demarrage activation retours gains gestes affinite".split(" ");
  b.t.crm_modeles = noms.map(nom => ({ id: randomUUID(), nom, actif: true, fiable: true, mesures: { nom }, entraine_le: aujourd, empreinte: "a" }));
  let essais = 0;
  b.serie.lireModele = nom => {
    if (nom === "risque") {
      essais++;
      if (panne === "lecture") erreur();
      return { empreinte: "b", parametres: {} };
    }
    return { empreinte: "a", parametres: {} };
  };
  b.modules.scores.entrainerModeles = (await import("../netlify/functions/_crm-scores.js")).entrainerModeles;
  await b.jouer();
  function verifierModeles() {
    assert.equal(Object.values(b.vues.ctx.modeles).filter(m => m.fiable).length, 8);
    assert.deepEqual(b.vues.ctx.modeles.risque, { fiable: false, parametres: null, mesures: { nom: "risque" }, entraine_le: aujourd });
  }
  assert.equal(essais, panne === "lecture" ? 3 : 1);
  assert.equal(b.dernier().bilan.etapes[5].statut, "ok");
  verifierModeles();
  b.modules.scores.entrainerModeles = ctx => { ctx.modeles = {}; erreur(); };
  await b.jouer();
  assert.equal(b.dernier().bilan.etapes[5].code, "modele");
  verifierModeles();
});

await test("Reprise réelle, entraînement forcé, cadence et première vague, figeage trente jours après une panne de trois nuits", async () => {
  const b = await banc(90);
  for (const nom of ["series","scores","plans","promotions","contenus","canaux"]) delete b.modules[nom];
  const series = creerSeriesCrm(b.deps), jour = n => dateDe(jourIndex(veille)+n);
  const facture = b.odoo.lignesFacture[0];
  b.odoo.lignesFacture = b.odoo.partenaires.slice(0,45).map(f => ({ ...facture, id: f.id, date: jour(-70), partner_id: [f.id,f.name] }));
  for (const m of b.t.crm_equipe) m.capacite_jour = 10;
  await b.jouer(reprise);
  assert.equal(b.dernier().statut, "termine", JSON.stringify(b.dernier().bilan));
  const versions = (numero, references = numero, fige = false) => {
    const actifs = b.t.crm_modeles.filter(m => m.actif);
    assert.equal(new Set(actifs.map(m => m.nom)).size, 9);
    for (const m of actifs) {
      const reference = ["activation","retours"].includes(m.nom);
      assert.deepEqual([m.numero, m.fige], reference ? [references, fige] : [numero, false], m.nom);
    }
  };
  const passer = async n => {
    if (n) {
      b.avancer(86400000);
      // Une vente hors CRM par jour : la nuit suivante a une référence de volume.
      assert.ok((await series.enregistrerFenetre({ lignes: [[jourIndex(jour(n)), 999999, 1, 1, 10]] }, { debut: jour(n), fin: jour(n) })).ok);
    }
    await b.jouer(n ? { ...nuit, entrainer: n === 1 } : b.suites[0]);
    const { bilan, statut } = b.dernier();
    assert.equal(statut, "termine", JSON.stringify(bilan.etapes));
    for (const e of bilan.etapes) assert.equal(e.statut,"ok",JSON.stringify(e));
    return bilan.etapes[7].compteurs;
  };
  for (let n = 0; n < 8; n++) {
    assert.equal((await passer(n)).entrees, 0);
    if (!n) {
      assert.equal(b.t.crm_modeles.length, 9);
      for (const nom of ["retours","gains"]) {
        const m = b.t.crm_modeles.find(m => m.nom === nom);
        assert.ok(Array.isArray(m.mesures.table));
        assert.deepEqual(m.mesures.table, (await series.lireModele(nom)).parametres);
      }
    }
    versions(n ? 2 : 1);
  }
  b.t.crm_plans.push({ ...PLANS_DEFAUT.reconquete, code: "reconquete", version: 1, etat: "actif", responsable_email: "admin@banc.test" });
  // Démarrage pendant une panne : rien n'entre, rien n'est figé ni refait.
  assert.ok((await series.ecrireEtat("moteur", { ...await series.lireEtat("moteur"), lignes_veille: 100 })));
  for (let n = 8; n < 11; n++) {
    assert.equal((await passer(n)).entrees, 0);
    assert.ok(b.dernier().bilan.signalements.includes("coupe_circuit"));
    versions(2);
  }
  // Quatrième nuit : la panne est devenue la référence. Les entrées se font, les références restent en place, non figées.
  assert.equal((await passer(11)).entrees, 45);
  assert.ok(!b.dernier().bilan.signalements.includes("coupe_circuit"));
  versions(3, 2);
  for (let n = 12; n < 40; n++) await passer(n);
  const autres = b.t.crm_modeles.find(m => m.nom === "risque" && m.actif).numero;
  versions(autres, 2);
  // Trente jours après la dernière coupure, elles sont refaites puis figées.
  await passer(40);
  const figees = [b.t.crm_modeles.find(m => m.nom === "risque" && m.actif).numero, 3, true];
  versions(...figees);
  const lignes = b.odoo.partenaires.map(f => [jourIndex(jour(-70)), f.id, 1, 2, 20]);
  assert.ok((await series.enregistrerFenetre({ lignes }, { debut: jour(-70), fin: jour(-70) })).ok);
  assert.equal((await passer(41)).entrees, 0);
  assert.equal(b.dernier().bilan.plans.apercu.reconquete.pharmacies.essai, 45);
  assert.ok(b.dernier().bilan.signalements.includes("entrees_en_masse"));
  versions(...figees);
});

await test("Simulation des plans sans écriture, annulation comptée une seule fois", async () => {
  const b = await banc(46);
  b.etats.moteur = { entrees: Array(7).fill(0) };
  const p = { ...PLANS_DEFAUT.reconquete, code: "reconquete", version: 1, etat: "actif", responsable_email: "admin@banc.test" };
  b.t.crm_plans.push(p);
  b.modules.scores.calculerScores = ctx => ({ effectifs, scores: [...ctx.comptes.keys()].map(compte_id =>
    ({ compte_id, plan_conseille: p.code, motif_conseille: "perdue" })) });
  const compte_id = b.t.crm_comptes[0].id, inscription_id = randomUUID();
  b.t.crm_plan_inscriptions.push({ id: inscription_id, compte_id, plan: p.code, source: "manuel", statut: "en_cours",
    assigne_email: p.responsable_email, motif: "perdue", entree: aujourd, sequence: p.etapes.perdue, rang: 0, version: 1 });
  b.t.crm_activites.push({ id: randomUUID(), origine: "plan", inscription_id, compte_id, statut: "a_faire",
    canal: "telephone", rang_plan: 0, version: 1, assigne_email: p.responsable_email });
  b.modules.canaux = { ...await import("../netlify/functions/_crm-canaux.js"),
    opposes: async ({ canal }) => ({ comptes: new Set(canal === "telephone" ? [compte_id] : []), empreintes: new Set() }) };
  const appels = [], fetch = b.deps.fetch;
  let pendant;
  b.deps.fetch = (url, opts) => {
    if (pendant && opts.method !== "GET") pendant.push(opts.method);
    return fetch(url,opts);
  };
  b.modules.plans.appliquerPlans = async ctx => {
    pendant = [];
    appels.push(pendant);
    try { return await appliquerPlans(ctx); }
    finally { pendant = null; }
  };
  await b.jouer();
  assert.equal(appels.length, 2, JSON.stringify(b.dernier().bilan.etapes));
  assert.deepEqual(appels[0], []);
  assert.ok(appels[1].includes("PATCH") && appels[1].includes("POST"));
  assert.equal(b.dernier().bilan.etapes[7].compteurs.annulees, 1);
  assert.equal(b.dernier().bilan.etapes[7].compteurs.entrees, 45);
  assert.equal(b.etats.moteur.entrees.at(-1), null);
});

async function nuitsEntrees(historique = Array(7).fill(0), autrePlan) {
  const b = await banc(autrePlan === "lancement" ? 65 : 32);
  const p = { ...PLANS_DEFAUT.reconquete, code: "reconquete", version: 1, etat: "actif", responsable_email: "admin@banc.test" };
  b.t.crm_plans.push(p);
  b.t.crm_plan_inscriptions.push({ id: randomUUID(), plan: p.code, source: "moteur", statut: "sorti" });
  b.etats.moteur = { entrees: historique, facturees_30j: 1, lignes_veille: 1 };
  if (autrePlan === "lancement") {
    for (const f of b.odoo.partenaires) f.street = f.id + " rue fictive";
    for (const c of b.t.crm_comptes) c.adresse = c.odoo_id + " rue fictive";
  }
  if (autrePlan) b.t.crm_plans.push({ ...PLANS_DEFAUT[autrePlan], code: autrePlan, version: 1,
    etat: "actif", responsable_email: p.responsable_email });
  let numero = 0;
  const jour = () => dateDe(jourIndex(veille) + numero);
  b.serie.manifeste = () => ({ dernier_jour_complet: jour() });
  b.modules.canaux = { ...await import("../netlify/functions/_crm-canaux.js"), ...b.modules.canaux };
  b.modules.scores = { ...await import("../netlify/functions/_crm-scores.js"), ...b.modules.scores };
  const decisions = [], refusLus = [];
  b.modules.plans.appliquerPlans = async ctx => {
    refusLus.push(ctx.historiqueEntrees.refus_entrees);
    const r = await appliquerPlans(ctx);
    decisions.push(r.signalements.includes("entrees_en_masse"));
    return r;
  };
  return async (nombre, mode = "", avancer = true) => {
    refusLus.length = 0;
    decisions.length = 0;
    b.t.crm_reglages[0].moteur = { suspendu: mode === "suspension" };
    p.etat = mode === "pause" ? "en_pause" : "actif";
    b.serie.lire = ({ depuis, jusqua }) => ({ complet: true, lignes: mode !== "panne" && depuis <= jour() && jour() <= jusqua
      ? [[jourIndex(jour()), 1, 1, 2, 20]] : [] });
    b.modules.scores.calculerScores = ctx => ({ effectifs, scores: [...ctx.comptes.keys()]
      .map((compte_id, i) => mode === "developpement" && i < nombre
        ? { compte_id, plan_conseille: "developpement", motif_conseille: "potentiel" }
        : i < nombre ? { compte_id, plan_conseille: p.code, motif_conseille: "perdue" }
        : autrePlan === "lancement" ? { compte_id, plan_conseille: "lancement", motif_conseille: "inscrite_recente" }
        : { compte_id }) });
    await b.jouer();
    const { bilan, statut } = b.dernier();
    assert.equal(statut, "termine", JSON.stringify(bilan.etapes));
    assert.equal(bilan.etapes[7].statut, "ok");
    if (avancer) {
      numero++;
      b.avancer(86400000);
    }
    const prioritaires = b.t.crm_plan_inscriptions.filter(i => i.motif_sortie === "plan_prioritaire").length;
    return { ...b.etats.moteur, faites: bilan.etapes[7].compteurs.entrees,
      alerte: bilan.signalements.includes("entrees_en_masse"), decisions: [...decisions], refusLus: [...refusLus], prioritaires };
  };
}

await test("Ancien état sans jour, date de Paris même avant minuit UTC", async () => {
  const b = await banc(2, true, "2027-03-09T23:30:00Z");
  b.etats.moteur = { entrees: [7] };
  await b.jouer();
  assert.deepEqual(b.etats.moteur.entrees, [7, null]);
  assert.equal(b.etats.moteur.jour, aujourd);
  b.avancer(3600000);
  await b.jouer();
  assert.deepEqual(b.etats.moteur.entrees, [7, null]);
});

await test("Recalculs après dépassement, issue au troisième jour de Paris seulement", async () => {
  const passer = await nuitsEntrees();
  for (const [jour, avance] of [[1,false],[1,false],[1,true],[2,false],[2,true],[3,true]]) {
    const n = await passer(31, "", avance);
    assert.deepEqual(n.refusLus, [jour - 1, jour - 1]);
    assert.deepEqual(n.decisions, [jour < 3, jour < 3]);
    assert.deepEqual([n.faites, n.refus_entrees, n.alerte], jour < 3 ? [0, jour, true] : [31, 0, false]);
    assert.deepEqual(n.entrees, [...Array(7).fill(0), ...[null, null, 31].slice(0, jour)]);
  }
});

await test("Une suspension pendant les recalculs préserve les refus du jour et des jours précédents", async () => {
  const passer = await nuitsEntrees();
  await passer(31);
  await passer(31, "suspension", false);
  const refus = await passer(31, "", false);
  assert.deepEqual(refus.refusLus, [1, 1]);
  assert.equal(refus.refus_entrees, 2);
  await passer(31, "suspension", false);
  const recalcul = await passer(31);
  assert.deepEqual(recalcul.refusLus, [1, 1]);
  assert.deepEqual([recalcul.refus_entrees, recalcul.faites], [2, 0]);
  assert.equal((await passer(31)).faites, 31);
});

await test("Recalculs normaux, les nombres s’additionnent et priment sur les nuits non comptées", async () => {
  const passer = await nuitsEntrees([6]);
  await passer(0, "pause", false);
  await passer(2, "", false);
  await passer(5, "", false);
  const n = await passer(5, "suspension");
  assert.deepEqual(n.entrees, [6, 5]);
});

await test("Trois coupures le même jour conservent la référence, puis retour sain", async () => {
  const passer = await nuitsEntrees();
  for (let i = 0; i < 3; i++) {
    const n = await passer(0, "panne", false);
    assert.deepEqual([n.coupures_de_suite, n.facturees_30j, n.lignes_veille, n.derniere_coupure], [1, 1, 1, aujourd]);
  }
  assert.equal((await passer(0)).coupures_de_suite, 0);
});

await test("Une nuit à zéro interrompt les refus", async () => {
  const passer = await nuitsEntrees();
  const nuits = [await passer(31), await passer(0), await passer(31)];
  assert.deepEqual(nuits.map(n => n.refus_entrees), [1, 0, 1]);
  assert.deepEqual(nuits[2].entrees.slice(-3), [null, 0, null]);
});

await test("Seul le plan jamais parti est actif, nuit non comptée", async () => {
  const passer = await nuitsEntrees([], "lancement");
  const n = await passer(5, "pause");
  assert.equal(n.faites, 60);
  assert.deepEqual(n.entrees, [null]);
});

await test("Première vague de 60 et cinq entrées surveillées", async () => {
  const passer = await nuitsEntrees(undefined, "lancement");
  const n = await passer(5);
  assert.equal(n.faites, 65);
  assert.equal(n.entrees.at(-1), 5);
});

await test("Sorties pour plan prioritaire uniquement lors de l’issue", async () => {
  const passer = await nuitsEntrees(undefined, "developpement");
  assert.equal((await passer(3, "developpement")).faites, 3);
  const nuits = [await passer(31), await passer(31), await passer(31)];
  assert.deepEqual(nuits.map(n => n.faites), [0, 0, 31]);
  assert.deepEqual(nuits.map(n => n.prioritaires), [0, 0, 3]);
});

async function verifierReprise(passer, nombre, mode = "") {
  const nuits = [];
  for (let i = 0; i < 3; i++) nuits.push(await passer(nombre, mode));
  assert.deepEqual(nuits.map(n => n.faites), [0, 0, 31]);
  assert.deepEqual(nuits.map(n => n.alerte), [true, true, false]);
  assert.deepEqual(nuits.map(n => n.refus_entrees), [1, 2, 0]);
  assert.deepEqual(nuits[2].entrees.slice(-3), [null, null, 31]);
  for (const n of nuits) assert.deepEqual(n.decisions, [n.alerte, n.alerte]);
}

for (const mode of ["suspension", "pause"]) await test("Reprise après quatorze nuits de " + mode, async () => {
  const passer = await nuitsEntrees();
  let dernier;
  for (let i = 0; i < 14; i++) {
    dernier = await passer(31, mode);
    assert.equal(dernier.faites, 0);
  }
  await verifierReprise(passer, 31);
  assert.deepEqual(dernier.entrees, [...Array(7).fill(0), ...Array(14).fill(null)]);
});

await test("Panne des ventes, vague à la quatrième nuit puis reprise des entrées en masse", async () => {
  const passer = await nuitsEntrees();
  const panne = [];
  for (let i = 0; i < 4; i++) panne.push(await passer(1, "panne"));
  assert.deepEqual(panne.map(n => n.faites), [0, 0, 0, 1]);
  assert.deepEqual(panne.map(n => n.bilan.signalements.includes("coupe_circuit")), [true, true, true, false]);
  await verifierReprise(passer, 32);
  assert.deepEqual(panne[3].entrees.slice(-4), [null, null, null, 1]);
});

await test("Huit nuits suspendues, refus de 31 puis exactement 30 entrées", async () => {
  const passer = await nuitsEntrees();
  for (let i = 0; i < 8; i++) await passer(31, "suspension");
  const refus = await passer(31), reprise = await passer(30);
  assert.deepEqual([refus.alerte, reprise.alerte, reprise.faites], [true, false, 30]);
  assert.deepEqual(reprise.entrees.slice(-10), [...Array(9).fill(null), 30]);
  assert.equal(reprise.refus_entrees, 0);
});

await test("Ancien état, refus conservés pendant la progression seule, zéro sans candidate", async () => {
  const passer = await nuitsEntrees([1, 2, 3, 4, 5, 6, 7]);
  const nuits = [await passer(31), await passer(31, "suspension"), await passer(31), await passer(31), await passer(0)];
  assert.deepEqual(nuits.map(n => n.refus_entrees), [1, 1, 2, 0, 0]);
  assert.deepEqual(nuits.at(-1).entrees, [1, 2, 3, 4, 5, 6, 7, null, null, null, 31, 0]);
});

await test("Trente nuits conservées, six valeurs comptées ne déclenchent pas la garde", async () => {
  const passer = await nuitsEntrees([...Array(7).fill(0), ...Array(23).fill(null)]);
  await passer(31, "pause");
  const n = await passer(31);
  assert.equal(n.faites, 31);
  assert.deepEqual(n.entrees, [...Array(5).fill(0), ...Array(24).fill(null), 31]);
});

console.log("Moteur CRM :", ok, "ok,", ko, "ko");
process.exit(ko ? 1 : 0);
