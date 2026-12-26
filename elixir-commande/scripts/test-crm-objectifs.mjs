import assert from "node:assert/strict";
import { creerBancCrm } from "./banc/crm-banc.mjs";
import { creerStockCrm } from "../netlify/functions/_crm-stock.js";
import { aDecider, mettreAJourObjectifs, moisEnCours, traiter } from "../netlify/functions/_crm-objectifs.js";
import { jourIndex } from "../netlify/functions/_crm-ml.js";
import { joursOuvresEntre } from "../netlify/functions/_crm-calendrier.js";

let ok = 0, ko = 0;
async function test(nom, essai) {
  try { await essai(); ok++; }
  catch (e) { console.error("✗", nom, e); ko++; }
}

const periode = "2027-03", jour = "2027-03-10", date = "2027-03-09", email = "commercial@banc.test";
const codes = ["ca_total", "ca_courant", "pharmacies_actives", "reconquete_retenues", "reconquete_retours",
  "reconquete_ca_preserve", "lancement_premieres_commandes", "lancement_installees", "developpement_gain",
  "actions_realisees", "whatsapp_joignables"];
const principaux = ["ca_total", "reconquete_retenues", "lancement_premieres_commandes", "developpement_gain"];
const identifiant = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
let numero = 10000;
const action = (options = {}) => ({ id: identifiant(numero++), origine: "plan", statut: "fait", resultat_code: "joint", assigne_email: email,
  echeance: date + "T12:00:00Z", realise_at: date + "T12:00:00Z", ...options });

async function banc(schemaLot = true) {
  const b = await creerBancCrm({ date: jour + "T11:00:00Z", schemaLot });
  const { tables: t, deps, utilisateurs } = b;
  const config = t.crm_reglages[0];
  Object.assign(config, { jalons: {}, objectif_mensuel_global: 2300, moteur: {} });
  t.crm_equipe = [{ ...t.crm_equipe.find(m => m.email === email), capacite_jour: 8 }];
  t.crm_activites = [];
  const [a, c, d] = t.crm_comptes.map(x => x.id);
  const plans = ["reconquete", "lancement", "developpement"].map((code, i) => ({
    id: identifiant(i + 1), code, modele: code, etat: "actif", etapes: {}, responsable_email: email, textes_relus_le: date,
  }));
  function entree(plan, motif, compte_id, options = {}) {
    return { plan, motif, compte_id, assigne_email: email, sequence: [{}, {}], statut: "en_attente", temoin: false,
      attendu: 0.3, reference: 100, score: 0.7, ...options };
  }
  const inscriptions = [entree("reconquete", "silence", a), entree("lancement", "inscrite_recente", c),
    entree("developpement", "potentiel", d)];
  inscriptions.forEach((i, n) => { i.id = identifiant(10 + n); });
  const scores = new Map([[a, { compte_id: a, joignable: { whatsapp: true } }],
    [c, { compte_id: c, exclusion: "bloquee", joignable: { whatsapp: true } }],
    [d, { compte_id: d, ecart_semblables: 240, croissance: 0.7, plan_conseille: "developpement" }]]);
  const historique = [["2026-12", 22, 100], ["2027-01", 20, 110], ["2027-02", 20, 120]]
    .map(([p, jours, taux]) => [jourIndex(p + "-05"), jours * taux, jours * 50]);
  const serie = [...historique, [jourIndex("2027-03-01"), 800, 600], [jourIndex(date), -100, -100]];
  const seriesParCompte = new Map([[a, serie]]);
  const brutes = serie.map(([j, ca]) => [j, 1, 1, 10, ca]);
  const gains = [{ de: 0, a: 0.49, gain: 12 }, { de: 0.5, a: 1, gain: 200 }];
  const series = {
    manifeste: async () => ({ dernier_jour_complet: date }),
    lire: async ({ depuis, jusqua }) => ({ complet: true, lignes: brutes.filter(([j]) => j >= jourIndex(depuis) && j <= jourIndex(jusqua)) }),
    lireProduits: async () => ({}), lireModele: async () => ({ empreinte: "fictive", parametres: gains }),
  };
  deps.modules = {
    fiches: { tableFusion: () => new Map() }, series: { creerSeriesCrm: () => series }, plans: { chargePersonnes: async () => new Map() },
    contenus: { PLANS_DEFAUT: Object.fromEntries(plans.map(p => [p.code, p])) },
    canaux: { etatCanaux: async () => ({ canaux: [] }) }, promotions: { menusDuSite: async () => [] },
  };
  const stock = creerStockCrm(deps), bilan = { plans: { apercu: {} }, signalements: [] };
  const ctx = { stock, deps, maintenant: deps.maintenant, aujourdhui: jour, date, equipe: t.crm_equipe, plans,
    bilan, inscriptions, scores, seriesParCompte, modeles: { gains: { parametres: gains }, demarrage: { mesures: { valeur_installee: 400 } } },
    reglages: { objectifs: { part_ecart: 0.25, taux_depart: { reconquete: 0.1, developpement: 0.1, lancement: 0.1 } } } };
  if (schemaLot) {
    t.crm_plans = plans;
    t.crm_plan_inscriptions = [...inscriptions];
    t.crm_scores = [...scores.values()];
    t.crm_moteur_passages.push({ mode: "nuit", statut: "termine", date_calcul: date, bilan });
    t.crm_modeles.push({ nom: "gains", actif: true, empreinte: "fictive" },
      { nom: "demarrage", actif: true, mesures: ctx.modeles.demarrage.mesures });
  }
  async function appel(verbe, parametres = {}, role = "admin") {
    const u = { ...utilisateurs[role], role };
    return (await traiter({ ...ctx, u, verbe, ressource: "objectifs", b: { action: "objectifs." + verbe, ...parametres } })).donnees;
  }
  const objectif = (code, p = periode, portee) => t.crm_objectifs.find(o =>
    o.periode === p && o.indicateur === code && (!portee || o.perimetre === portee));
  const realise = (code, portee) => t.crm_objectifs_realises.find(r => r.objectif_id === objectif(code, periode, portee).id);
  function clore(indice, options = {}) {
    const i = { ...inscriptions[indice], id: identifiant(100 + t.crm_plan_inscriptions.length), statut: "reussi",
      sortie: date, resultat: { contact_le: date, gain: 350 }, ...options };
    t.crm_plan_inscriptions.push(i);
    return i;
  }
  return { b, ctx, t, config, series, brutes, objectif, realise, appel, clore, nuit: () => mettreAJourObjectifs(ctx) };
}

await test("Tableau exhaustif, mois suivant et quatre objectifs de tête", async () => {
  const { nuit, t, appel, ctx } = await banc();
  for (let n = 0; n < 4; n++) ctx.inscriptions.push({ ...ctx.inscriptions[0], id: identifiant(900 + n) });
  assert.deepEqual(await nuit(), { proposes: 24, realises: 12 });
  for (const p of [periode, "2027-04"]) {
    const liste = t.crm_objectifs.filter(o => o.periode === p);
    assert.deepEqual([...new Set(liste.map(o => o.indicateur))].sort(), [...codes].sort());
    assert.equal(liste.filter(o => o.perimetre === "personne:" + email).length, 1);
    assert.ok(liste.every(o => o.libelle && ["eur", null].includes(o.unite ?? null)));
  }
  const s = await appel("synthese");
  assert.deepEqual(s.tete.map(l => l.objectif.indicateur), principaux);
  assert.equal(s.suivis.length, 8);
  assert.deepEqual(s.jours_ouvres, { passes: 7, total: 22 });
  assert.equal(s.donnees_du, date);
  assert.deepEqual(s.mois, await moisEnCours(ctx));
  assert.equal(s.mois.projection, 2200);
  assert.equal(s.moyens[0].phrase, "Pour tenir la proposition du calcul (non validée), il faut 3 actions par semaine ; la répartition réglée en permet 40 pour tous les plans.");
  const { id, version } = s.tete[1].objectif;
  await appel("valider", { donnees: { objectifs: [{ id, version, cible: 10 }] } });
  assert.equal((await appel("synthese")).moyens[0].phrase, "Pour tenir la cible il faut 12 actions par semaine ; la répartition réglée en permet 40 pour tous les plans.");
});

await test("Droite journalière, sans saison, apports uniques et nouvelles pharmacies", async () => {
  const { ctx, objectif, nuit } = await banc();
  ctx.seriesParCompte.set("nouvelle", [[jourIndex("2027-02-05"), 200, 200]]);
  await nuit();
  const o = objectif("ca_total");
  assert.equal(o.detail.pente, 10);
  assert.equal(o.detail.nouvelles, 220);
  assert.equal(o.detail.niveau, 140 * 22);
  assert.deepEqual(o.detail.apports, { reconquete: 10, lancement: 40, developpement: 20 });
  assert.equal(o.proposition, 140 * 22 + 70);
  assert.equal(objectif("ca_total", "2027-04").proposition, 150 * 22 + 70);
  assert.deepEqual(o.detail.fourchette, [3080, 3080]);
  assert.deepEqual(objectif("reconquete_retenues").detail.fourchette, [-70.59, 90.59]);
});

await test("Interpolation des jalons selon les jours ouvrés", async () => {
  const { config, objectif, nuit } = await banc();
  config.jalons = { "2027-09-30": 9000, "2028-03-31": 12000 };
  await nuit();
  const cible = 2860 + (9000 - 2860) * 22 / joursOuvresEntre("2027-03-01", "2027-09-30");
  assert.equal(objectif("ca_total").proposition, Math.round(cible * 100) / 100);
});

await test("Nuit idempotente et remplacement explicite sans effacer la cible", async () => {
  const { nuit, appel, objectif, brutes } = await banc();
  await nuit();
  const { id, version, proposition } = objectif("ca_total");
  await appel("valider", { donnees: { objectifs: [{ id, version, cible: 1234 }] } });
  brutes[2][4] += 500;
  assert.equal((await nuit()).proposes, 0);
  assert.equal(objectif("ca_total").proposition, proposition);
  assert.equal((await appel("proposer", { donnees: { periode } })).ecrits, 12);
  const o = objectif("ca_total");
  assert.notEqual(o.proposition, proposition);
  assert.equal(o.statut, "valide");
  assert.equal(o.cible, 1234);
  assert.equal(o.valide_par, "admin@banc.test");
  assert.equal(o.version, 3);
});

await test("Population active sans témoins, valeurs des trois plans, plafond et charge", async () => {
  const { ctx, nuit, objectif } = await banc();
  const [r, l] = ctx.inscriptions;
  ctx.inscriptions.push({ ...r, attendu: 0.5, reference: 300 }, { ...r, attendu: null, reference: 200 },
    { ...r, temoin: true, attendu: 1, reference: 900 }, { ...r, statut: "en_pause", attendu: 1, reference: 950 });
  l.attendu = 0.95;
  ctx.deps.modules.plans.chargePersonnes = async ({ du }) => new Map([[email, new Map([[du, 3]])]]);
  await nuit();
  const h = objectif("reconquete_retenues").detail;
  assert.equal(h.taux_naturel, 0.4);
  assert.equal(h.taux, 0.5);
  assert.equal(h.valeur, 200);
  assert.equal(h.capacite, 103.8);
  assert.equal(h.file, 3);
  assert.equal(h.etapes_par_inscription, 2);
  assert.equal(objectif("lancement_premieres_commandes").detail.taux, 1);
  assert.equal(objectif("lancement_premieres_commandes").detail.valeur, 400);
  assert.equal(objectif("developpement_gain").detail.valeur, 200);
});

await test("Aperçu de la nuit terminée, sans relire un passage en cours", async () => {
  const { ctx, t, appel, objectif } = await banc();
  for (const [i, p] of ctx.plans.entries()) {
    p.etat = "preparation";
    ctx.bilan.plans.apercu[p.code] = { pharmacies: { [ctx.inscriptions[i].motif]: 10 }, charge: [{ email, actions: 10 }],
      hypotheses: { attendu_moyen: 0.1, reference_mediane: 120, ecart_median: 320 } };
  }
  t.crm_moteur_passages.push({ mode: "nuit", statut: "en_cours", bilan: {} });
  t.crm_modeles.shift();
  await appel("proposer", { donnees: { periode } });
  for (const [i, code] of principaux.slice(1).entries()) {
    const h = objectif(code).detail;
    assert.equal(h.taux_naturel, 0.1);
    assert.equal(h.taux, 0.2);
    assert.equal(h.valeur, [120, 400, 80][i]);
  }
});

await test("Développement sans tranche, part réglée de l'écart", async () => {
  const { ctx, nuit, objectif } = await banc();
  delete ctx.modeles.gains;
  ctx.reglages.objectifs.part_ecart = 0.5;
  await nuit();
  assert.equal(objectif("developpement_gain").detail.valeur, 120);
});

await test("Sources manquantes, aucune proposition de plan", async () => {
  const { ctx, nuit, objectif, t } = await banc();
  ctx.inscriptions[0].attendu = null;
  delete ctx.modeles.demarrage;
  ctx.inscriptions.pop();
  await nuit();
  assert.equal(t.crm_objectifs.filter(o => o.perimetre.startsWith("plan:")).length, 0);
  assert.equal(objectif("ca_total").proposition, 2860);
});

for (const n of [29, 30]) await test("Mesure par motif à " + n + " clôtures", async () => {
  const { nuit, objectif, clore } = await banc();
  for (let i = 0; i < n; i++) clore(0, { attendu: 0.25, statut: i < 15 ? "reussi" : "sans_effet" });
  clore(0, { temoin: true });
  clore(0, { motif: "perdue" });
  clore(0, { resultat: {}, attendu: 1 });
  await nuit();
  const h = objectif("reconquete_retenues").detail;
  assert.equal(h.source, n === 30 ? "mesure" : "hypothese_de_depart");
  assert.equal(h.taux_naturel, n === 30 ? 0.25 : 0.3);
  assert.equal(h.taux, n === 30 ? 0.5 : 0.4);
  assert.equal(h.n, n);
});

await test("Réalisés, volets disjoints, points, écarts et motifs de frein", async () => {
  const { t, nuit, realise, clore, appel } = await banc();
  const r = clore(0, { motif: "perdue" });
  clore(0, { statut: "sans_effet" });
  clore(0, { temoin: true });
  clore(0, { sortie: "2027-02-01" });
  clore(1);
  clore(1, { motif: "demarrage" });
  clore(2);
  t.crm_activites.push(action({ inscription_id: r.id, frein: "prix" }), action({ origine: "promotion", assigne_email: "admin@banc.test" }),
    action({ resultat_code: "non_joint" }), action({ origine: "saisie" }), action({ statut: "annule" }));
  await nuit();
  const valeurs = [700, 500, 1, 0, 1, 40, 1, 1, 290, 2, 1];
  const projections = [2200, 1571.43, null, 0, 3.14, 125.71, 3.14, 3.14, 911.43, 6.29, null];
  codes.forEach((code, i) => {
    assert.equal(realise(code).realise, valeurs[i], code);
    assert.equal(realise(code).projection, projections[i], code);
  });
  assert.equal(realise("actions_realisees", "personne:" + email).realise, 1);
  assert.equal(realise("ca_total").projection, 2200);
  assert.deepEqual(realise("ca_total").points.at(-1), { jour: date, realise: 700 });
  codes.slice(3, 9).forEach((code, i) => {
    const m = realise(code);
    assert.equal(m.attendu, [0.3, 0.3, 60, 0.3, 0.3, 60][i]);
    assert.equal(m.detail.observe, [0, 1, 100, 1, 1, 350][i]);
    assert.equal(m.detail.ecart, m.detail.observe - m.attendu);
    assert.equal(m.detail.fourchette, [0.75, 0.75, 106.61, 0.75, 0.75, 150.77][i]);
  });
  assert.deepEqual((await appel("synthese")).pourquoi, [{ plan: "reconquete", nom: null, freins: { prix: 1 } }]);
});

await test("Huit validations au plus, conflit isolé et entrées strictes", async () => {
  const { nuit, appel, t } = await banc();
  await nuit();
  const objectifs = t.crm_objectifs.slice(0, 9).map(({ id, version }) => ({ id, version, cible: 42 }));
  await assert.rejects(appel("valider", { donnees: { objectifs } }), { status: 400 });
  objectifs.pop();
  objectifs[1].version++;
  const r = await appel("valider", { donnees: { objectifs } });
  assert.deepEqual(r.conflits, [objectifs[1].id]);
  assert.equal(r.valides.length, 7);
  assert.ok(r.valides.every(o => o.cible === 42 && o.statut === "valide"));
  await assert.rejects(appel("synthese", { filtres: { periode: "2027-13" } }), { status: 400 });
  await assert.rejects(appel("proposer", { donnees: { periode, remplacer: false } }), { status: 400 });
});

await test("Objectif libre, modification et confidentialité des deux lectures", async () => {
  const { nuit, appel } = await banc();
  const donnees = { periode, indicateur: "libre_visites", libelle: "Visites", unite: "visites",
    perimetre: "personne:" + email, cible: 20, realise_saisi: 4 };
  const { id, version } = await appel("enregistrer", { donnees });
  await nuit();
  assert.equal((await appel("synthese")).suivis.find(l => l.objectif.id === id).projection, null);
  const o = await appel("enregistrer", { id, version, donnees: { ...donnees, realise_saisi: 6 } });
  assert.equal(o.realise_saisi, 6);
  assert.equal(o.source, "manuel");
  for (const role of ["admin", "commercial", "lecture", "service"]) {
    const visible = ["admin", "commercial"].includes(role);
    const { lignes } = await appel("lister", { filtres: { perimetre: donnees.perimetre } }, role);
    assert.equal(lignes.length, visible ? 2 : 0);
    const s = await appel("synthese", {}, role);
    assert.equal(s.suivis.some(l => l.objectif.perimetre === donnees.perimetre), visible);
    if (visible) assert.equal(s.suivis.find(l => l.objectif.id === id).realise, 6);
  }
  await assert.rejects(appel("enregistrer", { donnees: { ...donnees, unite: "a".repeat(21) } }), { status: 400 });
  await assert.rejects(appel("enregistrer", { donnees: { ...donnees, indicateur: "ca_total" } }), { status: 400 });
});

await test("Mois en cours, trois sources et séries absentes ou illisibles", async () => {
  const { ctx, series, config, nuit, appel, objectif } = await banc();
  assert.equal((await moisEnCours(ctx)).source_cible, "defaut");
  config.jalons = { "2027-03-05": 1000, "2027-03-31": 2000 };
  const m = await moisEnCours(ctx);
  assert.equal(m.source_cible, "jalons");
  assert.equal(m.cible, 2000);
  await nuit();
  const { id, version } = objectif("ca_total");
  await appel("valider", { donnees: { objectifs: [{ id, version, cible: 3000 }] } });
  const valide = await moisEnCours(ctx);
  assert.equal(valide.source_cible, "objectif");
  assert.equal(valide.cible, 3000);
  series.lire = async () => ({ lignes: [], complet: true });
  assert.equal((await moisEnCours(ctx)).realise, 0);
  series.lire = async () => ({ lignes: [[jourIndex(date), 1, 1, 1, 50]], complet: false });
  assert.equal(await moisEnCours(ctx), null);
  series.lire = async () => { throw new Error("Indisponible"); };
  assert.equal(await moisEnCours(ctx), null);
});

await test("Schéma absent, décision SQL seule", async () => {
  const { ctx, appel } = await banc(false);
  assert.equal(await moisEnCours(ctx), null);
  assert.deepEqual((await aDecider(ctx)).map(x => x.code), ["sql"]);
  assert.equal((await aDecider(ctx))[0].reserve, "admin");
  assert.deepEqual(await aDecider({ ...ctx, u: { role: "lecture" } }), []);
  assert.deepEqual(await appel("synthese"), { schema: false });
});

await test("Aucun signalement de retard pour une personne en lecture seule",async()=>{
  const {ctx,t,appel}=await banc();
  Object.assign(t.crm_equipe[0],{role:"lecture",capacite_jour:1});
  t.crm_activites.push(action({statut:"a_faire"}),action({statut:"a_faire"}));
  for(const liste of [await aDecider(ctx),(await appel("synthese")).a_decider])
    assert.ok(!liste.some(d=>d.code==="retards_a_replanifier"));
});

await test("Retards au-delà de la capacité, après la reprise et avant le plan prêt", async () => {
  const { ctx, t, appel } = await banc();
  ctx.plans[0].etat = "preparation";
  t.crm_plan_inscriptions = [];
  ctx.bilan.plans.apercu.reconquete = { pharmacies: { silence: 1 } };
  ctx.bilan.signalements.push("reprise_bloquee");
  t.crm_equipe[0].capacite_jour = 4;
  for (let i = 0; i < 4; i++) t.crm_activites.push(action({ statut: "a_faire" }));
  t.crm_activites.push(action({ statut: "a_faire", origine: "saisie" }), action({ statut: "a_faire", echeance: jour+"T08:00:00Z" }));
  assert.deepEqual((await aDecider(ctx)).map(x => x.code), ["reprise_bloquee", "plan_pret"]);
  t.crm_activites.push(action({ statut: "a_faire", origine: "promotion" }));
  const liste = await aDecider(ctx);
  assert.deepEqual(liste[1], { code: "retards_a_replanifier", texte: "Replanifier 5 actions en retard",
    rubrique: "Réglages", sous_vue: "repartition", reserve: "admin" });
  assert.deepEqual((await appel("synthese")).a_decider, liste);
  assert.deepEqual((await appel("synthese", {}, "commercial")).a_decider, []);
});

await test("Onze décisions avec SQL, dans l'ordre, dont trois en synthèse", async () => {
  const { ctx, t, nuit, appel } = await banc();
  ctx.plans[0].etat = "preparation";
  ctx.bilan.plans.apercu.reconquete = { pharmacies: { silence: 2 } };
  ctx.bilan.signalements.push("reprise_bloquee");
  const promotion_id = identifiant(23);
  t.crm_promotions.push({ id: promotion_id, statut: "planifiee" },
    { type: "offre_prix", statut: "terminee", menu_cle: "promo_1" });
  t.crm_messages.push({ promotion_id, audience: "cibles", date_prevue: "2027-03-16", statut: "brouillon" },
    { canal: "email", date_prevue: jour, statut: "valide" },
    { canal: "push", date_prevue: jour, statut: "valide", bilan: { refus: "refus" } });
  t.crm_scores.push({ compte_id: t.crm_comptes[5].id, motif_conseille: "a_trier" });
  let lectures = 0;
  ctx.deps.modules.promotions.menusDuSite = async ({ stock }) => {
    assert.equal(stock, ctx.stock);
    lectures++;
    return [{ cle: "promo_1", nom: "Menu fictif", etat: "en_ligne" }];
  };
  ctx.deps.modules.canaux.etatCanaux = async () => ({ canaux: [{ code: "email", pret: false }] });
  await nuit();
  const attendus = ["reprise_bloquee", "plan_pret", "objectifs", "liste_a_arreter", "message_a_valider",
    "message_a_envoyer", "menu_a_masquer", "canal_a_ouvrir", "blocages_lancement", "inscrites_a_trier", "notification_non_partie"];
  const liste = await aDecider(ctx);
  assert.equal(lectures, 1);
  assert.deepEqual(liste.map(x => x.code), attendus);
  assert.ok(liste.every(x => x.texte && x.rubrique && Object.hasOwn(x, "sous_vue")));
  assert.equal(liste[2].periode, periode);
  assert.ok(liste.slice(0, 8).every(d => d.reserve === "admin"));
  assert.ok(liste.slice(8).every(d => !Object.hasOwn(d, "reserve")));
  for (const role of ["lecture", "commercial", "service"]) {
    assert.deepEqual(await aDecider({ ...ctx, u: { role } }), liste.slice(8));
    assert.deepEqual((await appel("synthese", {}, role)).a_decider, liste.slice(8));
  }
  assert.match(liste[6].texte, /Menu fictif/);
  assert.deepEqual((await appel("synthese")).a_decider, liste.slice(0, 3));
  ctx.deps.modules.promotions.menusDuSite = async () => [{ cle: "promo_1", etat: "masque" }];
  t.crm_messages[0].date_prevue = "2027-03-17";
  t.crm_messages[1].date_prevue = "2027-03-11";
  Object.assign(t.crm_messages[2], { date_prevue: date, bilan: {} });
  const restants = (await aDecider(ctx)).map(x => x.code);
  assert.ok(restants.includes("notification_non_partie"));
  assert.ok(!restants.some(c => attendus.slice(3, 7).includes(c)));
});

await test("Aucune décision sans condition remplie", async () => {
  const { ctx, t } = await banc();
  t.crm_comptes[1].tournee = "12";
  ctx.inscriptions[1].controle = { logiciel: { fait: true }, compte_site: { fait: true } };
  assert.deepEqual(await aDecider(ctx), []);
});

for (const [ca, taux, retard, couleur] of [[2200, 8, 0, "vert"], [1980, 5, 1, "orange"], [1979, 4, 2, "rouge"]]) {
  await test("Seuils des trois feux " + couleur, async () => {
    const { t, appel, brutes, config } = await banc();
    config.objectif_mensuel_global = 2200;
    brutes.splice(0, brutes.length, [jourIndex(date), 1, 1, 1, ca * 7 / 22]);
    for (let n = 0; n < 10; n++) {
      t.crm_activites.push(action({ realise_at: (n < taux ? date : jour) + "T12:00:00Z" }),
        action({ origine: "promotion", statut: "a_faire", echeance: (n < retard ? date : jour) + "T10:00:00Z", realise_at: null }));
    }
    const { feux } = await appel("synthese");
    for (const cle of ["ca", "plans", "actions"]) assert.equal(feux[cle].niveau, couleur, cle);
  });
}
await test("Feux sans cible ni plan actif", async () => {
  const { t, config, appel } = await banc();
  config.objectif_mensuel_global = null;
  t.crm_plans = [];
  const { feux } = await appel("synthese");
  assert.equal(feux.ca.niveau, "gris");
  assert.equal(feux.plans.niveau, "gris");
  assert.equal(feux.actions.niveau, "vert");
});

await test("Routage CRM, écriture admin et réponse filtrée", async () => {
  const { b, nuit } = await banc();
  await nuit();
  const api = (role, verbe, donnees) => b.repondre({ fn: "crm", corps: { action: "objectifs." + verbe, donnees },
    entetes: { authorization: "Bearer crm-banc-" + role } });
  assert.equal((await api("commercial", "proposer", { periode })).statut, 403);
  const { id, version } = b.tables.crm_objectifs[0];
  assert.equal((await api("commercial", "valider", { objectifs: [{ id, version, cible: 10 }] })).statut, 403);
  const r = await api("lecture", "synthese");
  assert.equal(r.statut, 200);
  assert.equal(JSON.parse(r.texte).donnees.tete.length, 4);
  assert.ok(!r.texte.includes("personne:"));
  assert.equal((await api("admin", "proposer", { periode })).statut, 200);
});

await test("Capacité limitée et taux nul bien distinct de l'absence de taux", async () => {
  const { ctx, objectif, nuit } = await banc();
  ctx.equipe[0].capacite_jour = 1;
  const i = ctx.inscriptions[0];
  ctx.inscriptions = [i];
  i.attendu = 0;
  for (let n = 0; n < 20; n++) ctx.inscriptions.push({ ...i });
  await nuit();
  const h = objectif("reconquete_retenues").detail;
  assert.equal(h.taux_naturel, 0);
  assert.equal(h.volume, 11);
  assert.equal(objectif("ca_total").detail.apports.reconquete, 110);
});

await test("Pas de publication partielle, pas de remplacement sur une lecture incomplète", async () => {
  const { ctx, t, appel, nuit, series } = await banc();
  ctx.etat = { seriesCompletes: false };
  assert.deepEqual(await nuit(), { proposes: 0, realises: 0 });
  series.lire = async () => ({ lignes: [], complet: false });
  await assert.rejects(appel("proposer", { donnees: { periode } }), { status: 503 });
  assert.equal(t.crm_objectifs.length, 0);
});

await test("Le recalcul regroupe les fiches fusionnées et écarte les comptes archivés", async () => {
  const { ctx, t, appel, objectif, brutes, series } = await banc();
  series.lireProduits = async () => ({ 3: { nom: "Frais de port" } });
  brutes.push([jourIndex("2027-02-01"), 1, 2, 1, 1500], [jourIndex("2027-02-01"), 1, 3, 1, 30]);
  ctx.deps.modules.fiches.tableFusion = () => new Map([[2, 1]]);
  t.crm_comptes[2].archive = true;
  brutes.push([jourIndex("2027-02-01"), 2, 1, 1, 50], [jourIndex(date), 3, 1, 1, 2000]);
  await appel("proposer", { donnees: { periode } });
  assert.equal(objectif("ca_courant").proposition, 2933.33);
  assert.equal(objectif("pharmacies_actives").proposition, 1);
  assert.equal(objectif("ca_total").detail.nouvelles, 0);
  assert.equal((await moisEnCours(ctx)).realise, 700);
});

await test("Retour naturel seul, réalisé net nul et observé distinct", async () => {
  const { clore, nuit, appel } = await banc();
  for (const plan of [0, 2]) for (let i = 0; i < 10; i++)
    clore(plan, { statut: i < 3 ? "reussi" : "sans_effet", resultat: { contact_le: date, gain: 200 } });
  await nuit();
  const { tete, suivis } = await appel("synthese");
  for (const [l, brut, marge] of [[tete[3], 600, 476.77], [suivis.find(l => l.objectif.indicateur === "reconquete_ca_preserve"), 300, 238.38]]) {
    assert.deepEqual([l.observe, l.attendu, l.ecart, l.realise, l.projection, l.fourchette], [brut, brut, 0, 0, 0, marge]);
  }
});

await test("Niveau dispersé et hypothèses détaillées du CA", async () => {
  const { ctx, nuit, appel } = await banc();
  ctx.plans[0].nom = "Reconquête fictive";
  ctx.seriesParCompte.values().next().value[1][1] += 60;
  await nuit();
  const { hypotheses, objectif } = (await appel("synthese")).tete[0];
  assert.deepEqual(hypotheses, { niveau: 2882, fourchette: [2793.35, 2970.65],
    apports: ctx.plans.map(({ code, nom }, i) => ({ plan: code, nom: nom ?? null, apport: [10, 40, 20][i], source: "hypothese_de_depart" })) });
  assert.equal(objectif.proposition, hypotheses.apports.reduce((n, a) => n + a.apport, hypotheses.niveau));
});

await test("Jalon du mois seul puis interpolation depuis le précédent", async () => {
  const { config, objectif, nuit, appel } = await banc();
  config.jalons = { "2027-03-31": 5000, "2027-05-31": 6000 };
  await nuit();
  assert.equal(objectif("ca_total").proposition, 5000);
  assert.equal(objectif("ca_total").detail.apports.reconquete, 10);
  assert.deepEqual((await appel("synthese")).tete[0].hypotheses.apports, []);
  assert.equal(objectif("ca_total", "2027-04").proposition, Math.round((5000 + 1000 * 22 / joursOuvresEntre("2027-04-01", "2027-05-31")) * 100) / 100);
  await appel("proposer", { donnees: { periode: "2027-05" } });
  assert.equal(objectif("ca_total", "2027-05").proposition, 6000);
});

await test("Trois plans saturés partagent une seule capacité, aperçu inclus", async () => {
  const { ctx, nuit, objectif } = await banc();
  for (const i of [...ctx.inscriptions]) for (let n = 0; n < 200; n++) ctx.inscriptions.push({ ...i });
  await nuit();
  const charges = principaux.slice(1).map(code => objectif(code).detail);
  assert.ok(charges.every(h => h.capacite === 176 / 3));
  assert.ok(charges.reduce((s, h) => s + h.volume * h.etapes_par_inscription, 0) <= 176);
  const autre = await banc();
  autre.ctx.plans[1].etat = "preparation";
  autre.ctx.bilan.plans.apercu.lancement = { pharmacies: { inscrite_recente: 4 }, charge: [{ email, actions: 4 }],
    hypotheses: { attendu_moyen: 0.3 } };
  await autre.nuit();
  assert.equal(autre.objectif("lancement_premieres_commandes").detail.capacite, 88);
});

await test("Répartition par personne incluant les étapes du plan libre", async () => {
  const { ctx, nuit, objectif } = await banc();
  const autre = "autre@exemple.test";
  ctx.equipe.push({ email: autre, capacite_jour: 2, actif: true });
  ctx.inscriptions[1].assigne_email = autre;
  ctx.plans.push({ code: "libre", etat: "actif" });
  ctx.inscriptions.push({ ...ctx.inscriptions[0], plan: "libre", sequence: [{}, {}, {}, {}] });
  await nuit();
  assert.equal(objectif("reconquete_retenues").detail.capacite, 44);
  assert.equal(objectif("developpement_gain").detail.capacite, 44);
  assert.equal(objectif("lancement_premieres_commandes").detail.capacite, 44);
  assert.equal(objectif("actions_realisees").proposition, 220);
});

await test("Recalcul avec charge réelle, les promotions seules réduisent la capacité du plan", async () => {
  const { t, ctx, objectif, appel } = await banc();
  delete ctx.deps.modules.plans;
  const [i] = ctx.inscriptions;
  t.crm_plan_inscriptions = Array.from({ length: 100 }, (_, n) => ({ ...i, id: identifiant(500 + n) }));
  const calcul = async () => {
    await appel("proposer", { donnees: { periode } });
    assert.equal(objectif("actions_realisees").proposition, 176);
    assert.equal(objectif("actions_realisees", periode, "personne:" + email).proposition, 176);
    return objectif("ca_total").detail.apports.reconquete;
  };
  assert.equal(await calcul(), 880);
  for (let n = 0; n < 8; n++) t.crm_activites.push(action({ inscription_id: identifiant(500 + n),
    statut: n < 4 ? "fait" : "a_faire" }));
  assert.equal(await calcul(), 880);
  t.crm_activites.push(action({ origine: "promotion", echeance: jour + "T10:00:00Z" }));
  assert.equal(await calcul(), 875);
});

await test("Capacité absente puis réglée, sans figer les propositions des deux mois", async () => {
  const { ctx, nuit, appel, objectif } = await banc();
  ctx.equipe[0].capacite_jour = null;
  await nuit();
  for (const p of [periode, "2027-04"]) for (const code of [...principaux, "actions_realisees"]) assert.equal(objectif(code, p), undefined);
  const s = await appel("synthese");
  assert.equal(s.moyens[0].phrase, "Capacité par jour non réglée : impossible d'estimer les moyens.");
  assert.ok(!s.a_decider.some(d => d.code === "objectifs"));
  await appel("proposer", { donnees: { periode: "2027-05" } });
  assert.equal(objectif("ca_total", "2027-05").proposition, 150 * joursOuvresEntre("2027-05-01", "2027-05-31"));
  ctx.equipe[0].capacite_jour = 8;
  ctx.equipe.push({ email: "autre@exemple.test", capacite_jour: 0, actif: true });
  await nuit();
  for (const p of [periode, "2027-04"]) {
    assert.equal(objectif("actions_realisees", p).proposition, 176);
    assert.equal(objectif("actions_realisees", p, "personne:autre@exemple.test"), undefined);
    assert.equal(objectif("developpement_gain", p).proposition, 20);
    assert.equal(objectif("ca_total", p).detail.apports.lancement, 40);
  }
});

await test("Tranche de règle, fréquence figée, règle disponible et incompatibilité de source", async () => {
  const { ctx, clore, nuit, objectif, realise, appel, series, t } = await banc();
  const table = [{ source: "regle", a: 1.5, frequence: 0.2, gain: 50 }, { source: "regle", de: 1.5, a: 3, frequence: 0.4, gain: 900 }];
  ctx.modeles.gains.parametres = table;
  ctx.inscriptions[2].score = 0.4;
  clore(2);
  await nuit();
  assert.equal(objectif("developpement_gain").detail.valeur, 900);
  assert.equal(realise("developpement_gain").attendu, 270);
  ctx.plans[2].etat = "preparation";
  ctx.bilan.plans.apercu.developpement = { pharmacies: { potentiel: 3 }, charge: [{ email, actions: 3 }],
    hypotheses: { attendu_moyen: 0.2, ecart_median: 320 } };
  series.lireModele = async () => ({ empreinte: "fictive", parametres: table });
  for (const [source, valeur] of [["regle", 900], ["modele", 80]]) {
    t.crm_scores[2].modeles = { croissance: { source, regle: 2.4 } };
    await appel("proposer", { donnees: { periode } });
    assert.equal(objectif("developpement_gain").detail.valeur, valeur);
  }
});

await test("Fréquence de règle inconnue, repli et absence de réalisé comparable", async () => {
  const { ctx, nuit, objectif, realise, clore } = await banc();
  ctx.modeles.gains.parametres = [{ source: "regle", frequence: 0.4, a: 2, gain: 900 }];
  clore(2);
  await nuit();
  assert.equal(objectif("developpement_gain").detail.valeur, 60);
  const r = realise("developpement_gain");
  assert.deepEqual([r.detail.observe, r.attendu, r.detail.ecart, r.realise, r.projection], [350, null, null, null, null]);
});

await test("Étape modèles sautée dès la première nuit puis perte de la table active", async () => {
  const { ctx, t, nuit, objectif, clore, realise } = await banc();
  clore(2);
  t.crm_modeles[0].mesures = { table: ctx.modeles.gains.parametres };
  ctx.modeles = {};
  await nuit();
  assert.equal(objectif("ca_total").proposition, 2930);
  assert.equal(realise("developpement_gain").attendu, 60);
  t.crm_modeles = [];
  await nuit();
  assert.equal(realise("developpement_gain").attendu, 60);
});

await test("Feu gris sans échéance, actions ouvertes du jour exclues", async () => {
  const { t, appel } = await banc();
  const gris = { niveau: "gris", texte: "Aucune action de plan due" };
  assert.deepEqual((await appel("synthese")).feux.plans, gris);
  for (let n = 0; n < 10; n++) t.crm_activites.push(action({ statut: "a_faire", echeance: jour + "T16:00:00Z", realise_at: null }));
  assert.deepEqual((await appel("synthese")).feux.plans, gris);
  for (let n = 0; n < 32; n++) t.crm_activites.push(action());
  assert.deepEqual((await appel("synthese")).feux.plans, { niveau: "vert", texte: "100 % des actions de plan faites à temps" });
});

await test("Pourcentages cohérents avec les couleurs", async () => {
  const { t, config, appel } = await banc();
  config.objectif_mensuel_global = 2208;
  for (let n = 0; n < 300; n++) t.crm_activites.push(action({ statut: "a_faire", echeance: (n ? jour : date) + "T10:00:00Z" }));
  const { feux } = await appel("synthese");
  assert.deepEqual(feux.ca, { niveau: "orange", texte: "99 % de la cible en projection" });
  assert.deepEqual(feux.actions, { niveau: "orange", texte: "1 % des actions en retard" });
});

await test("La charge sans personne rend la durée inconnue sans modifier la capacité d’équipe", async () => {
  const { ctx, t, appel } = await banc();
  ctx.plans[0].etat = "preparation";
  t.crm_plan_inscriptions = [];
  const charge = [];
  ctx.bilan.plans.apercu.reconquete = { pharmacies: { silence: 2 }, charge };
  const moyen = async () => (await appel("synthese")).moyens.find(m => m.plan === "reconquete");
  const avant = await moyen();
  charge.push({ email: null, actions: 4, par_jour: null });
  const apres = await moyen();
  assert.equal(apres.jours_pour_ecouler, null);
  assert.equal(apres.capacite_jour, avant.capacite_jour);
  assert.equal(apres.file, 2);
});

await test("File par personne, nom du plan libre et freins", async () => {
  const { t, appel } = await banc();
  const autre = "autre@exemple.test", plan = "libre", nom = "Visites fictives";
  t.crm_plans.push({ code: plan, nom, etat: "actif" });
  t.crm_equipe[0].capacite_jour = 1;
  t.crm_equipe.push({ email: autre, actif: true, capacite_jour: 9 });
  const moyen = async () => (await appel("synthese")).moyens.find(m => m.plan === plan);
  t.crm_plan_inscriptions.push({ plan, statut: "en_attente", rang: 1, sequence: [{}], assigne_email: email });
  assert.equal((await moyen()).jours_pour_ecouler, 0);
  for (let n = 0; n < 12; n++) t.crm_plan_inscriptions.push({ plan, statut: "en_attente", id: identifiant(400 + n),
    assigne_email: n < 10 ? email : autre });
  t.crm_activites.push(action({ inscription_id: identifiant(400), frein: "prix" }));
  assert.equal((await moyen()).nom, nom);
  assert.equal((await moyen()).jours_pour_ecouler, 16);
  assert.deepEqual((await appel("synthese")).pourquoi, [{ plan, nom, freins: { prix: 1 } }]);
  t.crm_equipe[1].capacite_jour = 0;
  assert.equal((await moyen()).jours_pour_ecouler, null);
  t.crm_equipe.pop();
  assert.equal((await moyen()).jours_pour_ecouler, null);
});

await test("Premier jour sans lecture future, manifeste absent", async () => {
  const { ctx, series } = await banc();
  ctx.maintenant = () => new Date("2027-03-01T10:00:00Z");
  series.manifeste = async () => ({ dernier_jour_complet: "2027-02-28" });
  let lectures = 0;
  series.lire = async () => { lectures++; };
  assert.deepEqual(await moisEnCours(ctx), { realise: 0, projection: null, phrase: "Le mois commence.", cible: 2300, source_cible: "defaut" });
  assert.equal(await moisEnCours({ ...ctx, periode: "2027-04" }), null);
  assert.equal(lectures, 0);
  series.manifeste = async () => null;
  assert.equal(await moisEnCours(ctx), null);
});

await test("Lectures simples, fusion des activités par identifiant", async () => {
  const { ctx, t, nuit, appel, realise } = await banc();
  const lire = ctx.stock.toutes;
  ctx.stock.toutes = (table, params = {}) => {
    assert.ok(!Object.hasOwn(params, "or"), table);
    return lire(table, params);
  };
  t.crm_activites.push(action(), action({ echeance: "2027-02-28T13:00:00Z" }));
  await nuit();
  assert.equal(realise("actions_realisees").realise, 2);
  await appel("synthese");
});

await test("Nuit du 1er janvier, clôture de décembre et calendrier de Paris", async () => {
  const { ctx, t, nuit, objectif, appel } = await banc();
  ctx.aujourdhui = "2027-01-01";
  ctx.date = "2026-12-31";
  ctx.maintenant = () => new Date("2027-01-01T01:00:00Z");
  await appel("proposer", { donnees: { periode: "2026-12" } });
  t.crm_activites.push(action({ realise_at: "2026-11-30T23:30:00Z" }), action({ realise_at: "2026-12-31T23:30:00Z" }),
    action({ realise_at: "2026-12-31T23:45:00Z" }));
  await nuit();
  for (const p of ["2027-01", "2027-02"]) assert.ok(objectif("ca_total", p));
  const mesure = code => t.crm_objectifs_realises.find(r => r.objectif_id === objectif(code, "2026-12").id);
  assert.equal(mesure("ca_total").realise, 2200);
  assert.equal(mesure("actions_realisees").realise, 1);
  assert.ok(t.crm_objectifs_realises.every(r => r.detail.donnees_du === "2026-12-31"));
});

await test("Scores précédents quand la publication a échoué", async () => {
  const { ctx, nuit, objectif, realise } = await banc();
  ctx.etat = { scoresPublies: false };
  ctx.scoresPrecedents = new Map();
  await nuit();
  assert.equal(objectif("whatsapp_joignables").proposition, 0);
  assert.equal(realise("whatsapp_joignables").realise, 0);
});

await test("Dernier mois complet décalé en cas de retard", async () => {
  const { ctx, nuit, objectif } = await banc();
  ctx.date = "2027-02-26";
  ctx.seriesParCompte.values().next().value.unshift([jourIndex("2026-11-05"), 1800, 900]);
  await nuit();
  assert.equal(objectif("ca_total").detail.mois, 3);
  assert.equal(objectif("ca_total").detail.pente, (110 - 1800 / joursOuvresEntre("2026-11-01", "2026-11-30")) / 2);
});

await test("Première nuit de mars, réalisés de février seulement", async () => {
  const { ctx, nuit, objectif, appel, t } = await banc();
  ctx.aujourdhui = "2027-03-01";
  ctx.date = "2027-02-28";
  await appel("proposer", { donnees: { periode: "2027-02" } });
  await nuit();
  assert.ok(objectif("ca_total") && objectif("ca_total", "2027-04"));
  const id = objectif("ca_total", "2027-02").id;
  assert.equal(t.crm_objectifs_realises.find(r => r.objectif_id === id).realise, 2400);
  assert.ok(t.crm_objectifs_realises.every(r => r.detail.donnees_du === "2027-02-28"));
});

await test("Plan prêt seulement si toutes les conditions sont réunies", async () => {
  const { ctx, config, t } = await banc();
  const p = ctx.plans[0];
  p.etat = "preparation";
  const pharmacies = { silence: 2 };
  ctx.bilan.plans.apercu.reconquete = { pharmacies };
  const pret = async () => (await aDecider(ctx)).some(d => d.code === "plan_pret");
  assert.equal(await pret(), true);
  for (const [objet, cle, valeur] of [[p, "textes_relus_le", null], [p, "responsable_email", null], [p, "etat", "actif"],
    [config.moteur, "suspendu", true], [ctx.equipe[0], "capacite_jour", null], [pharmacies, "silence", 0], [t, "crm_scores", []]]) {
    const avant = objet[cle];
    objet[cle] = valeur;
    assert.equal(await pret(), false, cle);
    objet[cle] = avant;
  }
});

await test("Périodes de janvier 2024 à décembre de l'année suivante", async () => {
  const { appel } = await banc();
  for (const periode of ["2023-12", "2029-01", "1000-01", "9999-12"]) {
    for (const verbe of ["lister", "synthese", "proposer", "enregistrer"]) {
      const donnees = verbe === "enregistrer" ? { periode, indicateur: "ca_total", perimetre: "global", cible: 1 } : { periode };
      await assert.rejects(appel(verbe, ["lister", "synthese"].includes(verbe) ? { filtres: donnees } : { donnees }), { status: 400 });
    }
  }
  for (const periode of ["2024-01", "2028-12"]) assert.equal((await appel("synthese", { filtres: { periode } })).periode, periode);
});

await test("Cible système obligatoire, positive et plafonnée", async () => {
  const { appel, nuit, objectif } = await banc();
  const invalides = [undefined, -1000, 0, 1e12];
  for (const indicateur of ["ca_total", "actions_realisees"]) for (const cible of invalides)
    await assert.rejects(appel("enregistrer", { donnees: { periode, indicateur, perimetre: "global", cible } }), { status: 400 });
  await nuit();
  const { id, version } = objectif("ca_total");
  for (const cible of invalides)
    await assert.rejects(appel("valider", { donnees: { objectifs: [{ id, version, cible }] } }), { status: 400 });
  const libre = await appel("enregistrer", { donnees: { periode, indicateur: "variation", perimetre: "global", libelle: "Variation", cible: -5 } });
  assert.equal(libre.cible, -5);
});

await test("Correction admin versionnée et journalisée", async () => {
  const { nuit, objectif, appel, t } = await banc();
  await nuit();
  const { id, version } = objectif("ca_total");
  const corriger = (version, cible) => appel("valider", { donnees: { objectifs: [{ id, version, cible }] } });
  await corriger(version, 2500);
  assert.deepEqual((await corriger(version, 2700)).conflits, [id]);
  assert.equal((await corriger(version + 1, 2600)).valides[0].cible, 2600);
  const ligne = t.crm_journal.filter(j => j.objet_id === id).at(-1);
  assert.deepEqual([ligne.action, ligne.acteur_email, ligne.avant.cible, ligne.apres.cible],
    ["objectifs.valider", "admin@banc.test", 2500, 2600]);
});

console.log(`CRM objectifs : ${ok} ok, ${ko} ko`);
process.exit(ko ? 1 : 0);
