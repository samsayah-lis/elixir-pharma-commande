import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { creerBancCrm, repondreCrm } from "./banc/crm-banc.mjs";
import { appeler, passage, nuitSuivante, demarrerPlan } from "./banc/crm-banc-series.mjs";
import { stockMemoire } from "./push-stock-memoire.mjs";
import { creerHandlerOpposition } from "../netlify/functions/crm-opposition.js";
import { creerSeriesCrm } from "../netlify/functions/_crm-series.js";
import { CANAUX_BASE } from "../netlify/functions/_crm-canaux.js";
import { RESULTATS, FREINS, VOLETS, reglagesMoteurSchema } from "../netlify/functions/_crm-regles.js";
import { jourParis } from "../netlify/functions/_crm-calendrier.js";
import { LEXIQUE } from "../src/crm/lexique.js";

globalThis.fetch = () => { throw new Error("Réseau interdit"); };
let ok = 0, ko = 0;
async function test(nom, travail) {
  try { await travail(); ok++; }
  catch (e) { console.error("✗", nom, e.message); ko++; }
}
const jour = "2027-03-01", date = jour + "T10:00:00Z";
const reference = ({ id, version }) => ({ id, version });

await test("Navigateur, premier appel et trois plans chiffrés", async () => {
  const debut = performance.now();
  const { plans } = await appeler(repondreCrm, "plans.synthese");
  const duree = performance.now() - debut;
  console.log("Premier appel", Math.round(duree), "ms");
  assert.ok(duree < 5000);
  assert.equal(plans.length, 3);
  for (const p of plans) assert.ok(Object.values(p.apercu.pharmacies).some(n => n > 0), p.code);
});
for (const [action, verifier] of Object.entries({
  "accueil.jour": d => d.calcule && d.a_decider.length,
  "objectifs.synthese": d => d.suivis.some(s => s.objectif?.statut === "propose"),
  "intelligence.etat": d => d.donnees_du && d.modeles.length,
  "promotions.lister": d => d.lignes.some(p => p.statut === "brouillon"),
})) await test("Navigateur " + action, async () => assert.ok(verifier(await appeler(repondreCrm, action))));

const banc = await creerBancCrm({ date, moteur: true });
const { tables: t, deps } = banc;
const api = (...args) => appeler(banc.repondre, ...args);
const compte = n => t.crm_comptes[n - 1].id;
const score = n => t.crm_scores.find(s => s.compte_id === compte(n));
function verifierNuit() {
  const { statut, bilan } = t.crm_moteur_passages.filter(p => p.mode === "nuit").at(-1);
  assert.equal(statut, "termine");
  assert.deepEqual(bilan.etapes.filter(e => e.statut === "echec"), []);
  assert.ok(!bilan.signalements.includes("coupe_circuit"));
  assert.equal(t.crm_scores.length, 60);
  assert.equal(new Set(t.crm_scores.map(s => s.compte_id)).size, 60);
}
await test("Après reprise, 26 mois, entraînement et inertie", async () => {
  assert.ok(banc.moteurJoue);
  verifierNuit();
  const manifeste = await creerSeriesCrm(deps).manifeste();
  assert.equal(Object.keys(manifeste.mois).length, 26);
  assert.equal(t.crm_modeles.length, 9);
  assert.ok(t.crm_modeles.find(m => m.nom === "risque").mesures.essais > 0);
  assert.equal(t.crm_plan_inscriptions.length, 0);
  assert.equal(t.crm_activites.length, 60);
});
const profils = [
  ["régulière", "reguliere", "developpement", "potentiel"],
  ["baisse", "reguliere", "reconquete", "baisse"],
  ["forte baisse", "reguliere", "reconquete", "decrochage"],
  ["silence", "occasionnelle", "reconquete", "silence"],
  ["perdue", "perdue", "reconquete", "perdue"],
  ["essai", "essai_sans_suite", "reconquete", "essai"],
  ["premiers mois", "demarrage", "lancement", "demarrage"],
  ["fragile", "a_consolider", "lancement", "a_consolider"],
  ["récente", "inscrite", "lancement", "inscrite_recente"],
  ["tiède", "inscrite", "lancement", "inscrite_tiede"],
  ["ancienne", "inscrite", "lancement", "inscrite_ancienne"],
  ["plus de six mois", "inscrite", null, "a_trier"],
  ["fermée deux semaines", "occasionnelle", null, null],
  ["bloquée", null, null, null, "bloquee"],
  ["jumelle", "inscrite", null, null],
  ["opposée", null, null, null, "opposition"],
  ["hors territoire", null, null, null, "hors_territoire"],
  ["sans mobile", "reguliere", "developpement", "potentiel"],
];
for (const [i, [nom, vie, plan, motif, exclusion = null]] of profils.entries()) await test(nom, () => {
  const s = score(i + 1);
  assert.deepEqual([s.etape_vie, s.plan_conseille, s.motif_conseille, s.exclusion], [vie, plan, motif, exclusion]);
});
await test("Reprise après fermeture sans alerte de baisse", () => {
  assert.equal(score(13).alerte, null);
  assert.ok(score(13).raisons.includes("Reprise après fermeture"));
});
await test("Jumelle signalée et absence de mobile respectée", () => {
  assert.ok(score(15).raisons.includes("Fiche jumelle possible"));
  assert.equal(score(18).joignable.whatsapp, false);
});
await test("Validation des propositions du mois", async () => {
  const { lignes } = await api("objectifs.lister", { filtres: { periode: "2027-03" } });
  const objectifs = lignes.filter(o => o.statut === "propose" && o.proposition != null)
    .map(o => ({ ...reference(o), cible: o.proposition }));
  assert.ok(objectifs.length > 0);
  const r = await api("objectifs.valider", { donnees: { objectifs } });
  assert.equal(r.valides.length, objectifs.length);
  assert.ok(objectifs.every(o => t.crm_objectifs.some(l => l.id === o.id && l.statut === "valide" && l.cible === o.cible)));
});

const courriels = [], annonces = [];
const http = deps.fetch;
deps.fetch = async (url, options) => {
  if (url !== "https://api.resend.com/emails") return http(url, options);
  courriels.push(JSON.parse(options.body));
  return { ok: true };
};
Object.assign(deps.push, { stock: stockMemoire({ horloge: deps.maintenant, lignes: t.crm_comptes.map(c =>
  ({ role: "pharmacie", pharmacy_cip: c.cip, compte_email: c.email })) }),
  config: () => ({ ok: true }), lancer: async id => { annonces.push(id); } });
Object.assign(deps.env, { CRM_EMAIL_COMMERCIAL: "oui", RESEND_API_KEY: "fictive" });
t.crm_reglages[0].moteur = reglagesMoteurSchema.parse({ ...t.crm_reglages[0].moteur,
  pression: { semaine_max: 8 },
  information: { politique_publiee_le: "2027-01-01", information_envoyee_le: "2027-01-02" },
  whatsapp: { numero_emetteur: "+33600000001" },
  email: { ouvert: true, expediteur: "offres@exemple.test", pied: { raison_sociale: "Pharmacie fictive 01",
    adresse: "1 rue fictive", raison: "Offres du catalogue", mention: "https://exemple.test/politique" } },
});
const modeles = t.crm_modeles.map(reference);
await test("J+1, modèles conservés et capacités de communication recalculées", async () => {
  await nuitSuivante(banc);
  verifierNuit();
  assert.deepEqual(t.crm_modeles.map(reference), modeles);
  assert.ok(t.crm_scores.some(s => s.joignable.push));
});
const promotion = t.crm_promotions[0];
await test("Préparation des canaux et arrêt de la liste", async () => {
  for (const m of t.crm_equipe) await api("equipe.enregistrer", { ...reference(m), donnees: { capacite_jour: 20 } });
  await api("canaux.enregistrer", { donnees: { code: "colis", libelle: "Dépliant dans les colis", actif: true } });
  const p = await api("promotions.cibler", { ...reference(promotion), donnees: { temoin_pct: 0 } });
  assert.ok(p.audience_figee_le);
  assert.equal(new Set(t.crm_promotion_cibles.map(c => c.compte_id)).size, 20);
});
async function message(canal) {
  const m = await api("messages.creer", { donnees: { promotion_id: promotion.id, canal, date_prevue: "2027-03-02",
    titre: "Sélection fictive", corps: "{produit} {prix} {lien} {expediteur}",
    ...(canal === "email" ? { audience: "cibles" } : {}) } });
  if (canal === "site") return m;
  const valide = await api("messages.valider", { ...reference(m), donnees: {} });
  assert.equal(valide.statut, "valide");
  return valide;
}
async function envoyerEmail() {
  const m = await message("email");
  assert.ok((await api("messages.envoyer", reference(m))).demande);
  await passage(banc, { mode: "envoi", message: m.id });
  return m.id;
}
await test("E-mail validé, envoi et opposition par le lien reçu", async () => {
  await envoyerEmail();
  assert.ok(courriels.length);
  const lien = courriels[0].headers["List-Unsubscribe"].slice(1, -1);
  const j = new URL(lien).searchParams.get("j");
  const opposition = creerHandlerOpposition(deps);
  for (const httpMethod of ["GET", "POST"]) {
    const r = await opposition({ httpMethod, headers: {}, queryStringParameters: { j } });
    assert.equal(r.statusCode, 200);
  }
  assert.ok(t.crm_oppositions.some(o => o.source === "lien"));
});
await test("Message suivant, ligne oppose et aucun nouvel envoi à cette adresse", async () => {
  const nombre = courriels.length, id = await envoyerEmail();
  assert.ok(courriels.length > nombre);
  assert.ok(!courriels.slice(nombre).some(c => c.to[0] === courriels[0].to[0]));
  const o = t.crm_oppositions.find(l => l.source === "lien");
  assert.ok(t.crm_message_envois.some(l => l.message_id === id && l.empreinte === o.empreinte && l.statut === "oppose"));
});
for (const { code, mode } of CANAUX_BASE.filter(c => c.code !== "email")) await test("Message " + code, async () => {
  const m = await message(code);
  if (code === "site") return assert.equal(m.statut, "brouillon");
  if (mode === "manuel") return assert.equal((await api("messages.marquer", { ...reference(m), donnees: { fait: true } })).statut, "envoye");
  const ouvert = await api("messages.envoyer", reference(m));
  if (code === "push") return assert.ok(annonces.length);
  if (code === "whatsapp") {
    const { lignes } = await api("messages.envois", { id: m.id });
    const l = lignes.find(x => x.statut_effectif === "a_faire");
    assert.ok(l);
    await api("messages.marquer", { ...reference(ouvert), donnees: { envoi_id: l.id, version_envoi: l.version, statut: "envoye" } });
    assert.ok(t.crm_message_envois.some(e => e.id === l.id && e.statut === "envoye"));
  } else assert.ok(t.crm_activites.some(a => a.message_id === m.id && a.origine === "promotion"));
});

await test("J+2, constat automatique du menu en ligne", async () => {
  await nuitSuivante(banc);
  verifierNuit();
  const site = t.crm_messages.find(m => m.canal === "site");
  assert.equal(site.statut, "envoye");
  assert.equal(site.valide_par, "systeme");
  assert.deepEqual(new Set(t.crm_messages.map(m => m.canal)), new Set(promotion.canaux));
});
await test("Sept nuits sans inscription, puis démarrage", async () => {
  for (let n = 3; n < 7; n++) {
    await nuitSuivante(banc);
    verifierNuit();
  }
  assert.equal(t.crm_plan_inscriptions.length, 0);
  assert.equal((await demarrerPlan(banc, "reconquete")).etat, "actif");
});
const inscriptions = () => t.crm_plan_inscriptions.filter(i => i.source === "moteur");
const actions = () => t.crm_activites.filter(a => a.origine === "plan");
await test("J+7, première vague entière malgré le seuil de 30", async () => {
  await nuitSuivante(banc);
  verifierNuit();
  const attendues = t.crm_scores.filter(s => s.plan_conseille === "reconquete").map(s => s.compte_id);
  assert.ok(attendues.length > 30);
  console.log("Première vague", inscriptions().length, "inscriptions et", actions().length, "activités");
  assert.deepEqual(inscriptions().map(i => i.compte_id).sort(), attendues.sort());
  assert.deepEqual(actions().map(a => a.inscription_id).sort(), inscriptions().map(i => i.id).sort());
});
await test("Aucune inscription de la pharmacie fermée", () => {
  const entree = inscriptions().find(i => i.compte_id === compte(13));
  assert.equal(entree?.motif, undefined, "Inscription au motif " + entree?.motif);
});
await test("Clôture des appels de reconquête", async () => {
  for (const n of [5, 30]) {
    let action = actions().find(a => a.compte_id === compte(n));
    const i = inscriptions().find(i => i.id === action.inscription_id);
    action = await api("activites.terminer", { ...reference(action), donnees: { resultat_code: "non_joint", resultat: "Essayer le matin" } });
    assert.equal(i.resultat.contact_le, undefined);
    const panneau = await api("plans.action", reference(action));
    assert.match(panneau.activite.notes, /Non joint\nEssayer le matin/);
    const r = await api("activites.terminer", { ...reference(action), donnees: { resultat_code: "joint" } });
    assert.equal(r.statut, "fait");
    assert.equal(i.resultat.contact_le, jourParis(r.realise_at));
  }
});
await test("Nuit après clôture, étape suivante pour chaque appel", async () => {
  await nuitSuivante(banc);
  verifierNuit();
  for (const n of [5, 30]) {
    const suite = actions().filter(a => a.compte_id === compte(n)).sort((a,b) => a.rang_plan - b.rang_plan);
    assert.deepEqual(suite.map(a => a.statut), ["fait", "a_faire"]);
    // Seul le compte 5 atteint le seuil de visite de 3 000 €.
    assert.deepEqual(suite.map(a => a.rang_plan), [0, n === 5 ? 1 : 2]);
    assert.equal(suite[1].inscription_id, suite[0].inscription_id);
  }
});
function identifiants() {
  return ["plan_inscriptions", "activites", "objectifs", "modeles", "promotion_cibles", "messages", "message_envois"]
    .map(k => t["crm_" + k].map(l => l.id ?? l.compte_id).sort());
}
await test("Rejeu de la même nuit sans doublon", async () => {
  const avant = identifiants();
  assert.ok((await passage(banc)).termine);
  verifierNuit();
  assert.deepEqual(identifiants(), avant);
});
for (const [jours, etat] of [[15, "provisoire"], [23, "definitive"]]) await test("Mesure " + etat, async () => {
  await nuitSuivante(banc, jours);
  verifierNuit();
  const { id } = promotion;
  assert.equal((await api("promotions.lire", { id })).promotion.statut, "terminee");
  const bilan = await api("promotions.mesure", { id });
  assert.equal(bilan.etat, etat);
  assert.ok(bilan.mesure && bilan.phrases.length);
});

const ancien = await creerBancCrm({ date, moteur: true, schemaLot: false });
await test("Moteur sans SQL", async () => {
  assert.deepEqual(await passage(ancien), { schema: false });
  assert.equal(ancien.tables.crm_activites.length, 60);
});
const avant = (...args) => appeler(ancien.repondre, ...args);
for (const action of ["accueil.jour", "plans.synthese", "plans.lister", "objectifs.synthese",
  "intelligence.etat", "canaux.etat", "promotions.lister", "messages.lister", "oppositions.lister"]) {
  await test("SQL non joué, " + action, async () => {
    const options = action === "messages.lister" ? { filtres: { du: jour, au: "2027-03-31" } } : {};
    assert.equal((await avant(action, options)).schema, false);
  });
}
for (const action of ["accueil.synthese", "tableau.synthese", "comptes.lister", "equipe.enregistrer"]) {
  await test("Existant sans SQL, " + action, async () => {
    const options = action === "equipe.enregistrer" ?
      { ...reference(ancien.tables.crm_equipe[1]), donnees: { capacite_jour: 8 } } : {};
    assert.ok(await avant(action, options));
  });
}

const familles = {
  resultat: RESULTATS, frein: FREINS, canal: CANAUX_BASE.map(c => c.code),
  volet: [...Object.values(VOLETS).flatMap(Object.keys), "a_trier"],
  motif: [...Object.values(VOLETS).flatMap(v => Object.values(v).flat()), "a_trier", "manuel", "potentiel"],
  etape_vie: "inscrite demarrage a_consolider reguliere occasionnelle perdue essai_sans_suite".split(" "),
  alerte: "silence decrochage baisse gamme".split(" "),
  statut_inscription: "en_attente en_cours en_pause reussi sans_effet sorti".split(" "),
  motif_sortie: "refus manuel ineligible bloquee archive fusion opposition plan_prioritaire conseil_change jamais_contactee".split(" "),
  risque_niveau: "fort moyen faible".split(" "),
  exclusion: "bloquee disparue hors_territoire opposition".split(" "),
  statut_message: "brouillon valide programme en_cours envoye annule echec".split(" "),
  statut_promotion: "brouillon planifiee en_cours terminee archivee".split(" "),
  etat_plan: "preparation actif en_pause".split(" "),
  gamme: "fond glp chers".split(" "),
  calcul: "risque baisse croissance demarrage activation retours gains affinite gestes".split(" "),
  signalement: "series_illisibles nuit_echec nuit_absente reprise_interrompue reprise_bloquee coupe_circuit series_en_retard sorties_en_masse entrees_en_masse sans_responsable memoire journal_lourd mois_lourd".split(" "),
  erreur_passage: "odoo_indisponible odoo_douteux series_incompletes series_illisibles base_indisponible blobs_indisponible delai_depasse schema_absent modele envoi inconnu".split(" "),
  statut_passage: "en_cours termine echec abandonne".split(" "),
  mode_passage: "nuit reprise envoi".split(" "),
  etape_moteur: "series reprise fiches comptes lecture modeles scores plans promotions objectifs cloture".split(" "),
  statut_etape: "ok saute echec".split(" "),
  raison_ignoree: "deja_inscrite bloquee disparue hors_territoire opposition archive non_reliee introuvable".split(" "),
  raison_repli: "aucun_mobile opposition_whatsapp whatsapp_non_pret aucune_adresse opposition_email verrou_ferme".split(" "),
  famille_ecart: "ensemble fond".split(" "),
  modele_plan: "reconquete lancement developpement libre".split(" "),
  source_inscription: "moteur manuel".split(" "),
  type_etape: "appel whatsapp email visite tache".split(" "),
  type_promotion: "offre_prix mise_en_avant".split(" "),
  classe_contenu: "medicament hors_medicament".split(" "),
  etat_menu: "en_ligne masque echu vide introuvable".split(" "),
  mode_canal: "automatique assiste manuel".split(" "),
  audience: "cibles toutes groupe".split(" "),
  ecart_audience: "acheteuse plan_perdue plan_decrochage refus_recent inscrite pression".split(" "),
  raison_canal: "inactif numero_absent politique_non_publiee notifications_incompletes notifications_fermees aucun_abonne capacite_absente verrou_ferme".split(" "),
  condition_email: "information variable reglage secrets pied".split(" "),
  qui: "direction developpeur admin".split(" "),
  alerte_message: "date_passee menu_hors_ligne canal_ferme".split(" "),
  statut_envoi: "a_faire en_cours envoye echec oppose sans_coordonnee bloque reporte".split(" "),
  detail_envoi: "refus_resend delai quota fin_promotion".split(" "),
  erreur_message: "annonce_erreur aucun_envoi".split(" "),
  a_decider: "sql reprise_bloquee retards_a_replanifier plan_pret objectifs liste_a_arreter message_a_valider message_a_envoyer menu_a_masquer canal_a_ouvrir blocages_lancement inscrites_a_trier notification_non_partie".split(" "),
  arret_envoi: "plafond_jour hors_fenetre quota_jour quota_mois verrou_ferme suspendu".split(" "),
  etat_mesure: "en_cours provisoire definitive".split(" "),
  conclusion: "concluant non_concluant indicatif".split(" "),
  canal_opposition: ["tous"],
  source_opposition: "lien manuel".split(" "),
  statut_objectif: "propose valide".split(" "),
  source_objectif: "systeme manuel".split(" "),
  source_hypothese: "hypothese_de_depart mesure".split(" "),
  source_cible: "objectif jalons defaut".split(" "),
};
const moteur = readFileSync(new URL("../netlify/functions/_crm-moteur.js", import.meta.url), "utf8");
for (const [, etape, code] of moteur.matchAll(/\betape\("([a-z_]+)", "([a-z_]+)"/g)) {
  await test("Libellé de l’étape moteur " + etape, () => {
    assert.ok(LEXIQUE.etape_moteur[etape]?.libelle, etape);
    assert.ok(LEXIQUE.erreur_passage[code]?.libelle, code);
  });
}
for (const p of t.crm_moteur_passages) {
  familles.signalement.push(...p.bilan.signalements);
  familles.statut_etape.push(...p.bilan.etapes.map(e => e.statut));
}
const sql = readFileSync(new URL("../sql/crm-schema.sql", import.meta.url), "utf8");
for (const [table, champs] of Object.entries({
  moteur_passages: { statut: "statut_passage", mode: "mode_passage", erreur_code: "erreur_passage" },
  scores: { exclusion: "exclusion", etape_vie: "etape_vie", alerte: "alerte", risque_niveau: "risque_niveau" },
  plans: { modele: "modele_plan", etat: "etat_plan" },
  plan_inscriptions: { statut: "statut_inscription", source: "source_inscription" },
  promotions: { statut: "statut_promotion", type: "type_promotion", classe_contenu: "classe_contenu" },
  messages: { statut: "statut_message", erreur_code: "erreur_message", audience: "audience" },
  message_envois: { statut: "statut_envoi" }, oppositions: { source: "source_opposition" },
  objectifs: { statut: "statut_objectif", source: "source_objectif" },
})) await test("Codes SQL de " + table, () => {
  const definition = sql.split("create table if not exists public.crm_" + table + " (")[1].split("\n);")[0];
  for (const [champ, famille] of Object.entries(champs)) {
    const liste = definition.split("check (" + champ + " in (")[1].split(")")[0];
    familles[famille].push(...Array.from(liste.matchAll(/'([^']+)'/g), m => m[1]));
  }
});
for (const [famille, codes] of Object.entries(familles)) await test("Lexique " + famille, () => {
  for (const code of new Set(codes)) assert.ok(LEXIQUE[famille]?.[code]?.libelle?.trim(), code);
});
await test("Parité des huit libellés de canaux", () => {
  assert.equal(CANAUX_BASE.length, 8);
  for (const c of CANAUX_BASE) assert.equal(LEXIQUE.canal[c.code].libelle, c.libelle);
});
console.log("Bout en bout", ok, "ok", ko, "ko");
process.exit(ko ? 1 : 0);
