import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { traiterProgrammes } from "../netlify/functions/_push-messages.js";
import { creerHandlerCrm } from "../netlify/functions/crm.js";
import * as C from "../netlify/functions/_crm-canaux.js";
import { creerStockCrm } from "../netlify/functions/_crm-stock.js";
import { ACTEUR_SYSTEME, reglagesMoteurSchema } from "../netlify/functions/_crm-regles.js";
import { empreinte, lireJeton } from "../netlify/functions/_crm-jeton.js";
import { creerBancCrm } from "./banc/crm-banc.mjs";
import { stockMemoire } from "./push-stock-memoire.mjs";

let ok = 0, ko = 0;
async function test(nom, f) {
  try { await f(); ok++; }
  catch (e) { console.error(nom, e); ko++; }
}
const refus = (p, status = 409, message) => assert.rejects(p, e => e.status === status && (!message || e.message.includes(message)));
const jour = "2026-06-08", iso = jour + "T08:00:00.000Z";
const pied = { raison_sociale: "Pharmacie fictive 01", adresse: "1 rue fictive", raison: "Offres du catalogue", mention: "https://exemple.test/politique" };
const email = { expediteur: "offres@exemple.test", ouvert: true, pied };
const information = { politique_publiee_le: "2026-05-01", information_envoyee_le: "2026-05-02" };
const apercu = { headers: { host: "test--commandes-elixir.netlify.app" } };
const site = /^https:\/\/(commandes-elixir\.netlify\.app|elixir-commande\.expepharma\.com)\//;
const adresse = /[^\s"]+@[^\s"]+\./;
const contenus = { EXPEDITEUR: "Pharmacie fictive 01", TEXTES_CANAUX: { email: { medicament: { titre: "Tarif", corps: "{prix}\n{conditions}\n{lien}" } } } };
async function banc(n = 2) {
  const b = await creerBancCrm({ date: new Date(iso) });
  const { tables: t, deps, utilisateurs } = b;
  const u = { ...utilisateurs.admin, role: "admin" };
  const comptes = t.crm_comptes = t.crm_comptes.slice(0, n);
  t.crm_activites = [];
  t.crm_contacts = [];
  t.crm_equipe[0].capacite_jour = 1;
  const responsable = t.crm_equipe[0].email;
  const produit = { cip: "2990099", nom: "Article fictif" };
  const menu = { cle: "test", etat: "en_ligne", produits: [{ ...produit, prix: 12 }] };
  const p = { id: randomUUID(), version: 1, nom: "Offre fictive", statut: "planifiee", menu_cle: menu.cle, type: "offre_prix",
    produits: [produit], classe_contenu: "hors_medicament", debut: jour, fin: "2026-06-30", responsable_email: responsable, audience_figee_le: iso };
  t.crm_promotions.push(p);
  for (const [i,c] of comptes.entries()) {
    c.cip = "29900" + String(i).padStart(2, "0");
    c.mobile = "+336000000" + String(i).padStart(2, "0");
    t.crm_scores.push({ compte_id: c.id, date_calcul: jour, joignable: { email: 1, whatsapp: true, push: true } });
    t.crm_promotion_cibles.push({ promotion_id: p.id, compte_id: c.id, rang: i + 1, statut: "ciblee", temoin: false });
  }
  const apres = [], envois = [], lances = [];
  const push = stockMemoire({ horloge: deps.maintenant,
    lignes: comptes.map(c => ({ role: "pharmacie", pharmacy_cip: c.cip, compte_email: c.email })) });
  deps.push = { stock: push, config: () => ({ ok: true }), lancer: async (...args) => { lances.push(args); } };
  deps.modules = { contenus, promotions: { menusDuSite: async () => [menu], audiencePromotion: async () => ({ cibles: [], joignables: {} }) },
    plans: { apresOpposition: async x => apres.push(x), chargePersonnes: async () => new Map(), assigner: (c,p) => p.responsable_email } };
  Object.assign(deps.env, { CRM_EMAIL_COMMERCIAL: "oui", RESEND_API_KEY: "fictive", URL: "https://" + apercu.headers.host });
  const moteur = t.crm_reglages[0].moteur = reglagesMoteurSchema.parse({ information, email, whatsapp: { numero_emetteur: "+33600000001" } });
  const http = deps.fetch;
  deps.fetch = async (url, opts) => {
    if (url !== "https://api.resend.com/emails") return http(url, opts);
    envois.push({ ...opts, body: JSON.parse(opts.body) });
    return b.resend?.() ?? { ok: true };
  };
  const stock = creerStockCrm(deps);
  const ctx = { stock, deps, u, event: { headers: { host: "exemple.test" } }, maintenant: deps.maintenant, reglages: moteur,
    budget: { restant: () => 720000 }, comptes: new Map(comptes.map(c => [c.id, c])) };
  async function appel(action, m, donnees, filtres, options) {
    const [ressource, verbe] = action.split(".");
    const r = await C.traiter({ ...ctx, ...options, ressource, verbe, b: { action, id: m?.id, version: m?.version, donnees, filtres } });
    if (ressource !== "canaux") assert.doesNotMatch(JSON.stringify(r), adresse);
    if (r.donnees.demande) assert.equal(r.statut, 202);
    return r.donnees;
  }
  const creer = (canal, champs = {}) => appel("messages.creer", null, { promotion_id: p.id, canal, date_prevue: jour, titre: "Article",
    corps: "{produit} {prix} {lien}\n{expediteur}", ...champs });
  const valide = async (canal, champs) => appel("messages.valider", await creer(canal, champs));
  const ouvrir = async (canal, champs) => appel("messages.envoyer", await valide(canal, champs));
  const mode = m => C.envoyerEmails({ message: m.id }, ctx);
  const nuit = () => C.messagesDuJour(ctx);
  const courant = m => t.crm_messages.find(l => l.id === m.id);
  const opposer = (c, canal, e = null) => t.crm_oppositions.push({ compte_id: c.id, canal, empreinte: e, leve_le: null });
  const solliciter = (c, n = 2) => {
    for (let i = 0; i < n; i++) t.crm_activites.push({ id: randomUUID(), compte_id: c.id, statut: "fait", origine: "plan",
      realise_at: iso, resultat_code: "joint", canal: "telephone", assigne_email: responsable });
  };
  return Object.assign(b, { t, ctx, comptes, u, stock, moteur, menu, p, push, envois, lances, apres, appel, creer, valide, ouvrir, mode, nuit, courant, opposer, solliciter });
}

await test("Substitution unique et variables vides", () => {
  assert.equal(C.rendre("a\n {conditions} \n{produit}\n{accroche}", { produit: "{lien}", conditions: "", accroche: null }), "a\n{lien}");
  for (const s of ["{absent}", "}", "{", "{vide}", "a{conditions}"]) assert.throws(() => C.rendre(s, { vide: "", conditions: "" }), { status: 400 });
});
await test("Liens et pied", async () => {
  const { comptes: [c], deps } = await banc();
  const texte = "É&?#\nfin";
  assert.equal(C.lienMailto(c.email, texte, texte), "mailto:" + c.email + "?subject=" + encodeURIComponent("É&?# fin") + "&body=" + encodeURIComponent(texte));
  assert.equal(C.lienMailto("sans", texte, texte), null);
  assert.equal(C.lienWhatsapp(c.mobile, texte), "https://wa.me/" + c.mobile.slice(1) + "?text=" + encodeURIComponent(texte));
  for (const n of ["+33100000001", "+32600000001"]) assert.equal(C.lienWhatsapp(n, texte), null);
  const cible = { compte_id: c.id, adresse: c.email };
  delete deps.env.URL;
  const lien = C.lienOpposition(cible, deps);
  assert.match(lien, site);
  assert.deepEqual(lireJeton(new URL(lien).searchParams.get("j"), [deps.env.CRM_OPPOSITION_SECRET]), { compte_id: c.id, empreinte: empreinte("email", c.email) });
  assert.equal(C.lienOpposition({ ...cible, adresse: "x" }, deps), null);
  assert.throws(() => C.lienOpposition(cible, { env: {} }), { status: 503 });
  assert(C.piedEmail(pied,lien).split("\n").some(l => l.includes(lien) &&
    l.includes("Vous pouvez vous opposer à nos offres à tout moment, sans incidence sur vos commandes.")));
  for (const valeur of [...Object.values(pied), lien]) assert(C.piedEmail(pied, lien).includes(valeur));
  for (const k of Object.keys(pied)) assert.throws(() => C.piedEmail({ ...pied, [k]: "" }, lien), { status: 400 });
});
await test("Brouillon, modification, décalage, duplication, annulation et refus", async () => {
  const { appel, creer } = await banc();
  let m = await creer("whatsapp_groupe");
  await refus(appel("messages.envoyer", m));
  await refus(appel("messages.marquer", m, { fait: true }));
  m = await appel("messages.valider", m);
  await refus(appel("messages.valider", m));
  m = await appel("messages.modifier", m, { canal: m.canal, date_prevue: jour, corps: "Autre" });
  assert.equal(m.statut, "brouillon");
  m = await appel("messages.decaler", await appel("messages.valider", m), { jours: 1 });
  assert.equal(m.valide_empreinte, null);
  const copie = await appel("messages.dupliquer", m, { mois_suivant: true });
  assert.equal(copie.date_prevue, "2026-07-09");
  assert.equal((await appel("messages.annuler", copie)).statut, "annule");
  m = await appel("messages.valider", m);
  await refus(appel("messages.marquer", m, { fait: true }));
  m = await appel("messages.annuler", m);
  for (const v of ["modifier", "envoyer", "decaler", "valider", "annuler"]) await refus(appel("messages." + v, m));
  const fait = await appel("messages.marquer", await appel("messages.valider", await creer("whatsapp_groupe")), { fait: true });
  assert.equal(fait.statut, "envoye");
});
await test("Aperçu HTML et liens de tous les canaux", async () => {
  const { creer, appel } = await banc();
  for (const { code } of C.CANAUX_BASE) await refus(creer(code, { lien: "javascript:alert(1)" }), 400);
  const m = await creer("email", { titre: "<script>", corps: "<img>" });
  const { document } = await appel("messages.apercu", m);
  assert(document.includes("&lt;script&gt;") && document.includes("&lt;img&gt;"));
  assert.doesNotMatch(document, /<script|<img/);
});
for (const canal of ["push","email","site","telephone","visite"]) await test("Marquage interdit " + canal, async () => {
  const { creer, appel } = await banc();
  const m = await creer(canal);
  for (const d of [{ fait: true }, { envoi_id: randomUUID(), version_envoi: 1, statut: "envoye" }])
    await refus(appel("messages.marquer", m, d), 400, "Ce canal ne se marque pas à la main.");
});
for (const cas of ["texte","prix","liste","terminee","archivee"]) await test("Envoi refusé " + cas, async () => {
  const { valide, appel, courant, p, menu } = await banc();
  const m = await valide("email");
  if (cas === "texte") courant(m).corps += " changé";
  else if (cas === "prix") menu.produits[0].prix++;
  else if (cas === "liste") p.audience_figee_le = null;
  else p.statut = cas;
  await refus(appel("messages.envoyer", m), 409, cas.endsWith("ee") ? "Cette promotion est terminée." : "contenu a changé");
});
await test("Validation et contenu médicament", async () => {
  const { p, creer, appel, menu } = await banc();
  p.classe_contenu = "medicament";
  p.menu_cle = menu.cle = "promo_123";
  await refus(creer("email"), 400);
  const m = await creer("email", { titre: "", corps: "" });
  await refus(appel("messages.valider", m), 400);
  menu.etat = "masque";
  await refus(appel("messages.valider", m), 409, "menu");
  menu.etat = "en_ligne";
  p.conditions = "Promo fictive";
  await refus(appel("messages.valider", m, { attestation_nom: "Pharmacien fictif" }), 400);
  p.conditions = "";
  assert((await appel("messages.valider", m, { attestation_nom: "Pharmacien fictif" })).attestation_le);
});
await test("Gardes d'aperçu", async () => {
  const { appel, creer, t } = await banc();
  const m = await creer("push");
  const avant = t.crm_journal.length;
  for (const v of ["valider", "envoyer", "marquer"])
    await refus(appel("messages." + v, m, {}, {}, { event: apercu }), 409, "aperçu");
  assert.equal(t.crm_journal.length, avant);
});


await test("Verrou et réglages par rôle", async () => {
  const { appel, deps, moteur, valide, t, push } = await banc();
  const etat = await appel("canaux.etat");
  assert.deepEqual(etat.email.conditions.map(x => [x.code,x.ok,x.qui]), [
    ["information",true,"direction"],["variable",true,"developpeur"],["reglage",true,"admin"],["secrets",true,"developpeur"],["pied",true,"admin"]]);
  assert.equal(Object.keys(etat.reglages).length, 9);
  assert(etat.opposition.essai);
  for (const role of ["lecture","commercial","service_client"])
    assert.equal((await appel("canaux.etat", null, {}, {}, { u: { role } })).reglages, null);
  deps.env.CONTEXT = "deploy-preview";
  assert(!(await appel("canaux.etat")).email.ouvert);
  await refus(valide("email"));
  deps.env = {};
  moteur.email = {};
  moteur.information = {};
  moteur.whatsapp = {};
  t.crm_equipe.forEach(x => { x.capacite_jour = null; });
  push.db.reglages.ouverture = "fermee";
  push.db.ab = [];
  deps.push.config = () => ({ ok: false });
  await refus(appel("canaux.ouvrir", etat), 409, "information, variable, reglage, secrets, pied");
  const { canaux } = await appel("canaux.etat");
  for (const [k, raisons] of Object.entries({ whatsapp: ["numero_absent","politique_non_publiee"],
    email: ["verrou_ferme"], push: ["notifications_incompletes","notifications_fermees","aucun_abonne"],
    telephone: ["capacite_absente"], visite: ["capacite_absente"], colis: ["inactif"] })) {
    const c = canaux.find(c => c.code === k);
    assert.deepEqual(c.raisons, raisons);
    assert(!c.pret);
  }
  moteur.whatsapp.numero_emetteur = "+33600000001";
  await refus(valide("whatsapp"));
  moteur.information = information;
  moteur.whatsapp = {};
  await refus(valide("whatsapp"));
});
await test("Écritures strictes, ouverture et fermeture", async () => {
  const { appel } = await banc();
  let r = { version: 1 };
  for (const cle of ["inconnue","suspendu","service_le","email.ouvert","email","risque","fermeture","objectifs"])
    await refus(appel("canaux.regler", r, { cle, valeur: cle === "email" ? { ouvert: false } : { autre: 1 } }), 400);
  for (const [cle,valeur] of Object.entries({ risque: { fort: 0.3 }, fermeture: { jours: 10 }, objectifs: { part_ecart: 0.5 } }))
    r = await appel("canaux.regler", r, { cle, valeur });
  await refus(appel("canaux.regler", { version: 1 }, { cle: "risque", valeur: {} }));
  r = await appel("canaux.fermer", r);
  assert(!r.moteur.email.ouvert);
  assert((await appel("canaux.ouvrir", r)).moteur.email.ouvert);
  const c = await appel("canaux.enregistrer", null, { code: "push", libelle: "Alerte", couleur: "#abcd12", ordre: 7 });
  const etat = (await appel("canaux.etat")).canaux.find(l => l.id === c.id);
  assert.equal(etat.mode, "automatique");
  assert.equal(etat.version, c.version);
  assert.equal(etat.couleur, c.couleur);
  assert.equal(etat.ordre, c.ordre);
  const autre = await appel("canaux.enregistrer", null, { code: "affiche", libelle: "Affiche" });
  assert.equal(autre.mode, "manuel");
});
await test("Liste des refus : une lecture des comptes, y compris archivés et fusionnés", async () => {
  const { comptes, appel, stock, t } = await banc();
  comptes[0].archive = true;
  comptes[1].fusion_vers = comptes[0].id;
  for (const [i,c] of comptes.entries()) {
    c.nom = "Pharmacie fictive 0" + (i+1);
    t.crm_oppositions.push({ id:randomUUID(), compte_id:c.id, canal:"telephone", source:"manuel",
      empreinte:empreinte("telephone",c.mobile), leve_le:null, created_at:iso });
  }
  let lectures = 0;
  const toutes = stock.toutes;
  stock.toutes = (table,params) => {
    if (table === "comptes") lectures++;
    return toutes(table,params);
  };
  const r = await appel("oppositions.lister",null,{}, { actives:true });
  assert.equal(r.total,2);
  for (const { id, nom, ville, cip, mobile } of comptes) {
    assert.deepEqual(r.lignes.find(l => l.compte_id === id).compte,{id,nom,ville:ville ?? null,cip});
    assert(!JSON.stringify(r).includes(mobile));
  }
  assert.doesNotMatch(JSON.stringify(r),/empreinte|[a-f0-9]{64}/);
  assert.equal(lectures,1);
});
await test("Lien partagé : refus effectif sur les deux fiches et pagination après rapprochement", async () => {
  const { comptes:[a,b], appel, stock, t } = await banc();
  const valeur = a.email = "partage@exemple.test";
  b.email = valeur.toUpperCase();
  t.crm_contacts.push({id:randomUUID(),compte_id:b.id,actif:true,email:valeur});
  const e = empreinte("email",valeur);
  await stock.enregistrerOpposition({compte_id:a.id,canal:"email",source:"lien",empreinte:e},ACTEUR_SYSTEME,"oppositions.lien");
  assert((await C.opposes({stock,canal:"email",comptes:[b],empreintes:[e]})).empreintes.has(e));
  const liste = filtres => appel("oppositions.lister",null,{}, {actives:true,...filtres});
  for (const c of [a,b]) {
    const r = await liste({compte_id:c.id});
    assert.equal(r.total,1);
    assert.equal(r.lignes[0].compte_id,c.id);
    assert.equal(r.lignes[0].source,"lien");
    assert(!JSON.stringify(r).includes(e));
  }
  b.email = "autre@exemple.test";
  for (let i=0;i<99;i++) t.crm_oppositions.push({ id:randomUUID(),compte_id:a.id,canal:"visite",
    source:"manuel",leve_le:null,created_at:"2026-06-09T08:00:00Z" });
  const un = await liste({page:1}), deux = await liste({page:2});
  assert.equal(un.total,101);
  assert.equal(un.lignes.length,100);
  assert.equal(deux.lignes.length,1);
  assert.deepEqual([un.lignes[99].compte.id,deux.lignes[0].compte.id],[a.id,b.id]);
  assert(!JSON.stringify([un,deux]).includes(e));
});
async function refusFusionnes() {
  const contexte = await banc(4);
  const { comptes: [a, b, c], t } = contexte;
  a.fusion_vers = b.id;
  b.fusion_vers = c.id;
  a.email = c.email = "fusion@exemple.test";
  const e = empreinte("email", c.email);
  for (const compte_id of [a.id, c.id]) t.crm_oppositions.push({ id: randomUUID(), version: 1,
    compte_id, canal: "email", source: "lien", empreinte: e, leve_le: null, created_at: iso });
  return contexte;
}
await test("Fusion, un seul refus par fiche avant pagination", async () => {
  const { appel, t } = await refusFusionnes();
  const liste = filtres => appel("oppositions.lister", null, {}, { actives: true, ...filtres });
  for (const { id, compte_id } of t.crm_oppositions) {
    const fiche = await liste({ compte_id });
    assert.equal(fiche.total, 1);
    assert.equal(fiche.lignes[0].id, id);
  }
  assert.equal((await liste()).total, 2);
  for (let i = 0; i < 98; i++) t.crm_oppositions.push({ id: randomUUID(), compte_id: t.crm_oppositions[0].compte_id,
    canal: "visite", source: "manuel", leve_le: null, created_at: iso });
  assert.equal((await liste()).total, 100);
  assert.deepEqual((await liste({ page: 2 })).lignes, []);
});
await test("Fusion en chaîne, levée effective et journalisée sur les deux fiches", async () => {
  const { appel, stock, t, comptes, u } = await refusFusionnes();
  const [original, copie] = t.crm_oppositions;
  const motif = "Demande du 08/06/2026";
  await appel("oppositions.lever", copie, { motif });
  assert.equal((await C.opposes({ stock, canal: "email", comptes, empreintes: [original.empreinte] })).empreintes.size, 0);
  for (const l of t.crm_oppositions) {
    assert.equal(l.leve_motif, motif);
    assert.equal(l.leve_par, u.email);
    assert.ok(t.crm_journal.some(j => j.objet_id === l.id && j.action === "oppositions.lever"));
  }
});
await test("Fusion, limiter la levée aux doublons de même canal et empreinte", async () => {
  const { appel, t, comptes } = await refusFusionnes();
  const [original, copie] = t.crm_oppositions;
  const autres = [
    { compte_id: comptes[3].id },
    { empreinte: empreinte("email", "autre@exemple.test") },
    { canal: "telephone" },
    { leve_le: iso, leve_motif: "Ancienne demande" },
  ];
  for (const champs of autres) t.crm_oppositions.push({ ...original, id: randomUUID(), ...champs });
  await appel("oppositions.lever", copie, { motif: "Demande du 08/06/2026" });
  assert.ok(t.crm_oppositions[0].leve_le);
  assert.ok(t.crm_oppositions.slice(2).every(l => l.version === 1));
});
await test("Fusion, conflit de version sur la levée du doublon", async () => {
  const { appel, stock, t } = await refusFusionnes();
  const [original, copie] = t.crm_oppositions;
  const modifier = stock.modifier;
  stock.modifier = (table, id, ...args) => {
    if (id === original.id) original.version++;
    return modifier(table, id, ...args);
  };
  await assert.rejects(appel("oppositions.lever", copie, { motif: "Demande du 08/06/2026" }), { status: 409 });
});
await test("Refus direct interdit sur le doublon", async () => {
  const { comptes: [a, b], appel, t } = await banc();
  a.fusion_vers = b.id;
  await assert.rejects(appel("oppositions.creer", null, { compte_id: a.id, canal: "telephone" }),
    { status: 409, message: "Cette fiche est rattachée à une autre : enregistrez le refus sur la fiche principale." });
  assert.equal(t.crm_oppositions.length, 0);
});
await test("En clôture, le refus et le suivi visent la dernière fiche de la chaîne", async () => {
  const { comptes: [a, b, c], t, deps, apres, u } = await banc(3);
  a.fusion_vers = b.id;
  b.fusion_vers = c.id;
  const id = randomUUID(), message_id = randomUUID();
  t.crm_messages.push({ id: message_id });
  t.crm_activites.push({ id, version: 1, compte_id: a.id, origine: "promotion", message_id, canal: "telephone",
    tentative: 0, statut: "a_faire", titre: "Action fictive", type: "appel", auteur_email: u.email });
  const r = await creerHandlerCrm(deps)({ httpMethod: "POST",
    headers: { authorization: "Bearer crm-banc-admin", host: "exemple.test" },
    body: JSON.stringify({ action: "activites.terminer", id, version: 1,
      donnees: { resultat_code: "refus", frein: "prix", ne_plus_contacter: true } }) });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(t.crm_oppositions[0].compte_id, c.id);
  assert.deepEqual(apres, [{ compte_id: c.id, canal: "telephone" }]);
});
await test("Panne Odoo, rapprochement CRM sur la liste et la fiche, envoi bloqué", async () => {
  const { comptes: [a, b], moteur, deps, stock, appel, valide, mode, envois } = await banc();
  const m = await valide("email");
  moteur.email.sources = ["crm", "site"];
  await stock.enregistrerOpposition({ compte_id: a.id, canal: "email", source: "lien", empreinte: empreinte("email", b.email) },
    ACTEUR_SYSTEME, "oppositions.lien");
  const liste = filtres => appel("oppositions.lister", null, {}, filtres);
  deps.odoo = async () => [];
  assert.ok(!("rapprochement_incomplet" in await liste()));
  deps.odoo = async () => { throw new Error("Panne fictive"); };
  for (const filtres of [{}, { compte_id: b.id }]) {
    const r = await liste(filtres);
    assert.equal(r.rapprochement_incomplet, true);
    assert.equal(r.total, filtres.compte_id ? 1 : 2);
    assert.ok(r.lignes.some(l => l.compte_id === b.id));
  }
  await assert.rejects(mode(m), /Panne fictive/);
  assert.equal(envois.length, 0);
});
await test("Motif et levée, masquer les numéros et conserver les dates avec heure", async () => {
  const { comptes: [a], appel, t } = await banc();
  const dates = "2026-06-08 14:30, 08/06/2026 14:30, 08.06.2026 14h30, 08-06-2026, 2026/06/08 14:30, 08/06/26 14.30, 08_06_2026 14:30";
  const numeros = ["06/00/00/00/01", "06_00_00_00_02", "+33/6_00.00-00 03", "0612-34-56-78", "06.12.34.5678",
    "06-12-34-5678", "06/12/34/5678", "06-12-3456-78", "+33 6-12-34-5678", "+33-6-12-3456-78", "0033 6.12.34.5678",
    "06.12.34 12.34 56", "06.12.2026  78"];
  const motif = dates + " au " + numeros.join(" ou ");
  const attendu = dates + " au " + numeros.map(() => "[numéro masqué]").join(" ou ");
  await appel("oppositions.creer", null, { compte_id: a.id, canal: "telephone", motif });
  const levee = await appel("oppositions.lever", t.crm_oppositions[0], { motif });
  const enBase = { ...t.crm_oppositions[0] };
  Object.assign(t.crm_oppositions[0], { motif, leve_motif: motif });
  const { lignes } = await appel("oppositions.lister", null, {}, { compte_id: a.id });
  for (const l of [enBase, levee, lignes[0]]) {
    assert.equal(l.motif, attendu);
    assert.equal(l.leve_motif, attendu);
  }
});
await test("Sans menu, aucun contrôle ne dit Menu vérifié", async () => {
  const { p, creer, appel } = await banc();
  const m = await creer("site");
  Object.assign(p, { type: "mise_en_avant", menu_cle: null });
  for (const message of [m, await creer("telephone")]) {
    const { controles } = await appel("messages.lire", message);
    assert.ok(!controles.some(c => c.texte === "Menu vérifié."));
  }
});
await test("Sans menu, pas de brouillon site", async () => {
  const { p, creer, appel } = await banc();
  Object.assign(p, { type: "mise_en_avant", menu_cle: null });
  await refus(appel("messages.modifier", await creer("telephone"), { canal: "site", date_prevue: jour, corps: "Article" }),
    400, "Cette promotion n'a pas de menu sur le site : pas de message Menu du site.");
  await refus(creer("site"), 400, "Cette promotion n'a pas de menu sur le site : pas de message Menu du site.");
});
await test("Lien partagé sur le site : adresse actuelle seulement, puis levée sur les deux fiches", async () => {
  const { comptes:[a,b,c], deps, moteur, stock, appel } = await banc(3);
  moteur.email.sources = ["site"];
  const valeur = "partage@banc.test";
  stock.comptesSite = async () => [a,b,c].map(x => ({ odoo_id:x.odoo_id, email:valeur }));
  deps.odoo = async () => [a,b].map(x => ({ commercial_partner_id:[x.odoo_id,x.nom], email:valeur }));
  await stock.enregistrerOpposition({compte_id:a.id,canal:"email",source:"lien",empreinte:empreinte("email",valeur)},
    ACTEUR_SYSTEME,"oppositions.lien");
  const liste = filtres => appel("oppositions.lister",null,{},filtres);
  const { lignes } = await liste({actives:true});
  assert.deepEqual(lignes.map(l=>l.compte.id),[a.id,b.id]);
  await appel("oppositions.lever",lignes[1],{motif:"Demande du 08/06/2026"});
  assert.equal((await liste({actives:true})).total,0);
  assert.equal((await liste({compte_id:b.id})).lignes[0].id,lignes[0].id);
});
await test("Origine du refus saisi en clôturant une action", async () => {
  const { comptes, appel, stock, u } = await banc();
  const compte_id = comptes[0].id;
  await stock.enregistrerOpposition({ compte_id, canal:"telephone", source:"manuel", auteur_email:u.email },u,"activites.terminer");
  const { lignes } = await appel("oppositions.lister",null,{}, { compte_id, actives:true });
  assert.equal(lignes[0].origine,"action");
  assert.equal(lignes[0].source,"manuel");
});
await test("Oppositions, portée et levée", async () => {
  const { comptes, appel, apres, stock } = await banc();
  const compte_id = comptes[0].id;
  const creer = (canal, x, u) => appel("oppositions.creer", null, { canal, compte_id, ...x }, {}, u && { u });
  for (const c of ["site","colis","whatsapp_groupe"]) await refus(creer(c), 400);
  await refus(creer("tous"), 400);
  await refus(creer("tous", { motif: "Refus" }, { role: "commercial" }), 403);
  const valeur = comptes[1].email;
  const e = empreinte("email", valeur);
  await creer("email", { valeur });
  const o = await C.opposes({ stock, canal: "email", comptes, empreintes: [e] });
  assert(!o.comptes.size && o.empreintes.has(e));
  for (const c of ["telephone","visite","whatsapp","push","tous"]) await creer(c, { motif: "Refus" });
  assert.equal(apres.length, 6);
  assert((await C.opposes({ stock, canal: "email", comptes })).comptes.has(compte_id));
  const liste = () => appel("oppositions.lister", null, {}, { actives: true });
  const r = await liste();
  assert.equal(r.total, 6);
  assert(!JSON.stringify(r).includes(e));
  await appel("oppositions.lever", r.lignes.find(x => x.canal === "tous"), { motif: "Demande du 08/06/2026" });
  assert.equal((await liste()).total, 5);
  assert.equal((await C.opposes({ stock, canal: "email", comptes })).comptes.size, 0);
});
await test("Alertes du planning et absence de rapprochement", async () => {
  const { creer, menu, appel, moteur, t, push } = await banc();
  await creer("email", { date_prevue: "2026-06-07" });
  await creer("email");
  moteur.email.ouvert = false;
  menu.etat = "masque";
  const avant = t.crm_journal.length;
  push.annonces.lire = () => assert.fail();
  const alertes = async () => (await appel("messages.lister", null, {}, { du: "2026-06-07", au: jour })).lignes.map(l => l.alerte);
  assert.deepEqual(await alertes(), ["date_passee","menu_hors_ligne"]);
  menu.etat = "en_ligne";
  assert.deepEqual(await alertes(), ["date_passee","canal_ferme"]);
  assert.equal(t.crm_journal.length, avant);
});
await test("Envoi concurrent et reprise", async () => {
  const { valide, appel, t, appels, courant } = await banc();
  const m = await valide("email");
  t.crm_moteur_passages.push({ mode: "envoi", statut: "en_cours", debut: iso });
  for (const statut of ["valide","en_cours"]) {
    Object.assign(courant(m), { statut, pris_le: iso });
    const avant = appels.length;
    await refus(appel("messages.envoyer", m), 409, "Un envoi est en cours, réessayez dans quelques minutes.");
    assert(appels.slice(avant).every(a => a.method === "GET"));
    assert.equal(courant(m).statut, statut);
  }
  t.crm_moteur_passages[0].debut = "2026-06-08T07:39:00Z";
  await refus(appel("messages.envoyer", m), 409, "Reprise");
  courant(m).pris_le = t.crm_moteur_passages[0].debut;
  assert((await appel("messages.envoyer", m)).demande);
  assert(appels.some(a => a.url.includes("crm-moteur-background")));
});
await test("Adresses, HTML, pied, idempotence et pression", async () => {
  const b = await banc();
  const { comptes, t, solliciter, mode, valide, courant, envois } = b;
  solliciter(comptes[1]);
  for (let i = 0; i < 4; i++) t.crm_contacts.push({ id: randomUUID(), actif: true, principal: i === 3, compte_id: comptes[0].id, email: "contact" + i + "@banc.test" });
  const m = await valide("email");
  b.resend = () => ({ status: 409, json: async () => ({ name: "invalid_idempotent_request" }) });
  const bilan = await mode(m);
  assert.equal(bilan.pression, 1);
  assert.equal(bilan.envoyes, 3);
  assert.equal(t.crm_message_envois.length, 3);
  assert.equal(courant(m).statut, "envoye");
  assert.doesNotMatch(JSON.stringify(t.crm_message_envois), adresse);
  assert.equal(envois[0].body.to[0], "contact3@banc.test");
  for (const { body, headers } of envois) {
    const e = empreinte("email", body.to[0]);
    assert.equal(headers["Idempotency-Key"], createHash("sha256").update([m.id, comptes[0].id, e].join("|")).digest("hex"));
    assert.equal(body.from, email.expediteur);
    assert.equal(body.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
    const lien = body.headers["List-Unsubscribe"].slice(1,-1);
    assert.match(lien, site);
    assert(body.html.includes(lien));
    assert.match(body.html, /https:\/\/commandes-elixir.netlify.app\/\?menu=test/);
    assert.doesNotMatch(body.html, /<img|<link|<script|src=|url\(/i);
    for (const x of Object.values(pied)) assert(body.html.includes(x));
  }
  await refus(mode(m));
  assert.equal(envois.length, 3);
});
for (const cas of ["email","tous","empreinte","archive","hors_cible","exclusion"]) await test("Relecture après F8 : " + cas, async () => {
  const b = await banc();
  const { comptes, t, opposer, envois, mode, valide } = b;
  b.resend = () => {
    const c = comptes.find(x => x.email !== envois[0].body.to[0]);
    if (cas === "exclusion") t.crm_scores.find(s => s.compte_id === c.id).exclusion = "bloquee";
    else if (cas === "archive") c.archive = true;
    else if (cas === "hors_cible") c.statut = cas;
    else if (cas === "empreinte") opposer(comptes[0], "email", empreinte("email", c.email));
    else opposer(c, cas);
  };
  const bilan = await mode(await valide("email"));
  assert.equal(envois.length, 1);
  assert.equal(bilan[["email","tous","empreinte"].includes(cas) ? "opposes" : "bloques"], 1);
});
for (const arret of ["quota_jour","quota_mois","plafond_jour","hors_fenetre","verrou_ferme","suspendu"]) await test("Arrêt " + arret, async () => {
  const b = await banc();
  const { ctx, moteur, courant, mode, valide, t } = b;
  if (arret === "plafond_jour") moteur.pression.email_jour = 1;
  if (arret.startsWith("quota")) b.resend = () => ({ status: 429, json: async () => ({ name: arret === "quota_jour" ? "daily_quota_exceeded" : "monthly_quota_exceeded" }) });
  if (arret === "hors_fenetre") ctx.maintenant = () => new Date(b.envois.length ? jour + "T19:00:00Z" : iso);
  const m = await valide("email");
  if (["verrou_ferme","suspendu"].includes(arret)) {
    ctx.budget.restant = () => 0;
    assert.equal((await mode(m)).restants, 2);
    ctx.budget.restant = () => 720000;
    if (arret === "suspendu") moteur.suspendu = true;
    else moteur.email.ouvert = false;
  }
  assert.equal((await mode(m)).arret, arret);
  assert.equal(courant(m).statut, "en_cours");
  assert.equal(courant(m).bilan.arret, arret);
  if (arret.startsWith("quota")) assert(t.crm_message_envois.some(l => l.detail === "quota"));
});
await test("Reprise sans second envoi, ligne incertaine", async () => {
  const b = await banc(3);
  const { valide, mode, courant, t, envois, appel, stock } = b;
  const m = await valide("email");
  const modifier = stock.modifier;
  stock.modifier = async (table, id, v, champs, ...args) => {
    if (table === "message_envois" && champs.statut === "envoye" && envois.length === 2)
      throw Object.assign(Error("Panne après acceptation"), { status: 503 });
    return modifier(table, id, v, champs, ...args);
  };
  await refus(mode(m), 503);
  stock.modifier = modifier;
  assert.deepEqual(t.crm_message_envois.map(l => l.statut).sort(), ["a_faire","en_cours","envoye"]);
  const l = t.crm_message_envois.find(l => l.statut === "en_cours");
  await refus(appel("messages.marquer", courant(m), { envoi_id: l.id, version_envoi: l.version, statut: "envoye" }), 400);
  assert.equal((await mode(m)).envoyes, 1);
  assert.equal(courant(m).statut, "envoye");
  assert.equal(courant(m).bilan.a_verifier, 1);
  assert.equal(envois.length, 3);
  assert.equal(new Set(envois.map(e => e.headers["Idempotency-Key"])).size, 3);
});


await test("Parité de la limite des annonces", () => {
  const max = f => Number(readFileSync("netlify/functions/" + f + ".js", "utf8").match(/const PROGRAMMES_MAX = (\d+)/)[1]);
  assert.equal(max("push-admin"), max("_crm-canaux"));
});
for (const cas of ["configuration","fermee","programmation","hors_fenetre","en_cours","trop_de_programmes","idem","message","500","apercu"])
  await test("Refus annonce " + cas, async () => {
    const { ctx, deps, push, comptes } = await banc();
    const m = { id: randomUUID(), titre: "Test", corps: "Texte", lien: "/" };
    const cips = [comptes[0].cip];
    const options = { ...ctx, admin_email: ctx.u.email, programme_pour: jour + "T10:00:00Z" };
    if (cas === "configuration") deps.push.config = () => ({ ok: false });
    if (cas === "fermee") push.db.reglages.ouverture = "fermee";
    if (cas === "programmation") options.programme_pour = iso;
    if (cas === "hors_fenetre") options.programme_pour = jour + "T20:00:00Z";
    if (cas === "en_cours") {
      options.programme_pour = null;
      push.db.annonces.push({ statut: "en_cours" });
    }
    if (cas === "trop_de_programmes") push.db.annonces = Array.from({ length: 50 }, () => ({ statut: "programmee", programme_pour: iso }));
    if (cas === "idem") m.id = "!";
    if (cas === "message") m.titre = "";
    if (cas === "500") cips.length = 501;
    if (cas === "apercu") options.event = apercu;
    await refus(C.creerAnnonceCrm(m, cips, options), 409, ["message"].includes(cas) ? "titre" : cas);
  });
await test("CIP, heure, idempotence et chemin", async () => {
  const { t, comptes, opposer, ouvrir, push, lances, appel, ctx } = await banc(5);
  t.crm_promotion_cibles[1].temoin = true;
  opposer(comptes[2], "push");
  t.crm_scores[3].exclusion = "bloquee";
  comptes[4].archive = true;
  const m = await ouvrir("push");
  assert.equal(m.statut, "en_cours");
  assert.equal(lances.length, 1);
  const a = push.db.annonces[0];
  assert.deepEqual(a.cips, [comptes[0].cip]);
  assert.equal(a.source, "crm");
  assert.match(a.idem, /^[A-Za-z0-9-]{8,64}$/);
  assert.match(a.corps, /\/\?menu=test/);
  assert(!a.corps.includes("https"));
  assert.equal((await appel("messages.lire", m)).portee.joignables, 1);
  await C.creerAnnonceCrm({ ...a, id: m.id, lien: a.url }, a.cips, ctx);
  assert.equal(lances.length, 1);
  await refus(C.creerAnnonceCrm({ ...a, id: m.id, lien: a.url, titre: "Autre" }, a.cips, ctx), 409, "idem_reutilise");
});
await test("Programmation, suspension, annulation et refus nocturne", async () => {
  const { valide, ouvrir, nuit, appel, push, courant, ctx, moteur } = await banc();
  const programme = await ouvrir("push", { heure_prevue: "16:00" });
  assert.equal(programme.statut, "programme");
  assert.equal((await appel("messages.annuler", programme)).statut, "annule");
  assert.equal(push.db.annonces[0].statut, "annulee");
  const m = await valide("push", { heure_prevue: "14:00" });
  moteur.suspendu = true;
  assert.equal((await nuit()).annonces, 0);
  moteur.suspendu = false;
  push.db.reglages.ouverture = "fermee";
  await nuit();
  assert.equal(courant(m).bilan.refus, "fermee");
  push.db.reglages.ouverture = "toutes";
  assert.equal((await nuit()).annonces, 1);
  assert.equal(courant(m).statut, "programme");
  assert.equal(push.db.annonces[1].programme_pour, jour + "T12:00:00.000Z");
  push.db.annonces.push({ id: randomUUID(), source: "admin", statut: "programmee", programme_pour: iso });
  assert.deepEqual(await C.suspendreEnvois(ctx), { annonces_annulees: 1 });
  assert.equal(push.db.annonces[2].statut, "programmee");
  assert.equal((await nuit()).rapproches, 1);
  const ancien = await valide("push", { heure_prevue: "11:00" });
  courant(ancien).date_prevue = "2026-06-07";
  assert.equal((await nuit()).annonces, 0);
});
for (const [statut, attendu] of Object.entries({ programmee: "programme", en_file: "en_cours", en_cours: "en_cours",
  envoyee: "envoye", erreur: "echec", annulee: "annule" })) await test("Rapprochement " + statut, async () => {
  const { t, ouvrir, appel, push, courant } = await banc();
  const m = await ouvrir("push", { heure_prevue: "14:00" });
  if (statut === "programmee") courant(m).statut = "en_cours";
  Object.assign(push.db.annonces[0], { statut, nb_reussis: 2 });
  const avant = t.crm_journal.length;
  await appel("messages.lister", null, {}, { du: jour, au: jour });
  assert.equal(t.crm_journal.length, avant);
  const lecture = () => appel("messages.lire", m, {}, {}, { u: { role: "lecture", email: "lecture@banc.test" } });
  const { message } = await lecture();
  assert.equal(message.statut, attendu);
  assert.equal(message.erreur_code, statut === "erreur" ? "annonce_erreur" : null);
  if (statut === "envoyee") assert.equal(message.bilan.nb_reussis, 2);
  await lecture();
  assert.equal(t.crm_journal.length, avant + 1);
  const j = t.crm_journal.at(-1);
  assert.equal(j.action, "messages.moteur");
  assert.equal(j.acteur_id, ACTEUR_SYSTEME.id);
  assert.equal(j.acteur_email, "");
});
await test("Conflit de constat et statuts non rapprochés", async () => {
  const { stock, ouvrir, appel, push, courant, t } = await banc();
  const m = await ouvrir("push", { heure_prevue: "14:00" });
  push.db.annonces[0].statut = "envoyee";
  const avant = t.crm_journal.length;
  let essais = 0;
  stock.modifier = async (table, id, v) => {
    essais++;
    assert.equal(v, m.version);
    courant(m).statut = "envoye";
    throw Object.assign(Error(), { status: 409 });
  };
  assert.equal((await appel("messages.lire", m)).message.statut, "envoye");
  for (const statut of ["brouillon","valide","envoye","echec","annule"]) {
    courant(m).statut = statut;
    await appel("messages.lire", m);
  }
  assert.equal(essais, 1);
  assert.equal(t.crm_journal.length, avant);
});
await test("Code des plannings de direction, accents, homonymes et code existant", async () => {
  const b = await banc();
  const modele = { nom: "Été en officine", lignes: [] };
  await b.appel("canaux.regler", { version: 1 }, { cle: "planning", valeur: {
    modeles: [modele, modele, { ...modele, code: "conserve" }],
  } });
  assert.deepEqual((await b.stock.reglagesMoteur()).moteur.planning.modeles.map(x => x.code),
    ["ete_en_officine", "ete_en_officine_2", "conserve"]);
});
await test("Prix HT aussi dans la liste", async () => {
  const b = await banc();
  const m = await b.creer("email", { corps: "{prix}\n{liste}" });
  assert.equal((await b.appel("messages.apercu",m)).corps.match(/12,00 € HT/g)?.length, 2);
});
const marquer = (b, m, l, statut = "envoye") => b.appel("messages.marquer", m, { envoi_id: l.id, version_envoi: l.version, statut });
await test("STOP après envoi, sans perdre le statut historique", async () => {
  const b = await banc(1);
  const m = await b.ouvrir("whatsapp");
  const ligne = async () => (await b.appel("messages.envois", m)).lignes[0];
  await marquer(b,m,await ligne());
  b.opposer(b.comptes[0],"whatsapp");
  assert.equal((await ligne()).statut_effectif,"envoye");
  assert.equal((await ligne()).oppose,true);
});
await test("Identité, lien et premier WhatsApp uniquement", async () => {
  const b = await banc(1);
  const { valide, ouvrir, appel, courant } = b;
  await refus(valide("whatsapp", { corps: "Bonjour" }), 400, "Le message doit dire qui écrit : gardez {expediteur}.");
  for (const premier of [true,false]) {
    const m = await ouvrir("whatsapp");
    const [l] = (await appel("messages.envois", m)).lignes;
    assert.equal(l.statut_effectif, "a_faire");
    assert.equal(l.lien_whatsapp, C.lienWhatsapp(l.mobile, l.texte));
    assert(l.texte.includes(contenus.EXPEDITEUR));
    assert.equal(l.texte.endsWith(C.MENTION_STOP), premier);
    assert.match(l.texte, /https:\/\/commandes-elixir.netlify.app\/\?menu=test/);
    await marquer(b, m, l);
    assert.equal(courant(m).statut, "envoye");
  }
});
for (const [statut,texte] of Object.entries({ oppose: "plus à contacter", bloque: "plus à contacter", sans_coordonnee: "plus de numéro", reporte: "Déjà sollicitée" }))
  await test("Statut effectif " + statut, async () => {
    const b = await banc(1);
    const { ouvrir, comptes: [c], appel, opposer, solliciter, courant } = b;
    const m = await ouvrir("whatsapp");
    solliciter(c);
    if (statut === "oppose") opposer(c, "tous");
    if (statut !== "reporte") c.mobile = null;
    if (["oppose","bloque"].includes(statut)) c.archive = true;
    const [l] = (await appel("messages.envois", m)).lignes;
    assert.equal(l.statut_effectif, statut);
    for (const k of ["mobile","lien_whatsapp","texte"]) assert(!(k in l));
    await refus(marquer(b, m, l), 409, texte);
    await marquer(b, m, l, "echec");
    assert.equal(courant(m).erreur_code, "aucun_envoi");
  });
await test("Plafond WhatsApp par personne et jour", async () => {
  const b = await banc(21);
  const m = await b.ouvrir("whatsapp");
  const { lignes } = await b.appel("messages.envois", m);
  for (const l of lignes.slice(0,20)) await marquer(b, m, l);
  await refus(marquer(b, m, lignes[20]), 409, "Plafond");
  b.ctx.u = b.utilisateurs.commercial;
  await marquer(b, m, lignes[20]);
  assert.equal(b.courant(m).statut, "envoye");
  assert.doesNotMatch(JSON.stringify(b.t.crm_message_envois), adresse);
});
await test("Nuit WhatsApp sous suspension et fin de promotion", async () => {
  const { ouvrir, comptes: c, opposer, solliciter, nuit, moteur, p, courant, t } = await banc(4);
  const m = await ouvrir("whatsapp");
  opposer(c[0], "whatsapp", empreinte("whatsapp", c[0].mobile));
  c[1].statut = "hors_cible";
  c[2].mobile = null;
  solliciter(c[3]);
  moteur.suspendu = true;
  await nuit();
  assert.deepEqual(t.crm_message_envois.map(l => l.statut), ["oppose","bloque","sans_coordonnee","a_faire"]);
  p.statut = "terminee";
  assert.deepEqual(await nuit(), { annonces: 0, rapproches: 0, constates: 1, annulees: 0 });
  assert.equal(t.crm_message_envois[3].detail, "fin_promotion");
  assert.equal(courant(m).erreur_code, "aucun_envoi");
});


for (const canal of ["telephone","visite"]) {
  await test("Les retards passent avant la promotion par " + canal, async () => {
    const { deps, t, ouvrir, p } = await banc();
    deps.modules.plans.chargePersonnes = (await import("../netlify/functions/_crm-plans.js")).chargePersonnes;
    t.crm_activites.push({ id: randomUUID(), origine: "plan", statut: "a_faire", assigne_email: p.responsable_email,
      echeance: "2026-06-05T07:00:00.000Z" });
    await ouvrir(canal, { taille: 1 });
    assert.equal(t.crm_activites.find(a => a.origine === "promotion").echeance, "2026-06-09T07:00:00.000Z");
  });
  await test("F9 et capacité " + canal, async () => {
    const { comptes, solliciter, t, ouvrir, p, nuit, courant } = await banc(4);
    solliciter(comptes[0]);
    const m = await ouvrir(canal, { taille: 2 });
    assert.equal(m.bilan.pression, 1);
    const actions = t.crm_activites.filter(a => a.origine === "promotion");
    assert.deepEqual(actions.map(a => a.compte_id), comptes.slice(1,3).map(c => c.id));
    assert.deepEqual(actions.map(a => a.echeance), ["2026-06-08T07:00:00.000Z","2026-06-09T07:00:00.000Z"]);
    actions[0].statut = "fait";
    p.statut = "terminee";
    assert.equal((await nuit()).annulees, 1);
    assert.equal(courant(m).statut, "envoye");
    assert.deepEqual(courant(m).bilan, { faites: 1, annulees: 1, pression: 1 });
  });
  await test("Nuit après oppositions et exclusions " + canal, async () => {
    const { comptes: c, t, ouvrir, opposer, nuit, courant, moteur } = await banc(5);
    const m = await ouvrir(canal);
    opposer(c[0], canal);
    opposer(c[1], "tous");
    c[2].archive = true;
    c[3].statut = "hors_cible";
    t.crm_scores[4].exclusion = "bloquee";
    moteur.suspendu = true;
    const avant = t.crm_journal.length;
    assert.deepEqual(await nuit(), { annonces: 0, rapproches: 0, constates: 1, annulees: 5 });
    assert(t.crm_activites.every(a => a.statut === "annule"));
    assert(t.crm_journal.slice(avant).every(j => j.action === "messages.moteur" && j.acteur_id === ACTEUR_SYSTEME.id));
    assert.equal(courant(m).erreur_code, "aucun_envoi");
  });
}
for (const canal of ["email","whatsapp","telephone","visite","push"]) await test("Situation après ciblage " + canal, async () => {
  const b = await banc(4);
  const { t, comptes: c, valide, opposer, appel, mode, envois, push } = b;
  const m = await valide(canal, { audience: "cibles" });
  c[0].archive = true;
  t.crm_scores[1].exclusion = "bloquee";
  opposer(c[2], canal);
  await appel("messages.envoyer", m);
  if (canal === "email") {
    await mode(m);
    assert.deepEqual(envois.map(e => e.body.to[0]), [c[3].email]);
  } else if (canal === "push") assert.deepEqual(push.db.annonces[0].cips, [c[3].cip]);
  else if (canal === "whatsapp") assert.deepEqual(t.crm_message_envois.map(l => l.compte_id), [c[3].id]);
  else assert.deepEqual(t.crm_activites.map(a => a.compte_id), [c[3].id]);
});
await test("Site, fin e-mail sans succès et stabilité de la lecture", async () => {
  const b = await banc(1);
  const { creer, valide, mode, courant, nuit, appel, t } = b;
  const m = await creer("site");
  assert.equal((await nuit()).constates, 1);
  assert.equal(courant(m).valide_par, "systeme");
  b.resend = () => ({ status: 400, json: async () => ({}) });
  const e = await valide("email");
  assert.equal((await mode(e)).echecs, 1);
  assert.equal(courant(e).erreur_code, "aucun_envoi");
  assert.equal(t.crm_message_envois[0].detail, "refus_resend");
  const avant = t.crm_journal.length;
  await appel("messages.lire", e);
  assert.equal(t.crm_journal.length, avant);
});
await test("Contacts, pression et noms", async () => {
  const { comptes: [c], stock, t, solliciter, valide, mode } = await banc(1);
  const m = await valide("email");
  await mode(m);
  solliciter(c, 6);
  for (const [i,a] of t.crm_activites.entries()) {
    a.titre = "Action " + i;
    a.realise_at = new Date(Date.parse(iso) - (i+1)*60000).toISOString();
    a.origine = i < 2 ? "plan" : "saisie";
    if (i === 0) a.resultat_code = "non_joint";
    if (i === 1) Object.assign(a, { resultat_code: "envoye", canal: "whatsapp" });
  }
  t.crm_messages.push({ id: randomUUID(), canal: "push", statut: "envoye" });
  const comptes = [c.id];
  assert.equal((await C.pression({ stock, comptes, du: jour, au: jour })).get(c.id), 2);
  for (const canal of ["email","whatsapp"]) assert((await C.dejaContactes({ stock, comptes, canal })).has(c.id));
  const contacts = await C.derniersContacts({ stock, compte_id: c.id, limite: 10 });
  assert.equal(contacts.length, 5);
  assert.equal(contacts[0].canal, "email");
  assert.equal(contacts[1].par, t.crm_equipe[0].nom_affiche);
  assert.equal(contacts[4].origine, "saisie");
  assert.doesNotMatch(JSON.stringify(contacts), adresse);
});
await test("Joignabilité, filtre Odoo et adresses du site", async () => {
  const { comptes: [c,d], ctx, deps, stock, moteur, opposer } = await banc();
  moteur.email.sources = ["crm","site"];
  stock.comptesSite = async () => [{ odoo_id: c.odoo_id, email: "ancienne@banc.test" }, { odoo_id: c.odoo_id, email: "actuelle@banc.test" }];
  let lectures = 0;
  deps.odoo = async (modele, methode, args, kw) => {
    lectures++;
    assert.equal(modele, "res.partner");
    assert.equal(methode, "search_read");
    assert.deepEqual(args[0][0], ["commercial_partner_id","in",[1,2]]);
    assert.deepEqual(kw.context.allowed_company_ids, [2]);
    return [{ commercial_partner_id: [1, c.nom], email: "actuelle@banc.test" }];
  };
  opposer(d, "email", empreinte("email", d.email));
  opposer(d, "whatsapp");
  const j = await C.joignabilite(ctx);
  assert.deepEqual(j.get(c.id), { email: 2, whatsapp: true, push: true, site: true });
  assert.deepEqual(j.get(d.id), { email: 0, whatsapp: false, push: true, site: false });
  assert.equal(lectures, 1);
});


await test("Routeur du CRM, version, lecture et filtrage des données", async () => {
  const b = await banc();
  const api = async (role, action, options = {}) => {
    const { statut, texte } = await b.repondre({ fn: "crm", entetes: { authorization: "Bearer crm-banc-" + role }, corps: { action, ...options } });
    return { statut, ...JSON.parse(texte) };
  };
  const m = await b.ouvrir("whatsapp");
  assert.equal((await api("admin", "messages.envoyer", { id: m.id })).statut, 400);
  const lecture = await api("lecture", "messages.envois", { id: m.id, filtres: { page: 1, limite: 100 } });
  assert.equal(lecture.statut, 200);
  assert(!("mobile" in lecture.donnees.lignes[0]) && !("lien_whatsapp" in lecture.donnees.lignes[0]));
  const admin = await api("admin", "messages.envois", { id: m.id });
  assert(admin.donnees.lignes[0].lien_whatsapp);
  assert.equal((await api("lecture", "messages.valider", { id: m.id, version: m.version })).statut, 403);
  const msg = await b.valide("email");
  assert.equal((await api("admin", "messages.envoyer", { id: msg.id, version: msg.version })).statut, 202);
  assert.equal((await api("lecture", "canaux.etat")).donnees.reglages, null);
  const sansSchema = await creerBancCrm({ schemaLot: false });
  const retour = await sansSchema.repondre({ fn: "crm", entetes: { authorization: "Bearer crm-banc-admin" }, corps: { action: "canaux.etat" } });
  assert.deepEqual(JSON.parse(retour.texte).donnees, { schema: false });
});
await test("Interdictions de validation et de départ", async () => {
  const { valide, ouvrir, creer, appel, p, moteur, menu, t } = await banc();
  await refus(valide("whatsapp", { date_prevue: "2026-06-07" }));
  await refus(valide("push", { date_prevue: "2026-06-14" }));
  await refus(valide("push", { date_prevue: "2026-07-14" }));
  await refus(valide("push", { heure_prevue: "20:00" }));
  await refus(valide("push", { heure_prevue: "07:59" }));
  await refus(valide("push", { corps: "a".repeat(161) }), 400);
  await refus(valide("whatsapp", { corps: "{expediteur}" + "a".repeat(701) }), 400);
  await refus(valide("email", { titre: "Objet\nSuite" }), 400);
  await refus(valide("site"));
  await refus(ouvrir("email", { date_prevue: "2026-06-09" }));
  const m = await valide("whatsapp");
  moteur.suspendu = true;
  await refus(appel("messages.envoyer", m));
  moteur.suspendu = false;
  p.audience_figee_le = null;
  await refus(valide("whatsapp"), 409, "Arrêtez d'abord");
  menu.etat = "masque";
  await refus(valide("email"), 409, "menu du site");
  await refus(creer("email", { autre: 1 }), 400);
  assert(!t.crm_message_envois.length);
});
await test("Date passée, filtre borné, alerte de canal et statut terminal", async () => {
  const { appel, creer, courant, t } = await banc();
  const m = await creer("whatsapp");
  await refus(appel("messages.lister", null, {}, { du: jour, au: "2026-12-31" }), 400);
  for (const statut of ["annule","envoye","echec","en_cours","programme"]) {
    courant(m).statut = statut;
    const avant = t.crm_journal.length;
    for (const v of ["modifier","decaler","valider","envoyer"]) await refus(appel("messages." + v, m));
    if (!["programme","en_cours"].includes(statut)) await refus(appel("messages.annuler", m));
    assert.equal(t.crm_journal.length, avant);
  }
});
await test("Vérification du verrou à la vingt-sixième ligne", async () => {
  const b = await banc(26);
  b.resend = () => { if (b.envois.length === 24) b.moteur.email.ouvert = false; };
  const m = await b.valide("email");
  const bilan = await b.mode(m);
  assert.equal(bilan.envoyes, 25);
  assert.equal(bilan.arret, "verrou_ferme");
  assert.equal(bilan.restants, 1);
  b.p.statut = "terminee";
  await b.nuit();
  assert.equal(b.courant(m).statut, "envoye");
  assert.equal(b.t.crm_message_envois.filter(l => l.detail === "fin_promotion").length, 1);
});
await test("Aucune ligne envoyée si toutes sont incertaines", async () => {
  const b = await banc(1);
  const m = await b.valide("email");
  b.ctx.budget.restant = () => 0;
  await b.mode(m);
  b.t.crm_message_envois[0].statut = "en_cours";
  await b.mode(m);
  assert.equal(b.envois.length, 0);
  assert.equal(b.courant(m).erreur_code, "aucun_envoi");
  assert.equal(b.courant(m).bilan.a_verifier, 1);
});
await test("Arrêt Resend sur délai et refus après annulation d'annonce impossible", async () => {
  const b = await banc(1);
  b.resend = () => { throw Error("Délai fictif"); };
  await b.mode(await b.valide("email"));
  assert.equal(b.t.crm_message_envois[0].detail, "delai");
  const m = await b.ouvrir("push", { heure_prevue: "16:00" });
  b.push.db.annonces[0].statut = "envoyee";
  await refus(b.appel("messages.annuler", m), 409, "parti");
  assert.equal(b.courant(m).statut, "programme");
});
await test("Contrôle des 200 fiches par lot", async () => {
  const { ctx, deps, moteur } = await banc();
  moteur.email.sources = ["site"];
  const tailles = [];
  deps.odoo = async (modele, methode, args) => { tailles.push(args[0][0][2].length); return []; };
  for (let i = 3; i <= 401; i++) {
    const id = randomUUID();
    ctx.comptes.set(id, { id, odoo_id: i });
  }
  await C.joignabilite(ctx);
  assert.deepEqual(tailles, [200,200,1]);
});


await test("Colonnes des canaux et neuf réglages par défaut", async () => {
  const b = await banc();
  b.t.crm_reglages[0].moteur = {};
  const defaults = reglagesMoteurSchema.parse({});
  const c = await b.appel("canaux.enregistrer", null, { code: "email", libelle: "Courriel", couleur: "#0abcde", ordre: 18, actif: false });
  const e = await b.appel("canaux.etat");
  const lignes = await C.listerCanaux(b.stock);
  await refus(b.appel("canaux.lister"), 400);
  for (const liste of [e.canaux, lignes]) {
    const canal = liste.find(x => x.code === c.code);
    for (const k of ["id","version","libelle","ordre","actif","couleur"]) assert.equal(canal[k], c[k]);
    assert.equal(canal.mode, "automatique");
  }
  assert.equal(Object.keys(e.reglages).length, 9);
  for (const [k,v] of Object.entries(e.reglages)) assert.deepEqual(v, defaults[k]);
});
await test("Ouverture de l'e-mail contrôlée condition par condition", async () => {
  for (const cle of ["information","variable","reglage","secrets","pied"]) {
    const { moteur, deps, appel } = await banc();
    moteur.email.ouvert = false;
    if (cle === "information") moteur.information.information_envoyee_le = jour;
    if (cle === "reglage") moteur.email.expediteur = null;
    if (cle === "variable") deps.env.CONTEXT = "branch-deploy";
    if (cle === "pied") moteur.email.pied = null;
    if (cle === "secrets") delete deps.env.CRM_OPPOSITION_SECRET;
    await refus(appel("canaux.ouvrir", { version: 1 }), 409, "Conditions manquantes : " + cle);
  }
});
await test("Nouvelle tentative après un passage abandonné, refus d'une empreinte altérée par le moteur", async () => {
  const b = await banc();
  const m = await b.valide("email");
  b.t.crm_moteur_passages.push({ mode: "envoi", statut: "en_cours", debut: "2026-06-08T07:39:00Z" });
  assert((await b.appel("messages.envoyer", m)).demande);
  b.menu.produits[0].prix++;
  await refus(b.mode(m), 409, "contenu a changé");
  assert.equal(b.envois.length, 0);
  assert.equal(b.t.crm_message_envois.length, 0);
});
await test("Échec du lancement de l'annonce et doublon en cours", async () => {
  const b = await banc();
  const m = await b.valide("push");
  b.deps.push.lancer = async () => "indisponible";
  const ouvert = await b.appel("messages.envoyer", m);
  assert.equal(ouvert.statut, "en_cours");
  assert.equal(ouvert.reference_externe, b.push.db.annonces[0].id);
  assert.equal(b.push.db.annonces[0].statut, "en_file");
  const lances = [];
  const bilan = await traiterProgrammes({ stock: b.push, maintenant: () => new Date(jour + "T08:06:00Z"),
    lancer: async id => { lances.push(id); } });
  assert.equal(bilan.relances, 1);
  assert.deepEqual(lances, [ouvert.reference_externe]);
  await refus(b.ouvrir("push"), 409, "en_cours");
});
await test("Levée du report WhatsApp, contrôle de version et refus des mauvais gestes", async () => {
  const b = await banc(1);
  const m = await b.ouvrir("whatsapp");
  b.solliciter(b.comptes[0]);
  const ligne = async () => (await b.appel("messages.envois", m)).lignes[0];
  assert.equal((await ligne()).statut_effectif, "reporte");
  b.t.crm_activites.forEach(a => { a.realise_at = "2026-05-01T10:00:00Z"; });
  const l = await ligne();
  assert.equal(l.statut_effectif, "a_faire");
  await refus(marquer(b, m, { ...l, version: 3 }));
  await refus(b.appel("messages.marquer", m, { fait: true }), 400);
  const manuel = await b.valide("whatsapp_groupe");
  await refus(marquer(b, manuel, l), 400);
  assert.equal((await marquer(b, m, l)).statut, "envoye");
});
await test("Adresse et numéro absents des oppositions, même en texte libre", async () => {
  const b = await banc(1);
  const c = b.comptes[0];
  await b.appel("oppositions.creer", null, { compte_id: c.id, canal: "telephone", valeur: c.mobile, motif: c.mobile + " " + c.email });
  const r = await b.appel("oppositions.lister");
  assert(!JSON.stringify(r).includes(c.mobile));
  assert(!b.t.crm_oppositions[0].motif.includes(c.mobile));
  assert.equal(b.t.crm_oppositions[0].empreinte, empreinte("telephone", c.mobile));
});
for (const heure_prevue of ["10:00","16:00"]) await test("Annonce sans référence après panne " + heure_prevue, async () => {
  const b = await banc();
  const m = await b.valide("push", { heure_prevue });
  const modifier = b.stock.modifier;
  b.deps.push.lancer = async () => { throw Error("Injoignable"); };
  b.stock.modifier = async () => { throw Object.assign(Error("Panne"), { status: 503 }); };
  await refus(b.appel("messages.envoyer", m), 503);
  b.stock.modifier = modifier;
  assert.equal(b.courant(m).statut, "valide");
  assert.equal(b.courant(m).reference_externe, null);
  const a = b.push.db.annonces[0];
  assert.equal(a.statut, heure_prevue === "10:00" ? "en_file" : "programmee");
  for (const verbe of ["modifier","decaler"])
    await refus(b.appel("messages." + verbe, m, verbe === "modifier" ?
      { canal: "push", promotion_id: b.p.id, date_prevue: jour, corps: "Autre" } : { jours: 1 }), 409, "Une notification existe déjà");
  assert.equal((await b.appel("messages.annuler", m)).statut, "annule");
  assert.equal(a.statut, "annulee");
  await traiterProgrammes({ stock: b.push, maintenant: () => new Date(jour + (a.programme_pour ? "T14:06:00Z" : "T08:06:00Z")),
    lancer: async id => { b.lances.push(id); } });
  assert.equal(b.lances.length, 0);
});
for (const statut of ["annulee","erreur"]) await test("Annonce terminale " + statut, async () => {
  const b = await banc();
  const m = await b.ouvrir("push");
  const a = b.push.db.annonces[0];
  a.statut = statut;
  await refus(C.creerAnnonceCrm({ ...a, id: m.id, lien: a.url }, a.cips, b.ctx), 409);
  if (statut === "annulee") assert.equal((await b.appel("messages.annuler", m)).statut, "annule");
  else await refus(b.appel("messages.annuler", m), 409, "Déjà parti");
});
await test("Arrêt de la notification en file", async () => {
  const b = await banc();
  const m = await b.ouvrir("push");
  assert.equal((await b.appel("messages.annuler", m)).statut, "annule");
  assert.equal(b.push.db.annonces[0].statut, "annulee");
});
for (const cle of ["titre","corps","notes"]) await test("Adresse interdite dans " + cle, async () => {
  const b = await banc();
  const champ = { [cle]: "Réponse à contact@exemple.test" };
  await refus(b.creer("email", champ), 400, "N'écrivez pas");
  const m = await b.creer("email", { corps: "Retrouvez-nous sur @pharmacie" });
  await refus(b.appel("messages.modifier", m, { canal: "email", date_prevue: jour, ...champ }), 400, "N'écrivez pas");
  assert.equal((await b.appel("messages.lire", m)).message.corps, b.courant(m).corps);
  b.courant(m)[cle] = "[adresse masquée]";
  await refus(b.appel("messages.dupliquer", m, { date_prevue: jour }), 400, "N'écrivez pas");
});
await test("Adresse après substitution", async () => {
  const b = await banc();
  b.p.produits[0].nom = "contact@banc.test";
  for (const champ of ["titre","corps"]) {
    const m = await b.creer("email", { corps: "Offre", [champ]: "{produit}" });
    await refus(b.appel("messages.valider", m), 400, "N'écrivez pas");
  }
});
for (const cas of ["prix","menu","suspension","inactif"]) await test("Suivi WhatsApp sans lien " + cas, async () => {
  const b = await banc();
  const m = await b.ouvrir("whatsapp");
  const manuel = await b.valide("whatsapp_groupe");
  if (cas === "prix") b.menu.produits[0].prix++;
  if (cas === "menu") b.menu.etat = "masque";
  if (cas === "suspension") b.moteur.suspendu = true;
  if (cas === "inactif") for (const code of ["whatsapp","whatsapp_groupe"])
    b.t.crm_canaux.push({ code, actif: false });
  const { lignes, avis } = await b.appel("messages.envois", m);
  assert.match(avis, ["prix","menu"].includes(cas) ? /prix ou le menu/ : /Diffusion suspendue/);
  assert.equal(lignes.length, 2);
  for (const l of lignes) {
    assert.equal(l.statut_effectif, "a_faire");
    for (const k of ["mobile","texte","lien_whatsapp"]) assert(!(k in l));
  }
  await refus(b.appel("messages.marquer", manuel, { fait: true }), 409);
  await marquer(b, m, lignes[0]);
  await marquer(b, m, lignes[1], "echec");
  assert.equal(b.courant(m).statut, "envoye");
  assert.equal(b.courant(m).bilan.echecs, 1);
});
await test("Échec WhatsApp par fait faux sur une ligne", async () => {
  const b = await banc(1);
  const m = await b.ouvrir("whatsapp");
  const l = b.t.crm_message_envois[0];
  b.menu.etat = "masque";
  await b.appel("messages.marquer", m, { fait: false, envoi_id: l.id, version_envoi: l.version });
  assert.equal(b.courant(m).statut, "echec");
});
await test("Planning sans paniers avec le module de promotions", async () => {
  const b = await banc();
  delete b.deps.modules.promotions;
  b.p.audience_figee_le = null;
  b.p.audience = { taille: 20, departements: [], exclusions: {} };
  const m = await b.creer("push");
  await b.creer("whatsapp_groupe", { promotion_id: null, corps: "Information" });
  const { lignes } = await b.appel("messages.lister", null, {}, { du: jour, au: jour });
  assert.equal(lignes.length, 2);
  assert.equal(lignes.find(l => l.id === m.id).portee, null);
  assert.equal((await b.appel("messages.lire", m)).portee, null);
});
await test("Historique indisponible et erreur inattendue", async () => {
  const b = await banc();
  b.p.audience_figee_le = null;
  const m = await b.creer("whatsapp");
  for (const status of [503, 500]) {
    b.deps.modules.promotions.audiencePromotion = async () => { throw Object.assign(Error(), { status }); };
    if (status === 503) assert.equal((await b.appel("messages.lire", m)).portee, null);
    else await refus(b.appel("messages.lire", m), status);
  }
});
for (const figee of [false,true]) await test("Six promotions, quatre canaux, liste arrêtée " + figee, async () => {
  const b = await banc();
  let calculs = 0, actifs = 0, maximum = 0;
  b.deps.modules.promotions.audiencePromotion = async () => {
    calculs++;
    maximum = Math.max(maximum, ++actifs);
    await Promise.resolve();
    actifs--;
    return { cibles: b.t.crm_promotion_cibles.slice(0, 2), joignables: { email: 2, telephone: 2, whatsapp: 2, push: 2 } };
  };
  for (let i = 0; i < 6; i++) {
    const p = { ...b.p, id: randomUUID(), audience_figee_le: figee ? iso : null };
    b.t.crm_promotions.push(p);
    for (const c of b.t.crm_promotion_cibles.slice(0, 2)) b.t.crm_promotion_cibles.push({ ...c, promotion_id: p.id });
    for (const canal of ["push","email","telephone","whatsapp"])
      await b.creer(canal, { promotion_id: p.id, audience: "cibles", taille: canal === "email" ? 1 : 2 });
  }
  b.appels.length = 0;
  const { lignes } = await b.appel("messages.lister", null, {}, { du: jour, au: jour });
  assert.equal(lignes.length, 24);
  for (const l of lignes) assert.equal(l.portee.visees, l.taille);
  assert.equal(calculs, figee ? 0 : 6);
  assert.equal(b.appels.filter(a => a.url.includes("crm_promotion_cibles")).length, figee ? 6 : 0);
  assert(b.appels.length < 25);
  if (!figee) assert(maximum > 1 && maximum <= 5);
});
await test("Appels sans responsable attribués à la personne qui les lance, ou refus explicite",async()=>{
  const b=await banc();
  b.p.responsable_email=null;
  b.deps.modules.plans.assigner=(await import("../netlify/functions/_crm-plans.js")).assigner;
  for(const c of b.comptes) Object.assign(c,{commercial_email:null,commercial_odoo_email:null,departement:null});
  const m=await b.valide("telephone");
  await assert.rejects(b.appel("messages.envoyer",m,{},{},{u:{...b.u,email:"absent@exemple.test"}}),e=>e.status===409 && e.message==="Choisissez le responsable de la promotion.");
  b.t.crm_equipe.find(x=>x.email===b.u.email).capacite_jour=4;
  await b.appel("messages.envoyer",m);
  assert.deepEqual(b.t.crm_activites.map(a=>a.assigne_email),[b.u.email,b.u.email]);
});

await test("Capacité absente puis partielle", async () => {
  const b = await banc();
  const m = await b.valide("telephone");
  b.deps.modules.plans.assigner = () => "autre@exemple.test";
  await assert.rejects(b.appel("messages.envoyer", m), e => e.status === 409 && e.code === "sans_capacite");
  assert.equal(b.courant(m).statut, "valide");
  assert.equal(b.t.crm_activites.length, 0);
  b.deps.modules.plans.assigner = c => c.id === b.comptes[0].id ? b.p.responsable_email : "autre@exemple.test";
  const ouvert = await b.appel("messages.envoyer", m);
  assert.equal(ouvert.bilan.sans_capacite, 1);
  const fin = await b.appel("messages.annuler", ouvert);
  assert.equal(fin.bilan.sans_capacite, 1);
  assert.equal(fin.bilan.annulees, 1);
});
await test("Conflit de version du message", async () => {
  const b = await banc();
  const m = await b.creer("whatsapp");
  await assert.rejects(b.appel("messages.valider", { ...m, version: 2 }),
    { status: 409, message: "Conflit de version : rechargez l'enregistrement." });
});
await test("Le menu en ligne ne bloque pas F6", async () => {
  const b = await banc();
  b.p.audience_figee_le = null;
  const m = await b.creer("site");
  await b.nuit();
  assert.equal(b.courant(m).statut, "envoye");
  const p = await b.stock.figerAudience(b.p.id, b.p.version, b.t.crm_promotion_cibles.map(c => ({ ...c, score: 1 })), b.u, "promotions.cibler");
  assert(p.audience_figee_le);
});
await test("Médicament sans tarif, brouillon existant ou nouveau", async () => {
  const b = await banc();
  b.p.classe_contenu = "medicament";
  const champs = { titre: "", corps: "" };
  const m = await b.creer("email", champs);
  Object.assign(b.p, { type: "mise_en_avant", menu_cle: null });
  await refus(b.creer("email", champs), 400, "Ce médicament n'a pas de prix de menu");
  for (const verbe of ["apercu","valider"]) await refus(b.appel("messages." + verbe, m), 400, "Ce médicament n'a pas de prix de menu");
});
await test("Lien du médicament imposé même pour un ancien brouillon", async () => {
  const b = await banc();
  b.p.classe_contenu = "medicament";
  b.p.menu_cle = b.menu.cle = "promo_123";
  const m = await b.creer("email", { titre: "", corps: "" });
  b.courant(m).lien = "/?menu=promo_123";
  const a = await b.appel("messages.apercu", m);
  assert.equal(a.lien, "/?cip=2990099");
  assert(a.corps.includes(a.lien));
  assert.match(a.corps,/12,00 € HT/);
  assert.doesNotMatch(a.corps, /promo/i);
  await b.appel("messages.valider", m, { attestation_nom: "Pharmacien fictif" });
});
await test("Réservation avant chaque appel Resend et lecture pendant le dernier", async () => {
  const b = await banc(3);
  const m = await b.valide("email");
  const prises = [], lectures = [];
  b.resend = async () => {
    const e = empreinte("email", b.envois.at(-1).body.to[0]);
    prises.push(b.t.crm_message_envois.find(l => l.empreinte === e)?.statut);
    lectures.push((await b.appel("messages.lire", m)).message.statut);
    return { ok: true };
  };
  assert.equal((await b.mode(m)).envoyes, 3);
  assert.deepEqual(prises, Array(3).fill("en_cours"));
  assert.deepEqual(lectures, Array(3).fill("en_cours"));
  assert.equal(b.courant(m).statut, "envoye");
});
await test("Réservation perdue sur une seule adresse", async () => {
  const b = await banc(3);
  const m = await b.valide("email");
  const modifier = b.stock.modifier;
  const cible = b.comptes[1];
  b.stock.modifier = async (table, id, v, champs, ...args) => {
    if (table === "message_envois" && champs.statut === "en_cours" &&
        b.t.crm_message_envois.find(l => l.id === id).compte_id === cible.id)
      throw Object.assign(Error("Conflit"), { status: 409 });
    return modifier(table, id, v, champs, ...args);
  };
  assert.equal((await b.mode(m)).restants, 1);
  assert.deepEqual(b.envois.map(e => e.body.to[0]).sort(), b.comptes.filter(c => c !== cible).map(c => c.email).sort());
});
await test("Deux clics simultanés, un lancement", async () => {
  const b = await banc();
  const m = await b.valide("email");
  const r = await Promise.allSettled([b.appel("messages.envoyer", m), b.appel("messages.envoyer", m)]);
  assert.equal(r.filter(x => x.value?.demande).length, 1);
  assert.equal(r.filter(x => x.reason?.status === 409).length, 1);
  assert.equal(b.appels.filter(a => a.url.includes("crm-moteur-background")).length, 1);
  await b.mode(m);
  assert.equal(b.envois.length, 2);
});
for (const canal of ["push","email","whatsapp","telephone","visite"]) await test("Cible exclue avant F8 ou F9 " + canal, async () => {
  const b = await banc(3);
  b.t.crm_promotion_cibles[0].statut = "exclue";
  b.t.crm_promotion_cibles[1].temoin = true;
  const m = await b.valide(canal, { audience: "cibles" });
  const soumises = [];
  for (const nom of ["ouvrirEnvois","ouvrirActivites"]) {
    const ouvrir = b.stock[nom];
    b.stock[nom] = (...args) => {
      soumises.push(...args[2].map(l => l.compte_id));
      return ouvrir(...args);
    };
  }
  await b.appel("messages.envoyer", m);
  if (canal === "email") await b.mode(m);
  if (canal === "push") assert.deepEqual(b.push.db.annonces[0].cips, [b.comptes[2].cip]);
  else assert.deepEqual(soumises, [b.comptes[2].id]);
});
for (const cas of ["numéro","verrou","fenêtre","plafond"]) await test("Départ interdit après validation " + cas, async () => {
  const b = await banc();
  const m = await b.valide(cas === "numéro" ? "whatsapp" : "email");
  if (cas === "numéro") b.moteur.whatsapp.numero_emetteur = null;
  if (cas === "verrou") b.moteur.email.ouvert = false;
  if (cas === "fenêtre") b.ctx.maintenant = () => new Date(jour + "T19:00:00Z");
  if (cas === "plafond") {
    b.moteur.pression.email_jour = 1;
    await b.mode(await b.valide("email"));
  }
  await refus(b.appel("messages.envoyer", m), 409, cas === "fenêtre" ? "Hors fenêtre" : cas === "plafond" ? "Plafond" : "Diffusion indisponible");
  assert.equal(b.courant(m).statut, "valide");
  assert(!b.appels.some(a => a.url.includes("crm-moteur-background")));
  assert(!b.t.crm_message_envois.some(l => l.message_id === m.id));
});
await test("Première validation et planification", async () => {
  const b = await banc();
  b.p.statut = "brouillon";
  await b.valide("whatsapp");
  assert.equal((await b.stock.lire("promotions", b.p.id)).statut, "planifiee");
});
for (const canal of ["email","whatsapp","push"]) await test("Taille de la sélection " + canal, async () => {
  const b = await banc(4);
  const m = await b.valide(canal, { taille: 2, audience: "cibles" });
  await b.appel("messages.envoyer", m);
  if (canal === "email") await b.mode(m);
  if (canal === "push") assert.deepEqual(b.push.db.annonces[0].cips, b.comptes.slice(0, 2).map(c => c.cip));
  else assert.deepEqual(b.t.crm_message_envois.map(l => l.compte_id), b.comptes.slice(0, 2).map(c => c.id));
});
await test("Bilan cumulé et bilan du passage", async () => {
  const b = await banc(3);
  const m = await b.valide("email");
  for (const n of [1,2]) {
    b.moteur.pression.email_jour = n;
    const bilan = await b.mode(m);
    assert.equal(bilan.envoyes, 1);
    assert.equal(bilan.arret, "plafond_jour");
    assert.equal(b.courant(m).bilan.envoyes, n);
  }
});
await test("Ponctuation autour du lien", async () => {
  const b = await banc();
  const m = await b.creer("email", { corps: "Commandez sur {lien}. Merci ({lien})" });
  const { document } = await b.appel("messages.apercu", m);
  const lien = "https://commandes-elixir.netlify.app/?menu=test";
  const ancre = '<a href="' + lien + '">' + lien + '</a>';
  assert(document.includes("Commandez sur " + ancre + ". Merci (" + ancre + ")"));
});
for (const figee of [false,true]) await test("Les deux premières sans mobile, liste arrêtée " + figee, async () => {
  const b = await banc(4);
  for (const i of [0,1]) {
    b.comptes[i].mobile = b.comptes[i].telephone = null;
    b.t.crm_scores[i].joignable.whatsapp = false;
  }
  if (!figee) {
    b.p.audience_figee_le = null;
    b.deps.modules.promotions.audiencePromotion = async () => ({
      cibles: [...b.t.crm_promotion_cibles].reverse(), joignables: { whatsapp: 2 },
    });
  }
  const m = await b.creer("whatsapp", { taille: 2 });
  assert.deepEqual((await b.appel("messages.lire", m)).portee, { visees: 2, joignables: 0 });
  if (figee) {
    await b.appel("messages.envoyer", await b.appel("messages.valider", m));
    assert.equal(b.t.crm_message_envois.length, 0);
  }
});
await test("Pression d'un seul e-mail à deux adresses", async () => {
  const b = await banc(1);
  const compte_id = b.comptes[0].id;
  b.t.crm_contacts.push({ id: randomUUID(), actif: true, principal: true, compte_id, email: "contact@banc.test" });
  assert.equal((await b.mode(await b.valide("email"))).envoyes, 2);
  assert.equal((await C.pression({ stock: b.stock, comptes: [compte_id], du: jour, au: jour })).get(compte_id), 1);
});
for (const canal of ["email","whatsapp"]) await test("Arrêt administratif après changement de prix " + canal, async () => {
  const b = await banc(3);
  const m = await b.valide(canal);
  if (canal === "email") {
    b.moteur.pression.email_jour = 1;
    await b.mode(m);
  } else {
    const ouvert = await b.appel("messages.envoyer", m);
    await marquer(b, ouvert, b.t.crm_message_envois[0]);
  }
  b.menu.produits[0].prix++;
  if (canal === "email") await refus(b.appel("messages.envoyer", b.courant(m)), 409, "dupliquez le message");
  assert.match((await b.appel("messages.envois", m)).avis, /prix/);
  const fin = await b.appel("messages.annuler", b.courant(m));
  assert.equal(fin.statut, "envoye");
  assert.equal(fin.bilan.envoyes, 1);
  assert.equal(fin.bilan.echecs, 2);
  assert.equal(b.t.crm_message_envois.filter(l => l.statut === "echec" && l.detail === "arrete").length, 2);
});
await test("Toutes avec témoins exige une liste arrêtée et exclut témoins et non-cibles", async () => {
  const b = await banc(4);
  b.p.temoin_pct = 25;
  b.p.audience_figee_le = null;
  const m = await b.creer("email", { audience: "toutes" });
  await refus(b.appel("messages.valider", m), 409, "Arrêtez d'abord");
  await b.valide("whatsapp_groupe");
  b.p.audience_figee_le = iso;
  b.t.crm_promotion_cibles[0].temoin = true;
  b.t.crm_promotion_cibles[1].statut = "exclue";
  b.t.crm_promotion_cibles.pop();
  assert.equal((await b.appel("messages.lire", m)).portee.visees, 1);
  await b.mode(await b.appel("messages.valider", m));
  assert.deepEqual(b.envois.map(e => e.body.to[0]), [b.comptes[2].email]);
});
await test("Aucune activité au plafond de pression", async () => {
  const b = await banc(1);
  b.solliciter(b.comptes[0]);
  const m = await b.valide("telephone");
  await refus(b.appel("messages.envoyer", m), 409, "Aucune cible");
  assert.equal(b.courant(m).statut, "valide");
});
async function interrompreApresEnvoi(b, m) {
  const modifier = b.stock.modifier;
  b.stock.modifier = async (...args) => {
    if (args[0] === "message_envois" && args[3].statut === "envoye") throw Object.assign(Error(), { status: 503 });
    return modifier(...args);
  };
  await refus(b.mode(m), 503);
  b.stock.modifier = modifier;
}
await test("Lecture après abandon du passage puis reprise sans renvoi", async () => {
  const b = await banc(1);
  const m = await b.valide("email");
  await interrompreApresEnvoi(b, m);
  b.t.crm_moteur_passages.push({ mode: "envoi", statut: "en_cours", debut: jour + "T07:39:00Z" });
  assert.equal((await b.appel("messages.lire", m)).message.statut, "en_cours");
  await b.mode(m);
  assert.equal(b.envois.length, 1);
  assert.equal(b.courant(m).bilan.a_verifier, 1);
  assert.equal(b.courant(m).statut, "echec");
});
await test("Arrêt en plein envoi, la réservation reste en vol", async () => {
  const b = await banc(3);
  const m = await b.valide("email");
  b.t.crm_moteur_passages.push({ mode: "envoi", statut: "en_cours", debut: iso });
  let arret;
  b.resend = async () => {
    arret = await b.appel("messages.annuler", b.courant(m));
    return { ok: true };
  };
  await b.mode(m);
  assert.equal(arret.statut, "en_cours");
  assert.equal(b.envois.length, 1);
  assert.equal(b.courant(m).statut, "envoye");
  assert.equal(b.courant(m).bilan.echecs, 2);
});
await test("Nuit pendant la prise puis après abandon", async () => {
  const b = await banc(1);
  const m = await b.valide("email");
  b.t.crm_moteur_passages.push({ mode: "envoi", statut: "en_cours", debut: iso });
  await interrompreApresEnvoi(b, m);
  assert.equal((await b.nuit()).constates, 0);
  b.t.crm_moteur_passages[0].debut = jour + "T07:39:00Z";
  assert.equal((await b.nuit()).constates, 1);
  assert.equal(b.courant(m).bilan.a_verifier, 1);
});
console.log("Canaux", { ok, ko }); process.exit(ko ? 1 : 0);
