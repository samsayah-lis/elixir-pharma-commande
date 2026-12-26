import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { createHash, randomUUID } from "node:crypto";
import { creerBancCrm } from "./banc/crm-banc.mjs";
import { stockMemoire } from "./push-stock-memoire.mjs";
import { creerStockCrm } from "../netlify/functions/_crm-stock.js";
import { jourIndex, dateDe } from "../netlify/functions/_crm-ml.js";
import { traiter as traiterCanaux } from "../netlify/functions/_crm-canaux.js";
import * as contenusLivres from "../netlify/functions/_crm-contenus.js";
import { classerProduit, menusDuSite, traiter, audiencePromotion, mesurerPromotions } from "../netlify/functions/_crm-promotions.js";

let ok = 0, ko = 0;
async function test(nom, f) {
  try { await f(); console.log("OK", nom); ok++; }
  catch (e) { console.error("KO", nom, e); ko++; }
}
const date = "2027-03-10", instant = date + "T12:00:00Z";
const jour = n => dateDe(jourIndex(date) + n);
const adresse = "responsable@exemple.test";
const produit = id => ({ id, cip: "29900" + String(id).padStart(2, "0"), nom: "Produit fictif " + id });
const offre = { nom: "Sélection", type: "offre_prix", menu_cle: "promo_1", produits: [produit(1)],
  debut: date, fin: jour(9), canaux: ["push", "telephone"], responsable_email: adresse, notes: "2 pour 1 @ comptoir",
  audience: { taille: 20, exclusions: { plan_perdue: true, plan_decrochage: true, refus_recent: true, inscrites: true },
    inclure_acheteuses: false, departements: [] } };
const mise = { ...offre, type: "mise_en_avant", menu_cle: null };
const texte = { titre: "Découverte", corps: "Votre sélection" };
const ligne = canal => ({ canal, audience: "cibles", taille: null, heure: "10:00", decalage: 1 });
const contenus = {
  MODELES_PLANNING: [{ code: "lancement", lignes: ["telephone", "push", "email"].map(ligne) }],
  TEXTES_CANAUX: Object.fromEntries(["telephone", "push", "email"].map(c => [c,
    { offre_prix: texte, mise_en_avant: texte, medicament: { titre: "Tarif", corps: "Disponibilité" } }])),
  promotionsSuggerees: (candidats, { date }) => candidats.slice(0, 3).map(({ produit: { id } }) => ({
    promotion: { ...mise, produits: [produit(id)] },
    messages: [{ ...ligne("telephone"), ...texte, date_prevue: date }],
  })),
};

function ajouterMedicament(t) {
  const menus = JSON.parse(t.ec_config[0].value);
  menus[0].products.push({ cip: produit(2).cip, nom: produit(2).nom, pn: 12 });
  t.ec_config[0].value = JSON.stringify(menus);
}

async function banc() {
  const { tables: t, deps, utilisateurs } = await creerBancCrm({ date: instant });
  const catalogue = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i + 1, { ...produit(i + 1), tva: i === 1 ? 10 : 20 }]));
  const paniers = {}, oppositions = new Set(), refusEmail = new Set();
  const id = i => t.crm_comptes[i - 1].id;
  for (let i = 1; i <= 60; i++) {
    Object.assign(t.crm_comptes[i - 1], { odoo_id: i, departement: "75", telephone: "+33600000001" });
    paniers[i] = Array.from({ length: 61 - i }, (_, j) => j + 3);
    t.crm_scores.push({ compte_id: id(i), joignable: { email: 2, whatsapp: true, push: false }, etape_vie: "reguliere" });
  }
  deps.modules = { contenus,
    series: { creerSeriesCrm: () => ({
      lireProduits: async () => catalogue, lirePaniers: async () => ({ maj: instant, paniers }),
      lireModele: async () => ({ empreinte: "abc", parametres: { proches: { 1: [[99, 0.8]] } } }),
    }) },
    canaux: {
      opposes: async ({ canal }) => ({ comptes: canal === "email" ? new Set([...oppositions, ...refusEmail]) : oppositions, empreintes: new Set() }),
      etatCanaux: async () => ({ canaux: ["telephone", "push", "email"].map(code => ({ code, pret: code !== "email" })) }),
    },
    scores: { indiceMarche: () => 1.2 },
  };
  deps.push.stock = stockMemoire({ annonces: [] });
  deps.odoo = () => assert.fail("Lecture interdite");
  const stock = creerStockCrm(deps), u = utilisateurs.admin;
  const req = { stock, deps, maintenant: deps.maintenant, u, event: {}, ressource: "promotions" };
  async function appel(verbe, p, donnees, filtres, event = {}) {
    const b = { action: "promotions." + verbe, id: p?.id, version: p?.version, donnees, filtres };
    const reponse = await traiter({ ...req, b, verbe, event });
    assert.doesNotMatch(JSON.stringify(reponse, (cle, v) => cle === "responsable_email" ? null : v),
      /[^\s"]+@[^\s"]+\.[^\s"]+|\+336000000\d\d/);
    return reponse.donnees;
  }
  const creer = (data = offre) => appel("creer", null, data);
  return { t, req, stock, deps, id, paniers, oppositions, refusEmail, appel, creer };
}

await test("TVA, y compris inconnue", () => {
  for (const tva of [5.5, 20]) assert.equal(classerProduit({ tva }), "hors_medicament");
  for (const tva of [2.1, 10, null, undefined]) assert.equal(classerProduit({ tva }), "medicament");
});

await test("Création et modification strictes, prix absent, classement côté serveur", async () => {
  const { t, creer, appel } = await banc();
  const p = await creer();
  assert.equal(p.classe_contenu, "hors_medicament");
  assert.equal(t.crm_promotions[0].responsable_email, adresse);
  assert.doesNotMatch(JSON.stringify(t.crm_promotions[0].produits), /prix|pn/);
  const medicament = { ...offre, produits: [produit(1), produit(2)] };
  for (const d of [{ ...offre, prix: 10 }, { ...offre, menu_cle: undefined }, { ...offre, produits: [produit(2)] },
    { ...offre, produits: [] }, { ...mise, produits: Array(31).fill(produit(1)) },
    { ...offre, produits: [{ ...produit(1), prix: 10 }] }, { ...offre, audience: { ...offre.audience, inconnu: 1 } },
    { ...medicament, notes: "Une PROMO" }, { ...medicament, nom: "Promotion" }]) {
    await assert.rejects(creer(d), { status: 400 });
    await assert.rejects(appel("modifier", p, d), { status: 400 });
  }
  await assert.rejects(creer({ ...mise, fin: jour(-1) }), { status: 400, message: /fin précède le début/ });
  await assert.rejects(creer({ ...mise, produits: [{ ...produit(1), cip: produit(2).cip }] }), { status: 400 });
  ajouterMedicament(t);
  await assert.rejects(creer({ ...medicament, notes: "Une PROMO" }), { status: 400, message: /texte/ });
  const modifiee = await appel("modifier", p, medicament);
  assert.equal(modifiee.classe_contenu, "medicament");
  assert.equal(modifiee.menu_cle, offre.menu_cle);
  const { messages } = await appel("proposer", modifiee, { modele: "lancement" });
  assert.ok(messages.every(m => m.titre === "Tarif"));
});

await test("Parité des cinq états avec evaluerMenu et lecture JSON unique", async () => {
  const { t, req, stock, creer, appel } = await banc();
  const source = await readFile(new URL("../netlify/functions/_accueil-vedettes.js", import.meta.url), "utf8");
  const evaluerMenu = runInNewContext([source.match(/export const jourValide = .*\nconst jour10 = .*/)[0],
    source.match(/export function evaluerMenu\([\s\S]*?\n\}/)[0], "evaluerMenu"].join("\n").replaceAll("export ", ""));
  const base = { name: "Sélection", active: true, products: [{ name: "Produit fictif 1", cip: "2990001", pn: "9,50" }] };
  const promos = [{}, { active: false }, { endDate: jour(-1) }, { products: [{ pn: 0 }] }, { endDate: date }].map((x, i) => ({ ...base, id: i + 1, ...x }));
  const hiddenTabs = ["promo_5", "promo_6"];
  t.ec_config[0].value = JSON.stringify(promos);
  t.ec_config[1].value = JSON.stringify({ hiddenTabs });
  const p = await creer();
  let lectures = 0;
  const lire = stock.configSite;
  stock.configSite = cles => { lectures++; return lire(cles); };
  const menus = await menusDuSite(req);
  assert.equal(menus.length, 6);
  assert.deepEqual(menus[0], { cle: "promo_1", nom: "Sélection", etat: "en_ligne", fin: null,
    produits: [{ nom: "Produit fictif 1", cip: "2990001", prix: 9.5 }] });
  for (const m of menus) {
    const ref = evaluerMenu(m.cle.slice(6), { promos, menus: { caches: new Set(hiddenTabs) } }, date);
    assert.equal(m.etat, ({ menu_inactif: "masque", menu_masque: "masque", introuvable: "introuvable",
      menu_echu: "echu", menu_vide: "vide" })[ref.raisons[0]] ?? "en_ligne");
    assert.equal(m.fin, ref.finMenu);
  }
  assert.equal(lectures, 1);
  assert.deepEqual((await appel("menus")).menus, menus);
  assert.equal(lectures, 2);
  assert.deepEqual((await appel("lire", p)).menu, menus[0]);
  assert.equal(lectures, 3);
});

await test("Écarts, remplacement, pression à 30 jours et autres listes arrêtées", async () => {
  const { t, creer, appel, id, paniers, oppositions } = await banc();
  paniers[1].push(1);
  paniers[40].push(1);
  const p = await creer();
  for (const [i, motif] of [[2, "perdue"], [3, "decrochage"], [4, "essai"]])
    t.crm_plan_inscriptions.push({ compte_id: id(i), motif, plan: "reconquete", statut: i === 4 ? "sorti" : "en_cours",
      sortie: i === 4 ? jour(-10) : null, motif_sortie: i === 4 ? "refus" : null });
  t.crm_scores[4].etape_vie = "inscrite";
  t.crm_scores[58].exclusion = "bloquee";
  oppositions.add(id(60));
  for (const age of [2, 30, 31]) {
    const autre = await creer();
    t.crm_promotions.find(x => x.id === autre.id).audience_figee_le = jour(-age) + "T10:00:00Z";
    for (const i of [6, 7, 8, 9, 10]) {
      if (i === 7 && age !== 30 || i === 8 && age !== 31) continue;
      t.crm_promotion_cibles.push({ promotion_id: autre.id, compte_id: id(i), rang: i,
        temoin: i === 9, statut: i === 10 ? "exclue" : "ciblee", exclusion: i === 10 ? "acheteuse" : null });
    }
  }
  const a = await appel("audience", p);
  assert.equal(a.classement, "panier");
  assert.equal(a.total, 26);
  assert.equal(a.temoins, 0);
  assert.equal(a.ciblees, 20);
  assert.deepEqual(a.ecartees, { acheteuse: 1, plan_perdue: 1, plan_decrochage: 1, refus_recent: 1, inscrite: 1, pression: 1 });
  assert.equal(a.deja_visees_30j, 1);
  assert.equal(a.apercu[0].compte_id, id(7));
  assert.equal(a.apercu.at(-1).compte_id, id(26));
  assert.deepEqual(a.joignables, { whatsapp: 20, email: 20, push: 0, telephone: 20 });
  const figee = await appel("cibler", p, { temoin_pct: 0 });
  assert.equal(figee.statut, "planifiee");
  assert.equal(t.crm_promotion_cibles.filter(c => c.promotion_id === p.id).length, 26);
  const apres = await appel("audience", figee);
  assert.equal(apres.classement, "figee");
  assert.equal(apres.total, a.total);
  assert.equal(apres.deja_visees_30j, 1);
  assert.deepEqual(apres.apercu, a.apercu);
  assert.deepEqual(apres.ecartees, a.ecartees);
});

await test("Affinité brute, empreinte, témoins déterministes par bloc, F6 et gardes", async () => {
  const { req, t, creer, appel, id, paniers } = await banc();
  const p = await creer();
  paniers[60].push(99);
  t.crm_modeles.push({ nom: "affinite", actif: true, fiable: true, empreinte: "autre" });
  assert.equal((await appel("audience", p)).classement, "panier");
  t.crm_modeles[0].empreinte = "abc";
  const a = await appel("audience", p);
  assert.equal(a.classement, "affinite");
  assert.equal(a.apercu[0].compte_id, id(60));
  assert.equal(a.apercu[0].score, 0.8);
  const choix = { temoin_pct: 20 };
  const { cibles } = await audiencePromotion({ ...p, ...choix }, req);
  const empreinte = c => createHash("sha256").update(p.id + "|" + c.compte_id).digest("hex");
  for (let i = 0; i < 20; i += 5) {
    const bloc = cibles.slice(i, i + 5);
    assert.deepEqual(bloc.filter(c => c.temoin).map(empreinte), [bloc.map(empreinte).sort()[0]]);
  }
  await assert.rejects(appel("cibler", p, choix, null, { headers: { host: "test--commandes-elixir.netlify.app" } }), { status: 409 });
  assert.equal(t.crm_promotion_cibles.length, 0);
  const figee = await appel("cibler", p, choix);
  assert.equal(figee.temoin_pct, 20);
  assert.equal((await appel("audience", figee)).classement, "figee");
  assert.deepEqual(t.crm_promotion_cibles.map(c => c.temoin), cibles.map(c => c.temoin));
  // Un canal de groupe (menu du site) ne fige pas la liste ; un canal individuel validé, si (F6).
  t.crm_messages.push({ promotion_id: p.id, statut: "envoye", canal: "site" });
  const refaite = await appel("cibler", figee, choix);
  t.crm_messages.push({ promotion_id: p.id, statut: "valide", canal: "email" });
  await assert.rejects(appel("cibler", refaite, choix), { status: 409 });
});

await test("Produits, candidats et trois suggestions", async () => {
  const { appel, t } = await banc();
  await assert.rejects(appel("produits", null, null, { recherche: "ab" }), { status: 400 });
  const { produits } = await appel("produits", null, null, { recherche: "produit" });
  assert.equal(produits.length, 30);
  assert.equal(produits[0].prix, 10);
  assert.deepEqual(produits[1], { ...produit(2), classe: "medicament", prix: null });
  const menus = JSON.parse(t.ec_config[0].value);
  t.ec_config[0].value = JSON.stringify([...menus, { ...menus[0], id: 2, products: [{ ...menus[0].products[0], pn: 12 }] }]);
  assert.equal((await appel("produits", null, null, { recherche: "2990001" })).produits[0].prix, null);
  const { candidats } = await appel("candidats");
  assert.ok(candidats.length >= 3 && candidats.every(c => c.produit.classe === "hors_medicament"));
  assert.equal((await appel("suggerer")).promotions.length, 3);
  assert.equal(t.crm_messages.length, 3);
  assert.ok([...t.crm_messages, ...t.crm_promotions].every(x => x.statut === "brouillon"));
});

await test("Planning prêt, liste, décalage, duplication et archivage", async () => {
  const { appel, creer, t } = await banc();
  const p = await creer();
  const { messages } = await appel("proposer", p, { modele: "lancement" });
  assert.deepEqual(messages.map(x => x.canal), ["telephone", "push"]);
  assert.ok(messages.every(m => m.statut === "brouillon" && m.date_prevue === jour(1)));
  assert.equal((await appel("lister")).lignes[0].messages.a_valider, 2);
  const decal = await appel("decaler", p, { jours: 3 });
  assert.equal(decal.fin, jour(12));
  assert.equal(t.crm_messages[0].date_prevue, jour(4));
  const copie = await appel("dupliquer", decal, { debut: jour(15) });
  assert.equal(copie.promotion.statut, "brouillon");
  assert.ok(copie.messages.every(m => m.statut === "brouillon" && m.date_prevue === jour(16)));
  assert.equal((await appel("archiver", copie.promotion)).statut, "archivee");
  assert.ok(t.crm_messages.slice(2).every(m => m.statut === "annule"));
  t.crm_messages[0].statut = "envoye";
  await assert.rejects(appel("archiver", decal), { status: 409, message: /déjà parti/ });
});

await test("Nuit, fin, annonce annulée, message en cours préservé", async () => {
  const { t, req, stock, deps, creer, appel } = await banc();
  const p = await creer();
  const figee = await appel("cibler", p, { temoin_pct: 0 });
  const ctx = { ...req, aujourdhui: date, date: jour(-1) };
  assert.equal((await mesurerPromotions(ctx)).statuts, 1);
  assert.equal(t.crm_promotions[0].statut, "en_cours");
  const reference = figee.id;
  deps.push.stock = stockMemoire({ annonces: [{ id: reference, statut: "programmee" }] });
  for (const statut of ["brouillon", "valide", "programme", "en_cours"]) {
    await stock.creer("messages", { promotion_id: p.id, statut, date_prevue: date,
      valide_le: instant, valide_par: adresse, canal: statut === "programme" ? "push" : "telephone",
      reference_externe: statut === "programme" ? reference : null }, req.u);
  }
  assert.equal((await mesurerPromotions({ ...ctx, aujourdhui: p.fin })).statuts, 0);
  assert.equal((await mesurerPromotions({ ...ctx, aujourdhui: jour(10), date: p.fin })).statuts, 1);
  assert.equal(t.crm_promotions[0].statut, "terminee");
  assert.deepEqual(t.crm_messages.map(m => m.statut), ["annule", "annule", "annule", "en_cours"]);
  assert.equal((await deps.push.stock.annonces.lire(reference)).statut, "annulee");
  assert.equal((await appel("lire", p)).messages[1].valide_par, null);
});

async function experience(temoins, nb, avant = 0) {
  const { t, req, creer, id, stock, appel } = await banc();
  const p = await creer();
  const cibles = Array.from({ length: 20 + temoins }, (_, i) => ({
    compte_id: id(i + 1), rang: i + 1, statut: "ciblee", temoin: i >= 20, score: 1, exclusion: null,
  }));
  await stock.figerAudience(p.id, p.version, cibles, req.u, "promotions.cibler");
  const lignes = [];
  const achat = (j, i, montant) => lignes.push([j, i, 1, 1, montant]);
  const debut = jourIndex(p.debut), fin = jourIndex(p.fin);
  for (let i = 1; i <= nb; i++) achat(i === 1 ? debut : fin, i, i === 1 ? 10000 : 10);
  achat(jourIndex("2026-10-10"), 1, 30);
  if (avant) achat(debut - 10, 2, avant);
  achat(fin + 1, 1, 20);
  achat(fin + 30, 2, 30);
  achat(fin + 31, 2, 50);
  achat(fin, 60, 12);
  const contexte = {
    ...req, parOdoo: new Map(t.crm_comptes.map(c => [c.odoo_id, c.id])),
    seriesParCompte: new Map([[id(1), []]]),
    lireLignes: async ({ depuis, jusqua, produits }) => lignes.filter(l => l[0] >= jourIndex(depuis) &&
      l[0] <= jourIndex(jusqua) && (!produits || produits.includes(l[2]))),
  };
  const nuit = n => mesurerPromotions({ ...contexte, aujourdhui: jour(10 + n), date: jour(9 + n) });
  const lire = () => appel("mesure", p);
  return { nuit, lire, t, contexte, id };
}

await test("F7, Wilson, écrêtage, fenêtres de six mois et trente jours, bilan immuable", async () => {
  const { nuit, lire, t } = await experience(20, 20, 4000);
  assert.equal((await nuit(6)).mesurees, 0);
  assert.equal((await nuit(7)).provisoires, 1);
  const { etat, mesure: m, phrases } = await lire();
  assert.equal(etat, "provisoire");
  assert.equal(m.ecart.conclusion, "concluant");
  assert.ok(m.ecart.bas > 0.8 && m.ecart.bas < 0.9 && m.ecart.haut === 1);
  assert.equal(m.ca.difference, 10);
  assert.equal(m.ensemble.population, "ciblees");
  assert.equal(m.ensemble.ca_avant, 4000);
  assert.equal(m.ensemble.ca_pendant, 10190);
  assert.equal(m.ensemble.nouvelles_acheteuses, 18);
  assert.equal(m.ensemble.ca_apres, null);
  assert.ok(t.crm_promotion_cibles.every(c => c.ca_apres === null));
  assert.deepEqual(m.non_ciblees, { acheteuses_pendant: 1, ca_pendant: 12 });
  assert.match(phrases.join(" "), /8\s491,67\s€/);
  assert.ok(phrases.includes("Les témoins ont vu les canaux de groupe (menu du site, groupe WhatsApp, dépliant)."));
  assert.doesNotMatch(phrases.join(" "), /ensuite|gain/i);
  assert.equal((await nuit(29)).mesurees, 0);
  assert.equal((await nuit(30)).definitives, 1);
  const bilan = await lire();
  assert.equal(bilan.etat, "definitive");
  assert.equal(bilan.mesure.ensemble.ca_apres, 50);
  assert.equal(t.crm_promotion_cibles[0].ca_apres, 20);
  assert.equal(t.crm_promotion_cibles[1].ca_apres, 30);
  assert.ok(bilan.phrases.includes("Les achats ont ensuite baissé."));
  assert.ok(bilan.phrases.includes("18 nouvelles acheteuses parmi les 20 ciblées."));
  assert.equal((await nuit(31)).mesurees, 0);
  assert.deepEqual(await lire(), bilan);
});

for (const [temoins, conclusion] of [[20, "non_concluant"], [19, "indicatif"], [0, null]]) {
  await test("Mesure " + (conclusion ?? "sans témoin"), async () => {
    const { nuit, lire } = await experience(temoins, 20 + temoins);
    await nuit(30);
    const { mesure, phrases, effet_moyen } = await lire();
    assert.equal(mesure.ensemble.acheteuses_pendant, 20);
    assert.equal(mesure.ensemble.ca_pendant, 10190);
    assert.equal(mesure.acheteuses.temoins, temoins);
    assert.ok(phrases.includes("Les achats se sont ensuite maintenus."));
    if (temoins) {
      assert.equal(mesure.ecart.conclusion, conclusion);
      assert.equal(effet_moyen.conclusion, conclusion);
      assert.ok(mesure.ecart.bas < 0 && mesure.ecart.haut > 0);
      assert.match(phrases.join(" "), /témoins ont vu/);
    } else {
      assert.equal(mesure.ecart, null);
      assert.match(phrases.join(" "), /Évolution avant \/ pendant/);
      assert.doesNotMatch(phrases.join(" "), /gain|témoins/i);
    }
  });
}

await test("Taux naturel rejoué hors promotion et indice de gamme", async () => {
  const { contexte, t, nuit, lire, id } = await experience(0, 3);
  contexte.comptes = new Map(t.crm_comptes.map(c => [c.id, c]));
  contexte.scores = new Map(t.crm_scores.map(c => [c.compte_id, c]));
  const historique = contexte.lireLignes;
  const ventes = [["2026-11-15", 2, 3], ["2027-01-11", 1, 4], ["2027-02-11", 1, 3]];
  contexte.lireLignes = async params => [
    ...await historique(params),
    ...ventes.filter(([date, produit]) => date >= params.depuis && date <= params.jusqua && (!params.produits || params.produits.includes(produit)))
      .map(([date, produit, pharmacie]) => [jourIndex(date), pharmacie, produit, 1, 10]),
  ];
  for (const [i, statut] of [[48, "brouillon"], [49, "archivee"]])
    t.crm_promotions.push({ ...t.crm_promotions[0], id: id(i), audience_figee_le: null, statut, debut: "2027-02-10", fin: "2027-02-19" });
  t.crm_promotions.push({ id: id(50), statut: "en_cours", debut: "2027-01-10", fin: "2027-01-19" });
  t.crm_promotion_mesures.push({ promotion_id: id(50), etat: "definitive", mesure: { temoins: 0 } });
  contexte.etat = { seriesCompletes: false };
  assert.equal((await nuit(30)).mesurees, 0);
  contexte.etat.seriesCompletes = true;
  await nuit(30);
  const { mesure } = await lire();
  assert.equal(mesure.ensemble.indice, 1.2);
  assert.equal(mesure.ensemble.attendu_naturel, 1 / 60);
});

await test("Annonce partie entre la programmation et l’archivage", async () => {
  const { appel, creer, deps, stock, req, t } = await banc();
  const p = await creer();
  deps.push.stock = stockMemoire({ annonces: [{ id: p.id, statut: "envoyee" }] });
  await stock.creer("messages", { promotion_id: p.id, statut: "programme", date_prevue: date,
    valide_le: instant, valide_par: adresse, canal: "push", reference_externe: p.id }, req.u);
  for (const [verbe, donnees] of [["archiver"], ["modifier", { ...offre, nom: "Autre" }], ["decaler", { jours: 7 }]])
    await assert.rejects(appel(verbe, p, donnees), { status: 409, message: /déjà parti/ });
  assert.equal(t.crm_messages[0].statut, "programme");
  assert.equal(t.crm_promotions[0].statut, "brouillon");
});

await test("Routage CRM, adresse du responsable et garde d’aperçu avant F6", async () => {
  const { repondre, deps } = await creerBancCrm({ date: instant });
  deps.modules = { series: { creerSeriesCrm: () => ({ lireProduits: async () => ({ 1: { ...produit(1), tva: 20 } }) }) } };
  const entetes = { authorization: "Bearer crm-banc-admin" };
  const r = await repondre({ fn: "crm", entetes, corps: { action: "promotions.creer", donnees: offre } });
  assert.equal(r.statut, 200, r.texte);
  assert.equal(JSON.parse(r.texte).donnees.responsable_email, adresse);
  const { id, version } = JSON.parse(r.texte).donnees;
  const a = await repondre({ fn: "crm", entetes: { ...entetes, host: "test--commandes-elixir.netlify.app" },
    corps: { action: "promotions.cibler", id, version, donnees: { temoin_pct: 0 } } });
  assert.equal(a.statut, 409);
});

const cible = { temoin_pct: 20 };
const lancement = { modele: "lancement" };
const validation = { valide_par: adresse, valide_le: instant };
const panne = () => { throw Object.assign(new Error("Base indisponible."), { status: 503 }); };
const nuitVide = (req, n) => mesurerPromotions({ ...req, aujourdhui: jour(n + 1), date: jour(n),
  parOdoo: new Map(), lireLignes: async () => [] });

await test("Deux nuits avec une notification déjà partie et une autre promotion à mesurer", async () => {
  const { t, req, stock, deps, creer, appel } = await banc();
  const p = await creer();
  deps.push.stock = stockMemoire({ annonces: [{ id: p.id, statut: "envoyee" }] });
  await stock.creer("messages", { promotion_id: p.id, statut: "programme", canal: "push",
    reference_externe: p.id, date_prevue: p.fin, ...validation }, req.u);
  await stock.creer("messages", { promotion_id: p.id, statut: "brouillon", canal: "telephone", date_prevue: p.fin }, req.u);
  const autre = await appel("cibler", await creer(), cible);
  for (const n of [16, 17]) {
    const bilan = await nuitVide(req, n);
    assert.equal(bilan.erreurs, 0);
    assert.equal(bilan.mesurees, n === 16 ? 2 : 0);
    assert.equal((await appel("mesure", autre)).etat, "provisoire");
    assert.deepEqual(t.crm_messages.map(m => m.statut), ["programme", "annule"]);
  }
});

await test("Pannes de statut, d’annonce et de F7 isolées, budget impératif", async () => {
  const { stock, req, creer, appel, deps } = await banc();
  const liste = [];
  for (let i = 0; i < 4; i++) liste.push(await appel("cibler", await creer(), cible));
  const [a, b, c, d] = liste;
  await stock.creer("messages", { promotion_id: b.id, statut: "programme", canal: "push",
    reference_externe: b.id, date_prevue: b.fin, ...validation }, req.u);
  deps.push.stock = null;
  const { modifier, mesurerPromotion } = stock;
  stock.modifier = (table, id, ...args) => modifier(table, id, ...(id === a.id ? [99, ...args.slice(1)] : args));
  stock.mesurerPromotion = (id, ...args) => id === c.id ? panne() : mesurerPromotion(id, ...args);
  const bilan = await nuitVide(req, 16);
  assert.equal(bilan.erreurs, 3);
  assert.equal(bilan.mesurees, 1);
  assert.equal((await appel("mesure", d)).etat, "provisoire");
  stock.mesurerPromotion = () => { throw new Error("delai_depasse"); };
  await assert.rejects(nuitVide(req, 17), /delai_depasse/);
});

await test("Brouillon échu intact et modifiable, premier message validé planifiant une promotion", async () => {
  const { t, req, creer, appel } = await banc();
  const p = await creer();
  await appel("proposer", p, lancement);
  assert.equal((await nuitVide(req, 39)).mesurees, 0);
  assert.equal(t.crm_promotions[0].statut, "brouillon");
  assert.ok(t.crm_messages.every(m => m.statut === "brouillon"));
  assert.equal(t.crm_promotion_mesures.length, 0);
  await appel("decaler", p, { jours: 50 });
  Object.assign(t.crm_messages[0], validation, { statut: "valide" });
  await nuitVide(req, 40);
  assert.equal(t.crm_promotions[0].statut, "planifiee");
});

await test("Changement réel des produits et des départements, liste à refaire et refus après envoi", async () => {
  const { t, creer, appel } = await banc();
  const p = await appel("cibler", await creer(mise), cible);
  const meme = await appel("modifier", p, { ...mise, notes: "À revoir" });
  assert.equal(meme.audience_figee_le, p.audience_figee_le);
  const autre = { ...mise, produits: [produit(3)] };
  const modifiee = await appel("modifier", meme, autre);
  assert.equal(modifiee.audience_figee_le, null);
  assert.equal(modifiee.statut, "brouillon");
  const [ligne] = (await appel("lister")).lignes;
  assert.equal(ligne.cibles, 0);
  assert.equal(ligne.temoins, 0);
  assert.equal((await appel("audience", modifiee)).ciblees, 0);
  const retour = await appel("cibler", await appel("modifier", modifiee, mise), cible);
  const local = { ...mise, audience: { ...mise.audience, departements: ["92"] } };
  const zone = await appel("modifier", retour, local);
  assert.equal(zone.audience_figee_le, null);
  assert.equal(zone.statut, "brouillon");
  t.crm_comptes[0].departement = "92";
  const figee = await appel("cibler", zone, { temoin_pct: 0 });
  assert.equal(t.crm_promotion_cibles.length, 1);
  t.crm_messages.push({ promotion_id: p.id, statut: "envoye", canal: "telephone" });
  for (const donnees of [mise, { ...local, produits: [produit(3)] }])
    await assert.rejects(appel("modifier", figee, donnees), { status: 409, message: /dupliquez/ });
  assert.equal(t.crm_promotions[0].version, figee.version);
});

async function avecAnnonce() {
  const contexte = await banc();
  const { t, creer, appel, deps } = contexte;
  ajouterMedicament(t);
  const p = await creer(mise);
  await appel("proposer", p, lancement);
  Object.assign(t.crm_messages[0], validation, { statut: "valide" });
  Object.assign(t.crm_messages[1], validation, { statut: "programme", reference_externe: p.id });
  deps.push.stock = stockMemoire({ annonces: [{ id: p.id, statut: "programmee" }] });
  return { ...contexte, p, annonce: () => deps.push.stock.annonces.lire(p.id) };
}

await test("Notes, objectif, responsable et canaux seuls préservent les messages et leur annonce", async () => {
  const { t, p, appel, annonce } = await avecAnnonce();
  const initial = structuredClone(t.crm_messages);
  await appel("modifier", p, { ...mise, notes: "À vérifier", objectif: "Essai", canaux: [], responsable_email: null, conditions: "" });
  assert.deepEqual(t.crm_messages, initial);
  assert.equal((await annonce()).statut, "programmee");
});

for (const verbe of ["modifier", "decaler"]) await test(verbe + " remplace la notification annulée", async () => {
  const { t, p, appel, annonce } = await avecAnnonce();
  const medicament = verbe === "modifier";
  await appel(verbe, p, medicament ? { ...offre, produits: [produit(2)] } : { jours: 7 });
  const [valide, ancien, copie] = t.crm_messages;
  assert.equal((await annonce()).statut, "annulee");
  assert.equal(ancien.statut, "annule");
  assert.equal(ancien.date_prevue, jour(1));
  assert.notEqual(copie.id, ancien.id);
  for (const m of [valide, copie]) {
    assert.equal(m.statut, "brouillon");
    assert.equal(m.valide_le, null);
    assert.equal(m.reference_externe, null);
    assert.equal(m.date_prevue, jour(medicament ? 1 : 8));
    assert.equal(m.lien, medicament ? "/?cip=2990002" : "/?cip=2990001");
    assert.equal(m.titre, medicament ? "Tarif" : texte.titre);
    assert.equal(m.corps, medicament ? "Disponibilité" : texte.corps);
  }
});

await test("Envoi en cours, aucun changement de contenu ni de dates, même pour un médicament", async () => {
  const { t, p, appel, annonce } = await avecAnnonce();
  Object.assign(t.crm_messages[0], { statut: "en_cours", canal: "whatsapp", corps: "PROMO sur {liste}" });
  const avant = structuredClone([t.crm_messages, t.crm_promotions]);
  for (const champ of [{ ...offre, produits: [produit(2)] }, { nom: "Autre" }, { conditions: "Stock" }, { accroche: "Essai" },
    { debut: jour(-1) }, { fin: jour(8) }, offre])
    await assert.rejects(appel("modifier", p, { ...mise, ...champ }), { status: 409 });
  await assert.rejects(appel("decaler", p, { jours: 1 }), { status: 409 });
  assert.deepEqual([t.crm_messages, t.crm_promotions], avant);
  assert.equal((await annonce()).statut, "programmee");
});

await test("Archivage après envoi site et mesure définitive après archivage", async () => {
  const { req, appel, creer, t, stock } = await banc();
  const p = await appel("cibler", await creer(), cible);
  await stock.creer("messages", { promotion_id: p.id, statut: "envoye", canal: "site", date_prevue: date, ...validation }, req.u);
  await nuitVide(req, 0);
  const lire = () => stock.lire("promotions", p.id);
  await assert.rejects(appel("archiver", await lire()), { status: 409 });
  await nuitVide(req, 26);
  const finie = await lire();
  await assert.rejects(appel("decaler", finie, { jours: 1 }), { status: 409 });
  t.crm_messages[0].statut = "en_cours";
  await assert.rejects(appel("archiver", finie), { status: 409 });
  t.crm_messages[0].statut = "envoye";
  await appel("archiver", finie);
  assert.equal((await nuitVide(req, 39)).definitives, 1);
  assert.equal((await lire()).statut, "archivee");
  assert.equal(t.crm_messages[0].statut, "envoye");
  assert.equal((await appel("mesure", p)).etat, "definitive");
});

await test("Dates restaurées après échec du second message ou de la promotion, puis nouvel essai", async () => {
  for (const echec of [2, 3]) {
    const { stock, appel, creer, t } = await banc();
    const p = await creer();
    await appel("proposer", p, lancement);
    const { modifier } = stock;
    let n = 0;
    stock.modifier = (...args) => ++n === echec ? panne() : modifier(...args);
    await assert.rejects(appel("decaler", p, { jours: 7 }), { status: 503 });
    assert.deepEqual(t.crm_messages.map(m => m.date_prevue), [jour(1), jour(1)]);
    await appel("decaler", p, { jours: 7 });
    assert.deepEqual(t.crm_messages.map(m => m.date_prevue), [jour(8), jour(8)]);
    n = 0;
    stock.modifier = (...args) => ++n >= 2 ? panne() : modifier(...args);
    await assert.rejects(appel("decaler", t.crm_promotions[0], { jours: 7 }), /Rechargez.*vérifiez les dates/);
  }
});

await test("Planning livré sur cinq jours, sept jours, un seul jour ouvré ou aucun", async () => {
  const { deps, creer, appel } = await banc();
  deps.modules.contenus = contenusLivres;
  const modele = contenusLivres.MODELES_PLANNING.find(m => m.code === "lancement");
  deps.modules.canaux.etatCanaux = async () => ({ canaux: modele.lignes.map(l => ({ code: l.canal, pret: true })) });
  for (const [debut, fin, dernier] of [[0, 4, 2], [0, 6, 6], [0, 0, 0], [3, 4, 4]]) {
    const p = await creer({ ...offre, canaux: [], debut: jour(debut), fin: jour(fin) });
    const { messages } = await appel("proposer", p, lancement);
    assert.ok(messages.every(m => m.date_prevue <= p.fin && m.statut === "brouillon"));
    assert.equal(new Set(messages.map(m => m.canal + m.date_prevue)).size, messages.length);
    assert.equal(messages.length, debut === 0 && fin > 0 ? 8 : 7);
    assert.equal(messages.at(-1).date_prevue, jour(dernier));
    assert.equal(messages.find(m => m.canal === "telephone").taille, 15);
  }
});

await test("Lancement, recréer seulement la première annonce annulée du groupe", async () => {
  const { t, deps, creer, appel } = await banc();
  deps.modules.contenus = contenusLivres;
  deps.modules.canaux.etatCanaux = async () => ({ canaux: [{ code: "whatsapp_groupe", pret: true }] });
  const p = await creer({ ...offre, canaux: ["whatsapp_groupe"] });
  const { messages } = await appel("proposer", p, lancement);
  assert.equal(messages.length, 2);
  const [annonce] = messages;
  t.crm_messages.find(m => m.id === annonce.id).statut = "annule";
  const creneaux = ms => ms.map(m => [m.date_prevue, m.heure_prevue]);
  assert.deepEqual(creneaux((await appel("proposer", p, lancement)).messages), creneaux([annonce]));
});
await test("Perte du menu, annuler seulement les messages site non partis", async () => {
  const { t, deps, creer, appel } = await banc();
  deps.modules.contenus = contenusLivres;
  deps.modules.canaux.etatCanaux = async () => ({ canaux: [{ code: "site", pret: true }] });
  const p = await creer({ ...offre, canaux: ["site"] });
  await appel("proposer", p, lancement);
  for (const statut of ["valide", "envoye"]) t.crm_messages.push({ ...t.crm_messages[0], id: randomUUID(), statut });
  await appel("modifier", p, mise);
  assert.deepEqual(t.crm_messages.map(m => m.statut), ["annule", "annule", "envoye"]);
  assert.equal(t.crm_messages[2].version, 1);
});
await test("Duplication sans menu, ignorer même un ancien message site", async () => {
  const { t, creer, appel } = await banc();
  const p = await creer(mise);
  for (const canal of ["site", "telephone"]) t.crm_messages.push({ promotion_id: p.id, canal, ...texte,
    date_prevue: date, heure_prevue: "10:00", statut: "envoye", audience: "toutes" });
  const { messages } = await appel("dupliquer", p, { debut: jour(10) });
  assert.deepEqual(messages.map(m => m.canal), ["telephone"]);
});

await test("Planning déjà en place après décalage puis déplacement manuel", async () => {
  const { t, creer, appel } = await banc();
  const p = await creer();
  await appel("proposer", p, lancement);
  const decalee = await appel("decaler", p, { jours: 3 });
  const deja = { status: 409, message: "Ce planning est déjà en place : aucun message à ajouter." };
  await assert.rejects(appel("proposer", decalee, lancement), deja);
  t.crm_messages[0].date_prevue = jour(8);
  await assert.rejects(appel("proposer", decalee, lancement), deja);
  t.crm_messages[1].statut = "echec";
  assert.deepEqual((await appel("proposer", decalee, lancement)).messages.map(m => m.canal), ["push"]);
});
await test("Heures distinctes le même jour, un seul exemplaire de chaque créneau", async () => {
  const { t, creer, appel } = await banc();
  const lignes = ["09:00", "09:00", "17:00", null, "10:00"].map((heure, decalage) => ({ ...ligne("telephone"), heure, decalage }));
  t.crm_reglages[0].moteur = { planning: { modeles: [{ code: "essai", nom: "Essai", lignes }] } };
  const p = await creer({ ...offre, fin: date });
  const proposer = () => appel("proposer", p, { modele: "essai" });
  assert.deepEqual((await proposer()).messages.map(m => m.heure_prevue), ["09:00", "17:00", "10:00"]);
  await assert.rejects(proposer(), { status: 409 });
  t.crm_messages.find(m => m.heure_prevue === "09:00").statut = "annule";
  assert.deepEqual((await proposer()).messages.map(m => m.heure_prevue), ["09:00"]);
});
await test("Planning sans canal utilisable", async () => {
  const { creer, appel } = await banc();
  const p = await creer({ ...offre, canaux: ["email"] });
  await assert.rejects(appel("proposer", p, lancement), { status: 409,
    message: "Aucun canal de ce planning n'est utilisable pour cette promotion." });
});

await test("Planning proposé : seuls les canaux cochés dans la promotion", async () => {
  const { deps, creer, appel } = await banc();
  deps.modules.contenus = contenusLivres;
  const modele = contenusLivres.MODELES_PLANNING.find(m => m.code === "lancement");
  deps.modules.canaux.etatCanaux = async () => ({ canaux: modele.lignes.map(l => ({ code: l.canal, pret: true })) });
  const { messages } = await appel("proposer", await creer({ ...offre, canaux: ["push", "telephone"] }), lancement);
  assert.ok(messages.length >= 2);
  assert.deepEqual([...new Set(messages.map(m => m.canal))].sort(), ["push", "telephone"]);
});

await test("Suggestions avec texte réglé et repli par canal", async () => {
  const { deps, appel, t } = await banc();
  deps.modules.contenus = contenusLivres;
  t.crm_reglages[0].moteur = { textes: { push: { mise_en_avant: texte } } };
  await appel("suggerer");
  for (const m of t.crm_messages) {
    const attendu = m.canal === "push" ? texte : contenusLivres.TEXTES_CANAUX[m.canal].mise_en_avant;
    assert.equal(m.titre, attendu.titre);
    assert.equal(m.corps, attendu.corps);
  }
  assert.ok(t.crm_messages.some(m => m.canal === "push"));
});
await test("Suggestions livrées après le lundi de Pâques", async () => {
  const { deps, req, appel, t } = await banc();
  deps.modules.contenus = contenusLivres;
  req.maintenant = () => new Date("2027-03-22T12:00:00Z");
  const { promotions } = await appel("suggerer");
  assert.equal(promotions.length, 3);
  assert.equal(promotions[0].debut, "2027-03-30");
  assert.deepEqual(t.crm_messages.map(m => m.canal), ["whatsapp_groupe", "telephone", "push"]);
  for (const [i, m] of t.crm_messages.entries()) {
    assert.equal(m.date_prevue, promotions[i].debut);
    assert.equal(m.corps, contenusLivres.TEXTES_CANAUX[m.canal].mise_en_avant.corps);
  }
});

await test("Planning et textes enregistrés, décalage négatif, canal ajouté sans gabarit médicament", async () => {
  const { t, deps, creer, appel } = await banc();
  const lignes = [{ ...ligne("telephone"), decalage: -3 }, ligne("push"), ligne("salon")];
  const particulier = { titre: "Texte enregistré", corps: "Autre texte" };
  t.crm_reglages[0].moteur = { planning: { modeles: [{ code: "essai", nom: "Essai", lignes }] },
    textes: { telephone: { mise_en_avant: particulier } } };
  deps.modules.canaux.etatCanaux = async () => ({ canaux: lignes.map(l => ({ code: l.canal, pret: true })) });
  const modele = { modele: "essai" };
  ajouterMedicament(t);
  const p = await creer({ ...offre, produits: [produit(2)] });
  const { messages } = await appel("proposer", p, modele);
  assert.deepEqual(messages.map(x => x.canal), ["telephone", "push"]);
  assert.ok(messages.every(m => m.titre === "Tarif"));
  t.crm_messages.push({ ...messages[1], canal: "salon", id: p.id });
  await assert.rejects(appel("dupliquer", p, { debut: jour(10) }), { status: 400, message: /Gabarit/ });
  assert.equal(t.crm_promotions.length, 1);
  assert.equal(t.crm_messages.length, 3);
  const autre = await appel("proposer", await creer(mise), modele);
  assert.equal(autre.messages[0].date_prevue, jour(-5));
  assert.equal(autre.messages[0].titre, particulier.titre);
  assert.equal(autre.messages[0].corps, particulier.corps);
});

for (const etape of ["pourcentage", "F6", "statut"]) await test("Ciblage avec échec de " + etape, async () => {
  const { stock, appel, creer, t, req } = await banc();
  const p = await creer();
  const { modifier, figerAudience } = stock;
  const ecritures = [];
  stock.modifier = (table, id, version, data, ...suite) => {
    ecritures.push([version, data]);
    if (etape === ("statut" in data ? "statut" : "pourcentage")) panne();
    return modifier(table, id, version, data, ...suite);
  };
  stock.figerAudience = (id, version, ...suite) => {
    ecritures.push([version, "F6"]);
    if (etape === "F6") panne();
    return figerAudience(id, version, ...suite);
  };
  const essai = appel("cibler", p, cible);
  if (etape === "statut") {
    const figee = await essai;
    assert.ok(figee.audience_figee_le);
    assert.equal(figee.temoin_pct, 20);
    assert.equal(t.crm_promotion_cibles.filter(c => c.temoin).length, 4);
    stock.modifier = modifier;
    await nuitVide(req, 0);
    assert.equal(t.crm_promotions[0].statut, "en_cours");
  } else {
    await assert.rejects(essai, { status: 503 });
    assert.equal(t.crm_promotions[0].audience_figee_le, null);
    assert.equal(t.crm_promotions[0].temoin_pct, etape === "F6" ? 20 : 0);
    assert.equal(t.crm_promotion_cibles.length, 0);
  }
  assert.deepEqual(ecritures, [[1, cible], [2, "F6"], [3, { statut: "planifiee" }]]
    .slice(0, { pourcentage: 1, F6: 2, statut: 3 }[etape]));
});

await test("Coordonnées et ancien masque refusés dans chaque texte libre", async () => {
  const { creer, appel } = await banc();
  const p = await creer();
  for (const cle of ["nom", "accroche", "conditions", "objectif", "notes"]) {
    for (const valeur of [adresse, "[adresse masquée]", "+33600000001", "06 00 00 00 01"]) {
      const data = { ...offre, [cle]: "Pour " + valeur };
      await assert.rejects(creer(data), { status: 400, message: /adresse|téléphone/ });
      await assert.rejects(appel("modifier", p, data), { status: 400 });
    }
  }
});

await test("Un @ isolé reste intact lors de la lecture et du réenregistrement", async () => {
  const { creer, appel, t } = await banc();
  const p = await creer();
  const { promotion } = await appel("lire", p);
  await appel("modifier", p, { ...offre, notes: promotion.notes });
  assert.equal(t.crm_promotions[0].notes, "2 pour 1 @ comptoir");
});

await test("Aller-retour du responsable de l’équipe et retrait explicite", async () => {
  const { creer, appel, t } = await banc();
  const p = await creer();
  const { promotion } = await appel("lire", p);
  assert.equal(promotion.responsable_email, adresse);
  const data = { ...offre, notes: promotion.notes, responsable_email: promotion.responsable_email };
  const suite = await appel("modifier", p, data);
  await appel("modifier", suite, { ...data, responsable_email: null });
  assert.equal((await appel("lire", p)).promotion.responsable_email, null);
});

await test("Bornes strictes des textes et listes, produits et canaux uniques", async () => {
  const { creer, appel } = await banc();
  const p = await creer();
  for (const champ of [{ accroche: "a".repeat(201) }, { conditions: "a".repeat(501) }, { objectif: "a".repeat(501) },
    { notes: "a".repeat(2001) }, { produits: [produit(1), produit(1)] }, { canaux: ["push", "push"] },
    { canaux: Array.from({ length: 21 }, (_, i) => "canal_" + i) },
    { audience: { ...mise.audience, departements: Array(102).fill("75") } }]) {
    await assert.rejects(creer({ ...offre, ...champ }), { status: 400 });
    await assert.rejects(appel("modifier", p, { ...offre, ...champ }), { status: 400 });
  }
});

await test("Prix absent pour un menu échu, masqué ou illisible, recherche par nom", async () => {
  const { appel, t } = await banc();
  const [menu] = JSON.parse(t.ec_config[0].value);
  for (const valeur of [{ endDate: jour(-1) }, { active: false }, null]) {
    t.ec_config[0].value = valeur ? JSON.stringify([{ ...menu, ...valeur }]) : "{";
    const { produits } = await appel("produits", null, null, { recherche: "FICTIF 1" });
    assert.equal(produits[0].id, 1);
    assert.equal(produits[0].prix, null);
  }
});

await test("Liens automatiques du produit et du menu, conservation du lien manuel", async () => {
  const { appel, creer, t } = await banc();
  const [menu] = JSON.parse(t.ec_config[0].value);
  t.ec_config[0].value = JSON.stringify([menu, { ...menu, id: 2 }]);
  let p = await creer(mise);
  await appel("proposer", p, lancement);
  const manuel = "/?notifications=1";
  t.crm_messages[1].lien = manuel;
  assert.equal(t.crm_messages[0].lien, "/?cip=2990001");
  for (const [data, lien] of [[{ ...mise, produits: [produit(3)] }, "/?cip=2990003"],
    [{ ...mise, produits: [produit(1), produit(3)] }, "/"], [offre, "/?menu=promo_1"],
    [{ ...offre, menu_cle: "promo_2" }, "/?menu=promo_2"], [mise, "/?cip=2990001"]]) {
    p = await appel("modifier", p, data);
    assert.deepEqual(t.crm_messages.map(m => m.lien), [lien, manuel]);
  }
});

await test("Taux comparés par promotion puis pondérés par les cibles", async () => {
  const { t, creer, appel } = await banc();
  const p = await creer();
  const bilan = (cibles, temoins, ciblees, achats) => ({ etat: "definitive",
    mesure: { cibles, temoins, acheteuses: { ciblees, temoins: achats } } });
  t.crm_promotion_mesures.push(bilan(100, 50, 50, 25), bilan(380, 20, 19, 1));
  const effet = (await appel("mesure", p)).effet_moyen;
  assert.equal(effet.valeur, 0);
  assert.equal(effet.conclusion, "non_concluant");
  assert.ok(effet.bas < 0 && effet.haut > 0);
  t.crm_promotion_mesures[0].mesure.acheteuses.ciblees = 98;
  assert.ok(Math.abs((await appel("mesure", p)).effet_moyen.valeur - 0.1) < 1e-10);
});

await test("Aucune phrase de maintien ou de baisse quand les trois périodes sont à zéro", async () => {
  const { req, appel, creer } = await banc();
  const p = await appel("cibler", await creer(), cible);
  await nuitVide(req, 39);
  const { phrases, mesure } = await appel("mesure", p);
  assert.equal(mesure.ensemble.ca_apres, 0);
  assert.doesNotMatch(phrases.join(" "), /ensuite/);
});

await test("Compteurs de pharmacies par canal", async () => {
  const { t, req, appel, creer } = await banc();
  const p = await appel("cibler", await creer(), { temoin_pct: 0 });
  for (const [canal, taille, bilan] of [
    ["push", null, { nb_visees: 20, nb_pharmacies: 17, nb_appareils: 25, nb_reussis: 24, nb_echecs: 1 }],
    ["telephone", 15, { faites: 9 }], ["email", 12, { envoyes: 8 }], ["whatsapp", 10, { envoyees: 6 }],
    ["visite", 7, { touchees: 4 }], ["colis", 5, { total: 3 }],
  ]) t.crm_messages.push({ promotion_id: p.id, statut: "envoye", canal, audience: "cibles", taille, bilan });
  const comptes = new Map(t.crm_comptes.map(c => [c.id, c])), scores = new Map(t.crm_scores.map(s => [s.compte_id, s]));
  await nuitVide({ ...req, comptes, scores }, 39);
  const { mesure } = await appel("mesure", p);
  assert.deepEqual(mesure.canaux, {
    push: { visees: 20, joignables: 0, faits: 17 }, telephone: { visees: 15, joignables: 15, faits: 9 },
    email: { visees: 12, joignables: 12, faits: 8 }, whatsapp: { visees: 10, joignables: 10, faits: 6 },
    visite: { visees: 7, joignables: 7, faits: 4 }, colis: { visees: 5, joignables: 0, faits: 3 },
  });
});

await test("Éligibilité, département, opposition générale et opposition limitée à l’e-mail", async () => {
  const { t, appel, creer, id, oppositions, refusEmail } = await banc();
  const champs = [{ archive: true }, { fusion_vers: id(20) }, { statut: "hors_cible" }, { sans_cip_depuis: date },
    { departement: "69" }, { odoo_id: null }];
  champs.forEach((v, i) => Object.assign(t.crm_comptes[i], v));
  t.crm_scores[6].exclusion = "bloquee";
  t.crm_scores.splice(7, 1);
  oppositions.add(id(9));
  refusEmail.add(id(10));
  t.crm_comptes[10].departement = "92";
  const a = await appel("audience", await creer());
  assert.equal(a.apercu[0].compte_id, id(10));
  assert.deepEqual(a.joignables, { telephone: 20, email: 19, whatsapp: 20, push: 0 });
  const zone = await creer({ ...mise, audience: { ...mise.audience, departements: ["92"] } });
  assert.deepEqual((await appel("audience", zone)).apercu.map(c => c.compte_id), [id(11)]);
});

await test("Exclusions désactivées une par une et refus dont le repos est fini", async () => {
  const { t, appel, creer, id, paniers } = await banc();
  paniers[1].push(1);
  for (const [i, motif] of [[2, "perdue"], [3, "decrochage"], [4, "refus"], [6, "refus"]])
    t.crm_plan_inscriptions.push({ compte_id: id(i), plan: "reconquete", motif, statut: i < 4 ? "en_cours" : "sorti",
      motif_sortie: i < 4 ? null : "refus", sortie: jour(i === 6 ? -61 : -5) });
  t.crm_scores[4].etape_vie = "inscrite";
  for (const [i, cle] of [null, "plan_perdue", "plan_decrochage", "refus_recent", "inscrites"].entries()) {
    const audience = structuredClone(mise.audience);
    if (cle) audience.exclusions[cle] = false;
    else audience.inclure_acheteuses = true;
    const a = await appel("audience", await creer({ ...mise, audience }));
    assert.deepEqual(a.apercu.slice(0, 2).map(c => c.compte_id), [id(i + 1), id(6)]);
  }
});

await test("Version périmée avant écriture, filtres de dates et de statut, deuxième page", async () => {
  const { appel, creer, t } = await banc();
  const p = await creer();
  await assert.rejects(appel("proposer", { ...p, version: 42 }, lancement), { status: 409 });
  assert.equal(t.crm_messages.length, 0);
  for (const n of [-10, 5, 6, 12]) {
    const autre = await creer({ ...offre, debut: jour(n), fin: jour(n + 9) });
    if (n === 6) await appel("archiver", autre);
  }
  const liste = await appel("lister", null, null, { statut: "brouillon", du: jour(9), au: jour(10), page: 2, limite: 1 });
  assert.equal(liste.total, 2);
  assert.deepEqual(liste.lignes.map(x => x.id), [p.id]);
});

await test("Ordres stables de la pression, de la liste et du détail", async () => {
  const { appel, creer, stock } = await banc();
  const p = await appel("cibler", await creer(), cible);
  const autre = await creer();
  const ordres = [], { toutes } = stock;
  stock.toutes = (table, params) => {
    if (table === "promotion_cibles") ordres.push(params.order);
    return toutes(table, params);
  };
  await appel("audience", autre);
  await appel("lister");
  await appel("audience", p);
  assert.deepEqual(ordres, ["promotion_id.asc,compte_id.asc", "promotion_id.asc,compte_id.asc", "rang.asc,compte_id.asc"]);
});

await test("Droits de lecture, création et archivage des quatre rôles par repondre", async () => {
  const { repondre, deps } = await creerBancCrm({ date: instant });
  deps.modules = { series: { creerSeriesCrm: () => ({ lireProduits: async () => ({ 1: { ...produit(1), tva: 20 } }) }) } };
  const action = (role, verbe, champs) => repondre({ fn: "crm", entetes: { authorization: "Bearer crm-banc-" + role },
    corps: { action: "promotions." + verbe, ...champs } });
  const { id, version } = JSON.parse((await action("admin", "creer", { donnees: offre })).texte).donnees;
  for (const role of ["lecture", "service", "commercial", "admin"]) {
    assert.equal((await action(role, "lire", { id })).statut, 200);
    assert.equal((await action(role, "creer", { donnees: offre })).statut, ["admin", "commercial"].includes(role) ? 200 : 403);
    assert.equal((await action(role, "archiver", { id, version })).statut, role === "admin" ? 200 : 403);
  }
});

await test("Tri des candidats par écart puis identifiant et pénétration", async () => {
  const { appel, paniers } = await banc();
  for (let i = 1; i <= 60; i++) paniers[i] = [3, i <= 30 ? 6 : i <= 50 ? 5 : 4];
  const { candidats } = await appel("candidats");
  assert.deepEqual(candidats.map(c => c.produit.id), [6, 5, 4, 3]);
  assert.equal(candidats[0].penetration, 0.5);
  assert.equal(candidats[1].acheteuses, 20);
  assert.equal(candidats[1].cibles_potentielles, 40);
});

for (const verbe of ["creer", "modifier"]) await test(verbe + " refuse un médicament sans menu", async () => {
  const { appel, creer } = await banc();
  const p = verbe === "modifier" ? await creer() : null;
  await assert.rejects(appel(verbe, p, { ...mise, produits: [produit(2)] }), {
    status: 400, message: "Ce médicament n'a pas de prix de menu : rattachez la promotion à un menu du site.",
  });
});

await test("Médicament, lien vers le premier produit même en duplication", async () => {
  const { t, appel, creer } = await banc();
  ajouterMedicament(t);
  const p = await creer({ ...offre, produits: [produit(1), produit(2)] });
  const { messages } = await appel("proposer", p, lancement);
  assert.ok(messages.length && messages.every(m => m.lien === "/?cip=2990001"));
  t.crm_messages[0].lien = "/?menu=promo_1";
  const copie = await appel("dupliquer", p, { debut: jour(12) });
  assert.equal(copie.messages[0].lien, "/?cip=2990001");
});

await test("Notification sans référence retrouvée par clé d'idempotence", async () => {
  const { p, deps, t, appel, annonce } = await avecAnnonce();
  const m = t.crm_messages[1];
  m.reference_externe = null;
  deps.push.stock = stockMemoire({ annonces: [{ id: p.id, idem: "crm-" + m.id, statut: "programmee" }] });
  await appel("archiver", p);
  assert.equal((await annonce()).statut, "annulee");
});

for (const statut of ["en_cours", "envoye"]) await test("Canal de groupe " + statut + ", reciblage permis", async () => {
  const { t, creer, appel } = await banc();
  const p = await creer(mise);
  t.crm_messages.push({ promotion_id: p.id, canal: "site", statut });
  const figee = await appel("cibler", p, cible);
  const autre = await appel("modifier", figee, { ...mise, produits: [produit(3)] });
  assert.equal(autre.audience_figee_le, null);
});

await test("Ciblage refusé avant écriture du pourcentage pour les quatre canaux individuels", async () => {
  const { t, creer, appel } = await banc();
  for (const canal of ["push", "telephone", "whatsapp", "email"]) {
    const p = await creer();
    t.crm_messages.push({ promotion_id: p.id, canal, statut: "valide" });
    await assert.rejects(appel("cibler", p, cible), { status: 409 });
    assert.equal(t.crm_promotions.find(x => x.id === p.id).temoin_pct, 0);
  }
});

await test("Témoins, les brouillons individuels exigent la liste, même pour toutes", async () => {
  const { t, deps, req, creer, appel } = await banc();
  const canaux = ["push", "telephone", "email", "whatsapp", "site"];
  const lignes = canaux.map(c => ({ ...ligne(c), audience: c === "push" ? "cibles" : "toutes" }));
  t.crm_reglages[0].moteur = { planning: { modeles: [{ code: "essai", nom: "Essai", lignes }] } };
  deps.modules.canaux.etatCanaux = async () => ({ canaux: canaux.map(code => ({ code, pret: true })) });
  const p = await creer({ ...mise, canaux });
  const proposer = promotion => appel("proposer", promotion, { modele: "essai" });
  await proposer(p);
  assert.ok(!t.crm_messages.some(m => m.canal === "site"));
  const figee = await appel("cibler", p, cible);
  assert.ok(t.crm_messages.every(m => m.audience === "cibles"));
  const autre = await appel("modifier", figee, { ...mise, canaux, audience: { ...mise.audience, taille: 25 } });
  assert.equal(autre.audience_figee_le, null);
  // Second clic : rien à ajouter tant que les premiers messages sont en place.
  await assert.rejects(proposer(autre), { status: 409, message: "Ce planning est déjà en place : aucun message à ajouter." });
  assert.equal(t.crm_messages.length, 4);
  for (const m of t.crm_messages) m.statut = "annule";
  await proposer(autre);
  assert.equal(t.crm_messages.length, 8);
  for (const membre of t.crm_equipe) membre.capacite_jour = 10;
  const { id, version } = t.crm_messages.filter(m => m.canal === "telephone").at(-1);
  await assert.rejects(traiterCanaux({ ...req, ressource: "messages", verbe: "valider",
    b: { action: "messages.valider", id, version } }), { status: 409, message: "Arrêtez d'abord la liste des destinataires." });
  for (const m of t.crm_messages) assert.equal(m.audience, "cibles");
});

await test("Lecture des trois plannings livrés et du planning de la direction", async () => {
  const { t, deps, req, creer, appel } = await banc();
  deps.modules.contenus = contenusLivres;
  const modele = { code: "essai", nom: "Essai", lignes: [ligne("push")] };
  t.crm_reglages[0].moteur = { planning: { modeles: [modele] } };
  const p = await creer();
  const attendus = [...contenusLivres.MODELES_PLANNING, modele];
  assert.equal(attendus.length, 4);
  for (const role of ["commercial", "admin"]) {
    req.u = { ...req.u, role };
    assert.deepEqual((await appel("lire", p)).plannings_types, attendus);
  }
});

console.log(ok + " ok, " + ko + " ko");
process.exit(ko ? 1 : 0);
