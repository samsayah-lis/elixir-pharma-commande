import assert from "node:assert/strict";
import { creerBancCrm } from "./banc/crm-banc.mjs";
import { creerStockCrm } from "../netlify/functions/_crm-stock.js";
import * as ml from "../netlify/functions/_crm-ml.js";
import * as calcul from "../netlify/functions/_crm-scores.js";

const { calculerScores, entrainerModeles, indiceMarche, referencesA, scoresEssai, traiter } = calcul;

let ok = 0, ko = 0;
async function test(nom, f) {
  try { await f(); ok++; console.log("OK", nom); }
  catch (e) { ko++; console.error("KO", nom, e); }
}
const suite = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const hasard = graine => () => ((graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0) / 4294967296);
const date = "2027-03-31", t = ml.jourIndex(date);
const jour = (j, m = 200, fond = m, glp = 0) => [j, m, m, m - fond - glp, glp, fond, 1, 0];
const mois = (n, m = 200, recul = 0) => suite(n, i => jour(t - recul - n + 1 + i, m));
const etablies = (m = 200) => mois(121).map(v => v[0] > t - 30 ? jour(v[0], m) : v);
const fixe = (p, frequence = p) => ({ fiable: true,
  parametres: { poids: [Math.log(p / (1 - p))], moyennes: [], ecarts: [] },
  mesures: { tranches: { modele: [{ de: 0, a: 1, frequence }], regle: [{ de: -10, a: 10, frequence }] },
    quartiles: [0.2,0.5,0.7], taux_de_base: 0.3, valeur_installee: 4000 } });
function contexte() {
  const motifs = "silence essai perdue baisse decrochage gamme risque a_consolider inscrite_recente inscrite_tiede inscrite_ancienne".split(" ");
  const modules = { canaux: { joignabilite: async () => new Map() },
    promotions: { classerProduit: p => p.tva == null || p.nom === "Produit exclu" ? "medicament" : "hors_medicament" } };
  return { date, aujourdhui: date, deps: { modules }, comptes: new Map(), parOdoo: new Map(), fiches: new Map(),
    seriesParCompte: new Map(), scoresPrecedents: new Map(), produits: new Map(), achats: new Map(), oppositions: [],
    plans: [{ code: "developpement", reglages: { taille_max: 80 } }], bilan: {}, reglages: {}, lireLignes: async () => [],
    modeles: { risque: fixe(0.2, 0.24), demarrage: fixe(0.4), croissance: fixe(0.6), baisse: fixe(0.1),
      activation: { parametres: [{ seuil: 7, probabilite: 0.1 }] },
      retours: { parametres: motifs.map(motif => ({ motif, de: 0, a: null, attendu: 0.25 })) },
      gains: { parametres: [{ de: 0, a: 1, gain: 800, attendu: 0.5 }] } } };
}
function ajouter(ctx, l, age = 3) {
  const odoo_id = ctx.comptes.size + 1, id = "fiche" + odoo_id;
  ctx.comptes.set(id, { id, odoo_id, departement: "75", nom: "Pharmacie fictive " + odoo_id });
  ctx.parOdoo.set(odoo_id, id);
  ctx.fiches.set(odoo_id, { etat: "eligible", inscrit_le: ml.dateDe(t - age), premiere_facture: l.length ? ml.dateDe(l[0][0]) : null });
  ctx.seriesParCompte.set(id, l);
  return id;
}
const unique = async (l, preparer = () => {}, age) => {
  const ctx = contexte(), id = ajouter(ctx, l, age);
  preparer(ctx, id);
  return (await calculerScores(ctx)).scores[0];
};
const petite = [jour(t - 240), ...mois(4)];
const gamme = [...mois(91, 200, 30).map(v => jour(v[0], 200, 100, 100)), ...mois(30, 200)];
const cas = [
  ["perdue","perdue",[jour(t - 120, 2000), jour(t - 60, 1000)],2,1500,0.75],
  ["essai_sans_suite","essai",[jour(t - 60, 500)],4,500,0.75],
  ["occasionnelle","silence",[jour(t - 240),...mois(90, 200, 31)],1,5933.33,0.75],
  ["occasionnelle","decrochage",[jour(t - 240), ...mois(90, 200, 30), ...mois(9, 40)],2,6000,0.75],
  ["reguliere","baisse",etablies(100),3,6000,0.75],
  ["reguliere","gamme",gamme,3,3000,0.75],
  ["reguliere","risque",etablies(),1,6000,0.24],
  ["inscrite","inscrite_recente",[],1,4000,0.75,0],
  ["inscrite","inscrite_tiede",[],2,4000,0.75,30],
  ["inscrite","inscrite_ancienne",[],4,4000,0.75,180],
  ["demarrage","demarrage",mois(10),3,4000,0.7],
  ["demarrage","demarrage",mois(22),2,4000,0.6],
  ["a_consolider","a_consolider",[jour(t - 60),...mois(2)],3,4000,0.6],
  ["occasionnelle","potentiel",petite,3,800,0.6]
];
for (const [etape, motif, l, urgence, valeur, p, age] of cas) await test("Étape, priorité et enjeu " + motif + " " + urgence, async () => {
  const c = await unique(l, (ctx, id) => {
    if (motif === "risque") ctx.scoresPrecedents.set(id, { risque_nuits_fort: 1 });
  }, age);
  assert.equal(c.etape_vie, etape);
  assert.equal(c.motif_conseille, motif);
  assert.equal(c.plan_conseille, motif === "potentiel" ? "developpement" :
    ["inscrite","demarrage","a_consolider"].includes(etape) ? "lancement" : "reconquete");
  if (["silence","decrochage","baisse","gamme"].includes(motif)) assert.equal(c.alerte, motif);
  assert.equal(c.modeles.classe_urgence, urgence);
  assert.equal(c.modeles.enjeu.valeur, valeur);
  assert.equal(c.modeles.enjeu.probabilite, p);
  assert.equal(c.enjeu, Number((valeur * p).toFixed(2)));
  if (etape === "demarrage") assert.equal(c.demarrage, urgence === 3 ? null : 0.4);
  if (etape === "inscrite") assert.equal(c.activation, age > 7 ? 0.1 : null);
  assert.ok(c.raisons.length >= 2 && c.raisons.length <= 4);
  assert.doesNotMatch(c.raisons.join(" "), /machine learning|\bauc\b|score|modèle|probabilité|%|0[.,]\d/i);
});
await test("Colonnes de publication, tri des anciennes fiches, exclusions et jumelles", async () => {
  const c = await unique([], () => {}, 181);
  assert.equal(c.plan_conseille, null);
  assert.equal(c.motif_conseille, "a_trier");
  assert.deepEqual(Object.keys(c).sort(), ("compte_id exclusion etape_vie alerte gammes recence anciennete ca_30 courant_30 " +
    "base_mensuelle indice risque risque_niveau risque_frequence risque_nuits_fort baisse croissance demarrage activation " +
    "ecart_semblables ecart_detail enjeu plan_conseille motif_conseille raisons produits modeles joignable").split(" ").sort());
  const ctx = contexte();
  for (let i = 0; i < 7; i++) ajouter(ctx, i ? [] : petite);
  ctx.comptes.get("fiche1").cip = ctx.comptes.get("fiche2").cip = "2990001";
  ctx.comptes.get("fiche3").fusion_vers = "fiche1";
  ctx.comptes.get("fiche4").statut = "hors_cible";
  ctx.comptes.get("fiche5").departement = "13";
  ctx.fiches.get(6).etat = "bloquee";
  ctx.oppositions.push({ compte_id: "fiche7", canal: "tous" });
  const { scores } = await calculerScores(ctx);
  assert.deepEqual(scores.map(c => c.exclusion), [null, null, "hors_territoire", "bloquee", "opposition"]);
  assert.ok(scores[1].raisons.includes("Fiche jumelle possible"));
  assert.equal(scores[1].plan_conseille, null);
});
await test("Fermeture de deux semaines, nouvelle évaluation et priorité sur gamme", async () => {
  const l = [...mois(91,200,30),...mois(9,200,21),...mois(7)];
  const c = await unique(l);
  assert.equal(c.alerte, null);
  assert.ok(c.raisons.includes("Reprise après fermeture"));
  assert.equal((await unique(l, ctx => { ctx.reglages.fermeture = { attente: 6 }; })).alerte, null);
  assert.equal((await unique([...gamme.slice(0,91), ...mois(30,40)])).alerte, "decrochage");
});
// Une facture par jour, sauf aux âges (en jours avant le calcul) des trous donnés ; montant selon l'âge.
const trouee = (trous, valeur = () => jour(0)) => suite(121, i => 120 - i)
  .filter(age => !trous.some(([a, b]) => age >= a && age <= b)).map(age => [t - age, ...valeur(age).slice(1)]);
const mention = c => c.raisons.find(r => /fermeture/i.test(r)) ?? null;
await test("Une commande tous les douze jours n’est pas une fermeture", async () => {
  for (const debut of [27, 40, 60]) {
    const c = await unique(trouee([[0, debut]]).concat(suite(Math.floor(debut / 12), i => jour(t - debut + 12 * (i + 1)))));
    assert.equal(c.alerte, "decrochage", "depuis " + debut + " jours");
    assert.equal(mention(c), null);
    assert.equal(c.plan_conseille, "reconquete");
  }
});
await test("Fermeture de quatorze jours, reprise normale à J+5, J+17 et J+25", async () => {
  for (const n of [5, 17, 25]) {
    const c = await unique(trouee([[n + 1, n + 14]]));
    assert.equal(c.alerte, null, "J+" + n);
    // Même à cheval sur la base, la fermeture ne change pas l'indice.
    assert.ok(Math.abs(c.indice - 1) < 0.001, "J+" + n);
    assert.equal(mention(c), "Reprise après fermeture");
  }
  const c = await unique(trouee([[31, 44]]));
  assert.deepEqual([c.alerte, mention(c)], [null, null]);
});
await test("Réouverture après vingt-huit à cinquante-neuf jours, sans palier à trente et un", async () => {
  for (const duree of [28, 30, 31, 35, 45, 59]) for (const n of [2, 8, 12]) {
    const c = await unique(trouee([[n + 1, n + duree]]));
    assert.deepEqual([c.alerte, mention(c)], [null, "Reprise après fermeture"], duree + " jours, J+" + n);
  }
  // Une vraie chute reste vue dès le neuvième jour.
  for (const duree of [31, 35, 45]) {
    const c = await unique(trouee([[9, 8 + duree]], age => jour(0, age <= 8 ? 60 : 200)));
    assert.deepEqual([c.alerte, mention(c)], ["decrochage", "Reprise après fermeture"], duree + " jours");
  }
  // Soixante jours sans facture : la pharmacie était perdue, son retour est jugé sans correction.
  assert.equal(mention(await unique(trouee([[3, 61]]))), "Reprise après fermeture");
  assert.equal(mention(await unique(trouee([[3, 62]]))), null);
});
await test("Fermeture suivie d’une vraie chute", async () => {
  for (const n of [8, 12, 17, 25]) {
    const c = await unique(trouee([[n + 1, n + 14]], age => jour(0, age <= n ? 60 : 200)));
    assert.equal(c.alerte, "decrochage", "J+" + n);
    assert.equal(mention(c), "Reprise après fermeture");
  }
});
await test("Achats en retrait après la réouverture, jugés au neuvième jour et sans compter la fermeture", async () => {
  // Trois factures sur cinq du montant habituel ; avant le neuvième jour, le recul manque.
  const reduite = n => unique(trouee([[n + 1, n + 14]], age => jour(0, age <= n ? 120 : 200)));
  const avant = await reduite(7), apres = await reduite(8);
  assert.deepEqual([avant.alerte, mention(avant)], [null, "Reprise après fermeture"]);
  assert.ok(avant.indice > 0.75);
  for (const n of [8, 12, 17, 25]) {
    const c = await reduite(n);
    assert.deepEqual([c.alerte, c.motif_conseille, mention(c)], ["baisse", "baisse", "Reprise après fermeture"], "J+" + n);
    assert.ok(c.indice > 0.55 && c.indice < 0.7, "J+" + n);
  }
  assert.ok(apres.indice < avant.indice);
  // Une gamme perdue depuis la réouverture reste vue malgré les ventes d'avant la fermeture.
  const gammePerdue = await unique(trouee([[9, 17]], age => age < 9 ? jour(0, 30) : jour(0, 60, 0, 60)));
  assert.deepEqual([gammePerdue.alerte, gammePerdue.gammes], ["gamme", ["glp"]]);
});
await test("Commandes plus rares après la réouverture, montants maintenus", async () => {
  // Une facture triple tous les trois jours : seuls les jours facturés manquent.
  const rares = trouee([[13, 26]], age => jour(0, age < 13 ? 600 : 200)).filter(([j]) => t - j > 12 || (t - j) % 3 === 0);
  const recents = rares.filter(([j]) => j > t - 13);
  assert.ok(recents.reduce((s, v) => s + v[1], 0) >= 13 * 200);
  const c = await unique(rares);
  assert.deepEqual([c.alerte, mention(c)], ["baisse", null]);
  assert.ok(c.indice < 0.75);
});
await test("Deux congés séparés par une période normale, le second corrigé", async () => {
  // Neuf jours puis douze, trente-cinq jours ouverts entre les deux : en cours, puis rouverte.
  for (const n of [0, 3, 8, 12]) {
    const c = await unique(trouee([[n, n + 11], [n + 47, n + 55]]));
    assert.deepEqual([c.alerte, mention(c)], [null, n ? "Reprise après fermeture" : "Fermeture possible"], "J+" + n);
  }
  const chute = await unique(trouee([[12, 23], [59, 67]], age => jour(0, age < 12 ? 60 : 200)));
  assert.equal(chute.alerte, "decrochage");
});
await test("Deux trous trop proches, rythme perdu entre les deux ou troisième trou, jugement ordinaire", async () => {
  const lire = async (trous, garder = () => true) => {
    const c = await unique(trouee(trous).filter(([j]) => garder(t - j)));
    return [c.alerte, mention(c)];
  };
  const ordinaire = ["baisse", null], corrige = [null, "Reprise après fermeture"];
  // Le premier trou est encore dans les trente jours, puis il en sort.
  assert.deepEqual(await lire([[3, 14], [29, 37]]), ordinaire);
  assert.deepEqual(await lire([[3, 14], [30, 38]]), ordinaire);
  assert.deepEqual(await lire([[3, 14], [31, 39]]), corrige);
  // Quatorze jours d'une réouverture à la dernière facture d'avant le second trou.
  assert.deepEqual(await lire([[6, 17], [32, 40]]), ordinaire);
  assert.deepEqual(await lire([[6, 17], [33, 41]]), corrige);
  // Une facture tous les cinq jours entre les deux, hors des trente derniers jours : le rythme n'a pas été tenu.
  const rare = fin => age => age < 31 || age >= fin || age % 5 === 0;
  assert.deepEqual(await lire([[6, 17], [60, 69]], rare(59)), [null, null]);
  assert.deepEqual(await lire([[6, 17], [60, 69]]), corrige);
  // Un troisième trou rouvert depuis moins de quatre-vingt-dix jours est une habitude.
  assert.deepEqual(await lire([[6, 17], [45, 53], [91, 99]]), corrige);
  assert.deepEqual(await lire([[6, 17], [45, 53], [90, 98]]), ordinaire);
  // Un premier trou rouvert depuis soixante jours ne compte plus, quel que soit le rythme.
  assert.deepEqual(await lire([[6, 17], [61, 70]], rare(60)), corrige);
});
await test("Trou en cours de douze à trente jours, silence à trente et un", async () => {
  for (const n of [12, 21, 23, 29, 30]) {
    const c = await unique(trouee([[0, n - 1]]));
    assert.deepEqual([c.alerte, c.recence, mention(c)], [null, n, "Fermeture possible"]);
  }
  const silence = await unique(trouee([[0, 30]]));
  assert.deepEqual([silence.alerte, silence.motif_conseille, mention(silence)], ["silence", "silence", null]);
  const c = await unique(trouee([[0, 11]]), ctx => { ctx.reglages.fermeture = { jours: 9, part_base: 0.75, duree_max: 10, attente: 14 }; });
  assert.equal(c.alerte, "baisse");
});
await test("Arrêt de 25 jours, seules les factures de J-54 à J-25 sont jugées", async () => {
  const c = await unique(trouee([[0, 24]], age => jour(0, ({ 25: 400, 54: 300, 55: 100 })[age] ?? 200)));
  assert.equal(mention(c), "Fermeture possible");
  assert.equal(c.base_mensuelle, 6000);
  assert.equal(c.indice, (28 * 200 + 300 + 400) / 6000);
});
await test("Arrêt de 25 jours, un avoir avant la dernière facture réduit le CA retenu", async () => {
  const c = await unique(trouee([[0, 24]], age => age === 27 ? [0, -100, -100, 0, 0, -100, 0, 1] : jour(0)));
  assert.equal(mention(c), "Fermeture possible");
  assert.equal(c.indice, (29 * 200 - 100) / 6000);
});
await test("Moins de neuf jours ouverts sur trente, trop peu pour juger", async () => {
  // Pendant le trou : quelques dernières commandes faibles, sans effet au milieu des trente jours d'avant l'arrêt.
  const enCours = n => unique(trouee([[0, n - 1]], age => jour(0, age < 30 ? 40 : 200)));
  const vingt = await enCours(21), suivant = await enCours(22);
  assert.deepEqual([vingt.alerte, suivant.alerte, mention(suivant)], ["decrochage", null, "Fermeture possible"]);
  assert.ok(suivant.indice > 0.75 && suivant.indice < 0.85);
  // Après une longue fermeture : une vraie chute est vue au neuvième jour.
  const reprise = n => unique(trouee([[n + 1, n + 25]], age => jour(0, age <= n ? 60 : 200)));
  const huit = await reprise(7), neuf = await reprise(8);
  assert.deepEqual([huit.alerte, huit.indice, mention(huit)], [null, null, "Reprise après fermeture"]);
  assert.equal(neuf.alerte, "decrochage");
});
await test("Arrêt de plus de trois semaines, les trente jours qui le précèdent jugés à la place", async () => {
  for (const n of [21, 22, 25, 30]) {
    // Achats au tiers depuis quarante jours, puis arrêt : l'alerte ne s'efface pas avant le silence.
    const chute = await unique(trouee([[0, n - 1]], age => jour(0, age < n + 40 ? 66 : 200)));
    assert.deepEqual([chute.alerte, chute.plan_conseille, mention(chute)], ["decrochage", "reconquete", "Fermeture possible"], n + " jours");
    const normale = await unique(trouee([[0, n - 1]]));
    assert.deepEqual([normale.alerte, mention(normale)], [null, "Fermeture possible"], n + " jours");
    assert.ok(Math.abs(normale.indice - 1) < 0.001, n + " jours");
  }
  // Base sous 2 000 € par mois : une gamme arrêtée avant la fermeture reste signalée.
  const gammePerdue = await unique(trouee([[0, 24]], age => age < 65 ? jour(0, 10) : jour(0, 95, 10, 85)));
  assert.deepEqual([gammePerdue.alerte, gammePerdue.gammes], ["gamme", ["glp"]]);
  // Second de deux congés : jugé depuis la première réouverture comprise (400 € ce jour-là), sans les jours fermés avant.
  const second = await unique(trouee([[0, 22], [40, 59]], age => jour(0, age === 39 ? 400 : 200)));
  assert.deepEqual([second.alerte, mention(second)], [null, "Fermeture possible"]);
  assert.ok(Math.abs(second.indice - (3600 / 17) / (14200 / 90)) < 0.001);
});
await test("Fermeture tombée dans la base, attendu ramené aux jours ouverts", async () => {
  // Congé de vingt-deux jours, rouverte depuis vingt-cinq : dix-sept jours fermés sont dans la base.
  const reprise = (montant, avant = 200, preparer) => unique([jour(t - 240),
    ...trouee([[25, 46]], age => jour(0, age < 25 ? montant : avant))], preparer);
  for (const [montant, alerte, indice] of [[200, null, 1], [130, "baisse", 0.65], [102, "baisse", 0.51], [98, "decrochage", 0.49]]) {
    const c = await reprise(montant);
    assert.deepEqual([c.alerte, mention(c)], [alerte, "Reprise après fermeture"], montant + " € par jour");
    assert.ok(Math.abs(c.indice - indice) < 0.001, montant + " € par jour");
  }
  // Base trop faible pour une alerte : la reprise faible est reconnue sur le même attendu, la protection du risque est levée.
  const fort = (ctx, id) => ctx.scoresPrecedents.set(id, { risque_nuits_fort: 1 });
  assert.equal((await reprise(26, 40, fort)).motif_conseille, "risque");
  assert.equal((await reprise(40, 40, fort)).motif_conseille, null);
});
await test("Fermeture jugée aussi par gamme", async () => {
  // Base sous 2 000 € par mois : seule l'alerte de gamme peut être levée.
  const glp = trouee([[2, 22]], age => age < 30 ? jour(0, 50, 0, 50) : jour(0, 60, 0, 60));
  const c = await unique(glp);
  assert.deepEqual([c.alerte, c.gammes, mention(c)], [null, [], "Reprise après fermeture"]);
  const arret = await unique(trouee([[12, 25]], age => age < 12 ? jour(0, 60) : jour(0, 60, 0, 60)));
  assert.deepEqual([arret.alerte, arret.gammes], ["gamme", ["glp"]]);
});
await test("Ni développement ni risque après la réouverture, risque seul gardé pendant le trou", async () => {
  const fort = (ctx, id) => ctx.scoresPrecedents.set(id, { risque_nuits_fort: 1 });
  const calme = ctx => { ctx.modeles.risque = fixe(0.01); };
  const motifs = async (trous, preparer) => { const c = await unique(trouee(trous), preparer); return [c.motif_conseille, c.plan_conseille]; };
  assert.deepEqual(await motifs([[6, 19]], fort), [null, null]);
  assert.equal((await unique(trouee([[6, 19]]), fort)).risque_nuits_fort, 2);
  assert.deepEqual(await motifs([[6, 19]], calme), [null, null]);
  assert.deepEqual(await motifs([[0, 11]], fort), ["risque", "reconquete"]);
  assert.deepEqual(await motifs([[0, 11]], calme), [null, null]);
  // Base trop faible pour une alerte : des achats qui ne reviennent pas lèvent la protection.
  const faible = [jour(t - 240), ...trouee([[13, 26]], age => jour(0, age < 13 ? 20 : 40))];
  assert.deepEqual([(await unique(faible, fort)).motif_conseille, (await unique(faible, calme)).motif_conseille], ["risque", "potentiel"]);
  // Le trou sorti des trente jours, la protection cesse.
  assert.deepEqual(await motifs([[31, 44]], fort), ["risque", "reconquete"]);
  assert.deepEqual(await motifs([[31, 44]], calme), ["potentiel", "developpement"]);
});
await test("Trou des premiers mois sans mention de fermeture", async () => {
  const c = await unique([...mois(10, 200, 20), ...mois(5)]);
  assert.deepEqual([c.etape_vie, c.motif_conseille, mention(c)], ["demarrage", "demarrage", null]);
  // Une facture par jour depuis cinquante-neuf puis soixante jours, sauf aux âges 5 à 20.
  const recente = anciennete => unique(trouee([[5, 20]]).filter(([j]) => t - j <= anciennete));
  assert.equal(mention(await recente(59)), null);
  assert.equal(mention(await recente(60)), "Reprise après fermeture");
});
await test("Indice médian du panel initial, seuil de 30, plan et arrêt inclus", () => {
  const series = new Map(suite(29, i => [i, etablies(100)]));
  assert.equal(indiceMarche(series, t, t, "fond"), null);
  series.set(29, mois(91,200,30));
  series.set(30, mois(120,500));
  assert.equal(indiceMarche(series, t, t, "fond"), 0.5);
  assert.equal(indiceMarche(series, t, t+30, "ensemble"), 0);
  assert.equal(indiceMarche(series, t, t, "chers"), null);
  const panel = suite(30, () => gamme);
  assert.equal(indiceMarche(panel,t,t,"glp"),0);
});
await test("Règle calibrée, seuils et absence de table", async () => {
  for (const [f,niveau] of [[0.04,"faible"],[0.05,"moyen"],[0.2,"fort"]]) {
    const c = await unique(etablies(), ctx => { ctx.modeles.risque = { ...fixe(0.8, f), fiable: false }; });
    assert.equal(c.risque, f);
    assert.equal(c.risque_niveau, niveau);
    assert.equal(c.risque_frequence, f);
    assert.deepEqual(c.modeles.risque, { source: "regle", regle: Math.log(0.1) });
  }
  const c = await unique(etablies(), (ctx,id) => {
    for (const m of Object.values(ctx.modeles)) if (m.mesures) delete m.mesures.tranches;
    ctx.scoresPrecedents.set(id, { risque_nuits_fort: 4 });
  });
  assert.deepEqual([c.risque,c.risque_frequence,c.risque_niveau,c.croissance,c.demarrage],[null,null,null,null,null]);
  assert.equal(c.motif_conseille,"potentiel");
  assert.equal(c.modeles.enjeu.probabilite,0.3);
  assert.equal((await unique(petite, ctx => { ctx.modeles = {}; })).enjeu,null);
});
await test("Développement par écart puis règle, deux familles, produits délégués", async () => {
  const ctx = contexte();
  ctx.plans[0].reglages.taille_max = 1;
  ctx.modeles.croissance.fiable = false;
  delete ctx.modeles.gains;
  const a = ajouter(ctx, [jour(t-200),...mois(5,100,40),...mois(5,100)]);
  const b = ajouter(ctx, [jour(t-200),...mois(5,50,40),...mois(5,100)]);
  const voisin = ajouter(ctx, [jour(t-200),...mois(6,200)]);
  for (let i = 0; i < 8; i++) ajouter(ctx, [jour(t-200),...mois(7,200)]);
  ctx.achats.set(voisin,new Map([["2027-03",new Map([[1,1],[2,1],[3,1]])]]));
  ctx.produits = new Map([[1,{ nom:"Produit fictif", tva:20, cip:"2990001" }],[2,{ nom:"Produit exclu", tva:20 }],[3,{ nom:"Inconnu", tva:null }]]);
  await calculerScores(ctx);
  const c = ctx.scores.get(b);
  assert.equal(ctx.scores.get(a).plan_conseille,null);
  assert.equal(c.plan_conseille,"developpement");
  assert.equal(c.enjeu,0.25 * 900 * 0.6);
  assert.equal(c.modeles.enjeu.formule,"hypothese_depart");
  assert.deepEqual(c.ecart_detail.map(e => e.famille),["ensemble","fond"]);
  assert.deepEqual(c.produits.map(p => p.id),[1]);
  assert.deepEqual(ctx.scores.get("fiche4").ecart_detail,[]);
  ctx.modeles.croissance = {};
  ctx.seriesParCompte.set(a, [jour(t-200), ...mois(5,60)]);
  await calculerScores(ctx);
  assert.equal(ctx.scores.get(a).plan_conseille,"developpement");
});
await test("1 200 pharmacies et 1 200 résultats de la veille", async () => {
  const ctx = contexte();
  for (let i = 0; i < 1200; i++) ctx.scoresPrecedents.set(ajouter(ctx, petite), { risque_nuits_fort: i });
  const { scores } = await calculerScores(ctx);
  assert.equal(scores.length,1200);
  assert.ok(scores.every(c => c.risque === 0.2));
  assert.deepEqual(scores.at(-1).modeles.risque,{ source:"modele" });
  assert.equal(scores.at(-1).risque_nuits_fort,1200);
});

for (const [graine, options] of [[17,{ horizon:45 }],[27,{ horizon:56,variables:2,l2:10 }],[37,{ horizon:90,moisEssai:9,minPositifs:10 }]]) {
  await test("Parité de l’essai glissant, graine " + graine, () => {
    const alea = hasard(graine);
    const obs = suite(2400,i => {
      const x = [alea(),alea(),alea()];
      return { t:t-800+Math.floor(i/3), id:i%43, x, regle:x[0], y:Number(alea()<x[1]) };
    });
    const param = { ...options, fin:t };
    const { mesures } = ml.entrainerEtEvaluer(obs,param);
    const scores = scoresEssai(obs,param);
    assert.ok(scores.length && scores.length === mesures.essais);
    assert.ok(Math.abs(ml.auc(scores.map(o=>o.s),scores.map(o=>o.y))-mesures.auc) <= 0.001);
    for (const o of scores) assert.deepEqual(Object.keys(o).sort(),["id","regle","s","t","y"]);
  });
}

for (const [motif, graine, type, n, fiable] of [
  ["sept pharmacies positives",1,0,7,false], ["huit pharmacies positives",1,0,8,true],
  ["AUC inférieure à 0,60",4,1,20,false], ["règle meilleure",2,2,20,false],
  ["rappel en tête insuffisant",3,2,20,false], ["écart de 0,01 admis",5,2,20,true]
]) await test("Fiabilité du risque, " + motif, async () => {
  const { ctx,premier } = await apprentissage();
  const alea = hasard(graine);
  for (let i=0;i<20;i++) {
    const l=[];
    for (let j=premier;j<=t;j+=4) {
      if (type===0 && (alea()<0.05 || (i<n && (j-premier+5*i)%130>=64))) continue;
      if (type===1 && alea()<0.16) { j+=48; continue; }
      if (type===2 && alea()<0.13) { j+=Math.floor(alea()*80); continue; }
      l.push(jour(j,250+Math.round(alea()*100)));
    }
    ajouter(ctx,l,800);
  }
  await entrainerModeles(ctx);
  const m=ctx.modeles.risque.mesures;
  assert.ok(m.positifs_essai>=10);
  if (type===0) assert.equal(m.pharmacies_positives_essai,n);
  else assert.ok(m.pharmacies_positives_essai>=8);
  assert.equal(m.auc>=0.6,type!==1);
  assert.equal(m.auc>=m.auc_regle-0.01,graine!==2);
  assert.equal(m.rappel_5>=m.rappel_5_regle-0.01,graine!==3);
  assert.equal(m.fiable,fiable);
  assert.equal(ctx.modeles.risque.fiable,fiable);
});

await test("Censure au premier blocage, dernière photo entièrement observable", async () => {
  const { ctx,premier } = await apprentissage();
  const l = [];
  for (let j=premier;j<=t;j+=4) l.push(jour(j));
  const id = ajouter(ctx,l,800);
  const limite = premier+150+7*12+45;
  ctx.fiches.get(1).etat="bloquee";
  ctx.fiches.get(1).depuis=ctx.comptes.get(id).sans_cip_depuis=ml.dateDe(limite);
  await entrainerModeles(ctx);
  assert.equal(ctx.modeles.risque.mesures.observations,12);
  assert.equal(ctx.modeles.risque.mesures.positifs,0);
});

await test("Blocage ancien constaté au premier passage, silence jamais appris", async () => {
  const { ctx,premier } = await apprentissage();
  const l = [], fin = premier+150+7*12+45;
  for (let j=premier;j<=fin;j+=3) l.push(jour(j));
  // Un avoir postérieur à la dernière facture ne prolonge pas l'histoire observée.
  ajouter(ctx,[...l,jour(fin+40,-50)],800);
  Object.assign(ctx.fiches.get(1),{ etat:"bloquee", depuis:date });
  await entrainerModeles(ctx);
  const m = ctx.modeles.risque.mesures;
  assert.deepEqual([m.observations,m.positifs],[13,0]);
  for (const motif of ["silence","perdue","essai"])
    assert.ok(ctx.modeles.retours.parametres.filter(g=>g.motif===motif).every(g=>g.effectif===0),motif);
  // Une pharmacie silencieuse mais non bloquée reste apprise.
  const temoin = await apprentissage();
  ajouter(temoin.ctx,l,800);
  await entrainerModeles(temoin.ctx);
  assert.ok(temoin.ctx.modeles.risque.mesures.positifs>0);
  assert.ok(temoin.ctx.modeles.retours.parametres.some(g=>g.motif==="perdue" && g.effectif>0));
});

async function apprentissage() {
  const ctx = contexte();
  const banc = await creerBancCrm({ date:new Date(date) });
  ctx.stock = creerStockCrm(banc.deps);
  const fichiers = new Map(), ecrits = [], lectures = [], detail = [];
  const premier = ml.jourIndex("2025-03-01");
  ctx.series = {
    manifeste: async () => ({ mois:{ "2025-03":{} } }),
    lireModele: async nom => fichiers.get(nom),
    ecrireModele: async (nom,parametres) => {
      ecrits.push(nom);
      const empreinte = String(ecrits.length).padStart(64,"0");
      fichiers.set(nom, { empreinte, parametres: structuredClone(parametres) });
      return { empreinte };
    }
  };
  ctx.lireLignes = async ({ depuis,jusqua }) => {
    lectures.push([depuis,jusqua]);
    const a = ml.jourIndex(depuis), b = ml.jourIndex(jusqua);
    return detail.filter(([j]) => j>=a && j<=b);
  };
  Object.defineProperty(ctx,"achats",{ configurable:true, get() { throw new Error("Achats récents lus pendant l’apprentissage"); } });
  ctx.etat = { volumesVerifies:true };
  return { ctx, tables:banc.tables, fichiers, ecrits, lectures, detail, premier };
}

await test("Population, censure, activités hors témoin, mesures distinctes et calibrage", async () => {
  const { ctx,tables,premier,lectures,detail } = await apprentissage();
  const alea = hasard(78);
  const obs = [];
  for (let i=0; i<43; i++) {
    const l = [];
    for (let j=premier; j<=t; j+=4) if (alea()>0.05 && (i>=12 || (j-premier+5*i)%130 < 64))
      l.push(jour(j, 250 + Math.round(alea()*100)));
    const id = ajouter(ctx,l,800);
    if (i===39) ctx.comptes.get(id).departement="13";
    if (i===40) ctx.comptes.get(id).statut="hors_cible";
    if (i===41) ctx.fiches.get(i+1).etat="bloquee";
    if (i===42) ctx.comptes.get(id).archive=true;
    if (i===38 || i===37) {
      tables.crm_plan_inscriptions.push({ id, compte_id:id, temoin:i===37 });
      for (let j=premier;j<=t;j+=30) tables.crm_activites.push({ id:id+j, statut:"fait", inscription_id:id,
        realise_at:ml.dateDe(j)+"T12:00:00Z" });
    }
    for (const [j] of l) detail.push([j,i+1,1,1,50]);
    if (i>=38) continue;
    for (let j=premier+150;j<=t;j+=7) {
      const tr = ml.traitsRisque(l,j);
      if (tr) obs.push({ id,t:j,x:tr.x,regle:tr.regle,y:ml.etiquetteSilence(l,j,t) });
    }
  }
  const { modeles } = await entrainerModeles(ctx);
  assert.equal(modeles.length,9);
  assert.equal(lectures.length,25);
  assert.ok(lectures.every(([a,b]) => a.slice(0,7)===b.slice(0,7)));
  const { mesures:m,parametres } = ctx.modeles.risque;
  assert.equal(m.pharmacies,38);
  assert.equal(m.pharmacies_positives,12);
  obs.sort((a,b)=>a.t-b.t);
  const scores = scoresEssai(obs,{ horizon:45,fin:t,variables:parametres.moyennes.length });
  assert.equal(m.essais,scores.length);
  assert.equal(m.pharmacies_essai,new Set(scores.map(o=>o.id)).size);
  assert.equal(m.pharmacies_positives_essai,new Set(scores.filter(o=>o.y).map(o=>o.id)).size);
  assert.ok(m.positifs_essai>m.pharmacies_positives_essai);
  assert.deepEqual(m.quartiles,[0.25,0.5,0.75].map(q=>ml.quantile(scores.map(o=>o.s),q)));
  assert.equal(m.positifs_essai,scores.filter(o=>o.y).length);
  assert.equal(m.essai.positifs,m.pharmacies_positives_essai);
  for (const [cle,champ] of [["s","modele"],["regle","regle"]]) {
    const tete = [...scores].sort((a,b)=>b[cle]-a[cle]).slice(0,Math.round(scores.length*0.05));
    assert.equal(m.essai["reperes_"+champ],new Set(tete.filter(o=>o.y).map(o=>o.id)).size);
    assert.equal(m.essai.taille_tete,tete.length);
    assert.equal(m.tranches[champ].reduce((n,g)=>n+g.effectif,0),scores.length);
    for (const g of m.tranches[champ]) {
      assert.deepEqual(Object.keys(g).sort(),["a","de","effectif","frequence","positifs"]);
      assert.ok(g.effectif>=30);
      assert.equal(g.frequence,ml.estimerTaux(g.positifs,g.effectif).taux);
    }
  }
  assert.deepEqual(m.tranches.modele.map(g=>g.effectif),m.tranches.regle.map(g=>g.effectif));
  for (const nom of ["risque","baisse","croissance","demarrage"]) {
    const v = ctx.modeles[nom].mesures;
    assert.equal(v.fiable,v.positifs_essai>=10 && v.auc>=0.6 && v.auc>=v.auc_regle-0.01 &&
      v.pharmacies_positives_essai>=8 && (nom==="demarrage" || v.rappel_5>=v.rappel_5_regle-0.01));
  }
  assert.ok(!JSON.stringify(m).includes("fiche"));
});

await test("Références à 60 jours, même trait à la photo et au calcul", async () => {
  const { ctx, detail, premier } = await apprentissage();
  const photo = premier+240+14*20;
  const lignes = [[photo-60,1,1,1,100],[photo-59,1,2,1,1],[photo,1,3,1,10],[photo,1,2,1,50],
    [photo,1,4,1,-1],[photo,1,5,1,0],[photo+1,1,6,1,1]];
  assert.equal(referencesA(lignes,photo),2);
  assert.equal(referencesA(lignes,ml.dateDe(photo)),2);
  const alea = hasard(51);
  const nombre = [];
  for (let i=0;i<22;i++) {
    const l = [];
    for (let j=premier;j<=t;j+=5) l.push(jour(j,alea()<0.1?3000:100));
    ajouter(ctx,l);
    if (i===0) detail.push(...lignes);
    for (let j=premier+240;j<=t-90;j+=14)
      nombre.push(Math.log1p(referencesA(i ? [] : lignes,j)));
  }
  await entrainerModeles(ctx);
  const m = ctx.modeles.croissance.parametres;
  assert.ok(m);
  assert.ok(Math.abs(m.moyennes[5]-nombre.reduce((s,n)=>s+n,0)/nombre.length)<1e-10);
  delete ctx.achats;
  ctx.date=ml.dateDe(photo);
  ctx.modeles.croissance={ ...fixe(0.5),parametres:{ poids:[0,0,0,0,0,0,1],moyennes:Array(6).fill(0),ecarts:Array(6).fill(1) } };
  const { scores } = await calculerScores(ctx);
  assert.equal(scores[0].croissance,Number(ml.sigmoide(Math.log1p(2)).toFixed(4)));
});
await test("Affinité pondérée sur les trois mois complets", async () => {
  const { ctx,detail } = await apprentissage();
  const achats = new Map();
  for (let i=0;i<85;i++) {
    const id = ajouter(ctx,[]);
    const a = new Map();
    achats.set(id,a);
    for (const mois of ["2026-09","2026-11","2026-12","2027-01","2027-02","2027-03"]) {
      const produits = [1,2,3,i%2?4:5];
      if (i<12 || mois>="2027-01" && i<22 || mois>="2027-02" && i<35 || mois>="2027-03" && i<53) produits.push(6);
      if (i%3===0) produits.push(7);
      a.set(mois,new Map(produits.map(p=>[p,1])));
      for (const p of produits) detail.push([ml.jourIndex(mois+"-03"),i+1,p,1,5]);
    }
  }
  await entrainerModeles(ctx);
  const m = ctx.modeles.affinite.mesures;
  assert.deepEqual(m.periodes,["2027-01","2026-12","2026-11"]);
  const essais = m.periodes.map(mois=>ml.evaluerAffinite(achats,mois));
  assert.ok(essais.every(e=>e.nouvelles_acheteuses>=8));
  for (const cle of ["auc","auc_regle","rappel_cible","rappel_hasard"])
    assert.equal(m[cle],essais.reduce((s,e)=>s+e[cle]*e.nouvelles_acheteuses,0)/essais.reduce((s,e)=>s+e.nouvelles_acheteuses,0));
  assert.equal(m.fiable,m.auc>=0.6 && m.auc>=m.auc_regle-0.01 && m.rappel_cible>m.rappel_hasard);
});
await test("Retours à 90 jours, activation à 30, fusion par motif et absence de cas", async () => {
  const { ctx } = await apprentissage();
  for (let i=0;i<80;i++) {
    ajouter(ctx,[],300);
    if (i<40) ctx.fiches.get(i+1).premiere_facture=ml.dateDe(t-240);
  }
  await entrainerModeles(ctx);
  const lignes = ctx.modeles.retours.parametres;
  for (const motif of ["inscrite_recente","inscrite_tiede","inscrite_ancienne"]) {
    const retour = lignes.filter(g=>g.motif===motif);
    assert.deepEqual(retour.map(g=>[g.de,g.a]),[[0,7],[8,14],[15,30],[31,60],[61,90],[91,180]]);
    assert.deepEqual([retour[0].effectif,retour[0].positifs,retour[0].attendu],[80,40,0.5]);
    assert.equal(retour[5].attendu,0);
  }
  assert.equal(ctx.modeles.activation.parametres[0].probabilite,0);
  assert.equal(lignes.find(g=>g.motif==="gamme").attendu,null);
  const petit = await apprentissage();
  for (let i=0;i<20;i++) ajouter(petit.ctx,[],300);
  await entrainerModeles(petit.ctx);
  const tranches = petit.ctx.modeles.retours.parametres.filter(g=>g.motif==="inscrite_tiede");
  assert.ok(tranches.length<6 && tranches.every(g=>g.effectif>=30 && g.motif==="inscrite_tiede"));
});
await test("Sept jours, conservation, empreinte, tables figées et conflit F3", async () => {
  const { ctx,tables,ecrits,fichiers } = await apprentissage();
  ajouter(ctx,petite);
  await entrainerModeles(ctx);
  ecrits.length=0;
  ctx.aujourdhui=ml.dateDe(t+7);
  await entrainerModeles(ctx);
  assert.equal(ecrits.length,0);
  const ancien = tables.crm_modeles.find(m=>m.nom==="risque");
  ancien.fiable=true;
  fichiers.get("risque").parametres=fixe(0.4).parametres;
  ctx.aujourdhui=ml.dateDe(t+8);
  await entrainerModeles(ctx);
  assert.ok(ecrits.includes("baisse"));
  for (const nom of ["risque","activation","retours"]) assert.ok(!ecrits.includes(nom));
  assert.ok(ctx.modeles.risque.fiable && ctx.modeles.risque.mesures.conserve);
  assert.equal(ctx.modeles.risque.entraine_le,date);
  delete ctx.achats;
  const { effectifs } = await calculerScores(ctx);
  assert.equal(effectifs.modeles_conserves.risque,date);
  assert.equal(ancien.mesures.conserve,undefined);
  assert.equal(tables.crm_modeles.filter(m=>m.nom==="risque").length,1);
  ctx.aujourdhui=date;
  fichiers.get("risque").empreinte="invalide";
  await entrainerModeles(ctx);
  assert.equal(ctx.modeles.risque.fiable,false);
  ecrits.length=0;
  ctx.entrainer=true;
  await entrainerModeles(ctx);
  assert.ok(ecrits.includes("risque"));
  assert.ok(!ecrits.includes("retours"));
  const conflit=await apprentissage();
  const activer = conflit.ctx.stock.activerModele;
  conflit.ctx.stock.activerModele=async m=>{
    if (m.fige) throw Object.assign(new Error("Figée"),{status:409});
    return activer(m);
  };
  await entrainerModeles(conflit.ctx);
});


await test("Références refaites avant tout plan, puis figées au premier démarrage", async () => {
  const { ctx,tables } = await apprentissage();
  const active = nom => tables.crm_modeles.find(m=>m.nom===nom && m.actif);
  // Moins de trente cas : les six tranches d'âge sont fusionnées en une.
  const effectif = () => active("retours").mesures.table.find(g=>g.motif==="inscrite_recente").effectif / 6;
  ctx.plans = ["reconquete","developpement"].map(code=>({ code,etat:"preparation",reglages:{} }));
  ctx.reglages.service_le = date;
  ajouter(ctx,[],300);
  const doublon = ajouter(ctx,[],300);
  await entrainerModeles(ctx);
  assert.deepEqual([effectif(),active("retours").fige,active("activation").fige],[2,false,false]);
  // Une exclusion saisie après coup est prise au recalcul demandé.
  ctx.comptes.get(doublon).statut = "hors_cible";
  await entrainerModeles(ctx);
  assert.equal(effectif(),2);
  ctx.entrainer = true;
  await entrainerModeles(ctx);
  assert.deepEqual([effectif(),active("retours").numero,active("retours").fige],[1,2,false]);
  ctx.entrainer = false;
  ctx.plans[0].etat = "actif";
  const etat = () => [active("retours").numero,active("retours").fige,active("activation").fige];
  // Nuit coupée, suspendue ou sans comparaison : les tables restent en place, non figées.
  for (const anomalie of [{ coupeCircuit:true },{ suspendu:true },{ volumesVerifies:false }]) {
    ctx.etat = { volumesVerifies:true,...anomalie };
    await entrainerModeles(ctx);
    assert.deepEqual(etat(),[2,false,false],JSON.stringify(anomalie));
  }
  // Même due, une table n'est pas refaite sur des ventes incomplètes.
  ctx.etat = { volumesVerifies:true,coupeCircuit:true };
  ctx.aujourdhui = ml.dateDe(t+8);
  await entrainerModeles(ctx);
  assert.deepEqual([...etat(),active("risque").numero],[2,false,false,2]);
  // Volumes non vérifiés : les autres calculs se refont, les références attendent.
  ctx.etat = { volumesVerifies:false };
  await entrainerModeles(ctx);
  assert.deepEqual([...etat(),active("risque").numero],[2,false,false,3]);
  // Demandée par l'administrateur, elle est refaite sans être figée.
  ctx.entrainer = true;
  await entrainerModeles(ctx);
  assert.deepEqual(etat(),[3,false,false]);
  ctx.entrainer = false;
  ctx.aujourdhui = date;
  ctx.etat = { volumesVerifies:true };
  await entrainerModeles(ctx);
  assert.deepEqual(etat(),[4,true,true]);
  ctx.entrainer = true;
  ctx.plans[0].etat = "en_pause";
  await entrainerModeles(ctx);
  assert.deepEqual([active("retours").numero,active("activation").numero,active("risque").numero],[4,4,5]);
});

await test("Affinité fiable, classement brut et cinq produits autorisés au plus", async () => {
  const ctx=contexte(), id=ajouter(ctx,petite);
  ctx.achats.set(id,new Map([["2027-03",new Map([[1,1]])]]));
  const proches=[];
  for (let p=1;p<=10;p++) {
    ctx.produits.set(p,{nom:p===9?"Produit exclu":"Produit fictif "+p,cip:"29900"+String(p).padStart(2,"0"),tva:p===10?null:20});
    proches.push([p,[[1,p/10]]]);
  }
  ctx.modeles.affinite={fiable:true,parametres:{proches}};
  await calculerScores(ctx);
  assert.deepEqual(ctx.scores.get(id).produits.map(p=>p.id),[8,7,6,5,4]);
});
await test("Inscriptions closes sans témoins, résultat net signé et ordre des motifs", async () => {
  const {ctx,tables}=await apprentissage();
  for (const [motif,statut,temoin] of [["baisse","reussi",false],["silence","sans_effet",false],["silence","reussi",true]]) {
    tables.crm_plan_inscriptions.push({id:motif+statut,plan:"reconquete",sortie:date,motif,statut,temoin,attendu:0.6,resultat:{contact_le:date}});
  }
  tables.crm_plan_inscriptions.push({id:"sans_action",plan:"reconquete",sortie:date,motif:"perdue",statut:"sorti",temoin:false,attendu:0.9});
  await entrainerModeles(ctx);
  const gestes=ctx.modeles.gestes.parametres;
  assert.deepEqual(gestes.map(g=>g.motif),["silence","baisse"]);
  assert.deepEqual(gestes.map(g=>g.net),[-0.6,0.4]);
  assert.equal(gestes[0].taux,ml.estimerTaux(0,1).taux);
});
await test("Fiche absente au premier constat et nuits fortes sans double comptage", async () => {
  const ctx=contexte(), id=ajouter(ctx,petite);
  const [ancien]=(await calculerScores(ctx)).scores;
  ctx.scoresPrecedents.set(id,{...ancien,date_calcul:date,passage_id:"passage"});
  await calculerScores(ctx);
  assert.equal(ctx.scores.get(id).risque_nuits_fort,1);
  ctx.fiches.get(1).etat="inconnu";
  await calculerScores(ctx);
  assert.deepEqual(ctx.scores.get(id),ancien);
});
await test("Âges des inscrites sans compte, seuils et absence de création", async () => {
  const ctx=contexte();
  for (const age of [0,7,8,14,15,30,31,60,61,90,91,180,181]) ctx.fiches.set(age+1,{etat:"eligible",inscrit_le:ml.dateDe(t-age)});
  const { effectifs,scores } = await calculerScores(ctx);
  assert.deepEqual(effectifs.inscrites,{7:2,14:2,30:2,60:2,90:2,180:2,a_trier:1});
  assert.equal(scores.length,0);
});
const instant = new Date("2027-03-31T12:00:00Z");
async function api(schemaLot = true) {
  const b = await creerBancCrm({ date:instant, schemaLot });
  const stock = creerStockCrm(b.deps), appels = [];
  const etat = { terminee:true, fenetres_faites:[0,1], total:13 };
  const modules = { series:{ creerSeriesCrm:()=>({ sante:async()=>({ mois:[], dernier_jour_complet:date }),lireEtat:async()=>etat }) },
    canaux:{ derniersContacts:async ({compte_id,limite})=>{
      appels.push({compte_id,limite});
      return suite(6,()=>({le:date,canal:"telephone",origine:"plan",titre:"Contact fictif",resultat_code:"joint",par:"test@banc.test"}));
    }, suspendreEnvois:async()=>{ appels.push("suspension"); return {annonces_annulees:2}; } } };
  const deps = { ...b.deps,modules,fetch:async (url,opts)=>{
    assert.ok(url.endsWith("/crm-moteur-background"));
    appels.push(JSON.parse(opts.body));
    return {ok:true};
  } };
  const action = (verbe,corps={},options={})=>traiter({ verbe, b:corps, deps, stock,
    maintenant:deps.maintenant, u:{...b.utilisateurs.admin,role:"admin"},...options });
  return { action, etat, appels, stock, tables:b.tables, traces:b.appels };
}
await test("Schéma absent", async () => {
  const { action } = await api(false);
  assert.deepEqual(await action("etat"),{donnees:{schema:false}});
});
await test("État, toutes les alertes dans l’ordre et dernier bilan terminé", async () => {
  const { action,tables,etat } = await api();
  const lire = async () => (await action("etat")).donnees;
  assert.equal((await lire()).comptes_crees,0);
  const codes = "reprise_bloquee coupe_circuit series_en_retard sorties_en_masse entrees_en_masse sans_responsable memoire journal_lourd mois_lourd".split(" ");
  const fin = "2027-03-31T10:00:00Z";
  const nuit = { mode:"nuit",statut:"termine",debut:fin,fin,bilan:{etapes:[
    {etape:"comptes",statut:"ok",code:null,duree_ms:15,compteurs:{crees:21}}],signalements:[...codes].reverse()} };
  tables.crm_moteur_passages.push(nuit);
  nuit.bilan.effectifs={modeles_conserves:{risque:date}};
  tables.crm_modeles.push({nom:"risque",actif:true,fiable:true,entraine_le:date,mesures:{essai:{positifs:15}}});
  const d = await lire();
  assert.equal(d.reprise.fenetres_faites,2);
  assert.equal(d.comptes_crees,21);
  assert.equal(d.modeles[0].essai.positifs,15);
  assert.equal(d.modeles[0].conserve,true);
  assert.ok(!("compteurs" in d.dernier.etapes[0]));
  for (const code of codes) {
    assert.deepEqual((await lire()).alerte,{niveau:"orange",code});
    nuit.bilan.signalements.pop();
  }
  assert.equal((await lire()).alerte,null);
  Object.assign(etat,{terminee:false,derniere_avancee:fin,lancee_le:date});
  nuit.bilan.signalements=["memoire"];
  assert.equal((await lire()).alerte.code,"reprise_interrompue");
  nuit.fin="2027-03-29T05:30:00Z";
  assert.deepEqual((await lire()).alerte,{niveau:"rouge",code:"nuit_absente"});
  tables.crm_moteur_passages.push({mode:"nuit",statut:"echec",debut:"2027-03-31T11:00:00Z"});
  assert.deepEqual((await lire()).alerte,{niveau:"rouge",code:"nuit_echec"});
  assert.equal((await lire()).comptes_crees,21);
});
await test("Compte, activité ouverte, contacts, rapprochement, masquage et ordre paginé", async () => {
  const { action,tables,appels,traces } = await api();
  const id = tables.crm_comptes[0].id;
  tables.crm_scores.push({ compte_id:id, date_calcul:date, risque_frequence:0.2 });
  tables.crm_modeles.push({nom:"risque",actif:true,mesures:{taux_de_base:0.05}});
  tables.crm_rapprochements.length=0;
  tables.crm_plan_inscriptions.push({compte_id:id,id:"ouverte",controle:{mobile:"+33600000001"}},
    {compte_id:id,id:"close",sortie:date});
  tables.crm_activites.push({compte_id:id,id:"action",origine:"plan",statut:"a_faire",inscription_id:"ouverte"});
  const lire = async () => (await action("compte",{id},{u:{role:"lecture"}})).donnees;
  const d = await lire();
  assert.ok(d.calcule);
  assert.equal(d.score.risque_taux_de_base,0.05);
  assert.equal(d.inscription.id,"ouverte");
  assert.equal(d.activite.id,"action");
  assert.equal(d.historique.length,1);
  assert.deepEqual(d.fusion,{vers:null,depuis:[]});
  assert.equal(d.doublon_possible,false);
  assert.deepEqual(appels[0],{compte_id:id,limite:5});
  assert.equal(d.derniers_contacts.length,5);
  assert.doesNotMatch(JSON.stringify(d),/mobile/);
  tables.crm_rapprochements.push({compte_propose:id,statut:"a_valider"});
  assert.equal((await lire()).doublon_possible,true);
  for (const a of traces.filter(a=>a.url.includes("crm_scores?"))) assert.equal(new URL(a.url).searchParams.get("order"),"compte_id.asc");
});
await test("Lancement, reprise confirmée, conflits des deux modes, validation stricte et aperçu", async () => {
  const { action,tables,appels } = await api();
  await assert.rejects(action("lancer",{donnees:{inconnu:true}}),{status:400});
  await assert.rejects(action("reprise",{donnees:{tout_refaire:true}}),{status:400});
  for (const verbe of ["lancer","reprise"]) {
    await assert.rejects(action(verbe,{}, {event:{headers:{host:"essai--commandes-elixir.netlify.app"}}}),{status:409});
    const donnees = verbe==="lancer"?{entrainer:true}:{tout_refaire:true,confirmation:"TOUT REFAIRE"};
    assert.deepEqual(await action(verbe,{donnees}),{statut:202,donnees:{demande:true}});
    for (const mode of ["nuit","reprise"]) {
      tables.crm_moteur_passages.push({mode,statut:"en_cours",debut:"2027-03-31T11:55:00Z"});
      await assert.rejects(action(verbe),{status:409,message:"Un calcul tourne depuis 13:55."});
      tables.crm_moteur_passages.pop();
    }
  }
  assert.deepEqual(appels,[{mode:"nuit",entrainer:true},{mode:"reprise",tout_refaire:true}]);
});
await test("Suspension, version et reprise des envois", async () => {
  const { action,stock,appels } = await api();
  const { version } = await stock.reglagesMoteur();
  assert.deepEqual((await action("suspendre",{version})).donnees,{suspendu:true,annonces_annulees:2});
  await assert.rejects(action("reprendre",{version}),{status:409});
  assert.deepEqual((await action("reprendre",{version:version+1})).donnees,{suspendu:false,annonces_annulees:0});
  assert.deepEqual(appels,["suspension"]);
});
await test("La joignabilité reste à la charge du moteur", async () => {
  const c = await unique(petite, ctx => {
    ctx.deps.modules.canaux = { joignabilite: () => assert.fail("Lecture des canaux avant publication") };
  });
  assert.deepEqual(c.joignable,{ email:0, whatsapp:false, push:false, site:false });
});

for (const [l,etape,motif] of [[etablies(),"reguliere","potentiel"],[etablies(50),"reguliere","decrochage"],
  [[],"essai_sans_suite","essai"]]) await test("Fusion et ancienneté, " + motif, async () => {
  const ctx = contexte(), id = ajouter(ctx,l);
  const ancienne = l.length ? ml.dateDe(t-700) : "2022-01-01";
  const recente = l.length ? ml.dateDe(t-20) : null;
  ctx.fiches.get(1).premiere_facture = recente;
  ctx.parOdoo.set(2,id);
  ctx.fiches.set(2,{ premiere_facture:ancienne });
  const [c] = (await calculerScores(ctx)).scores;
  assert.deepEqual([c.etape_vie,c.anciennete,c.motif_conseille],[etape,t-ml.jourIndex(ancienne),motif]);
  assert.equal(ctx.fiches.get(1).premiere_facture,recente);
  assert.equal(calcul.premiereFactureCompte(ctx,id),ancienne);
});
await test("Fusion, historique des ouvertures et première facture visible dans la série", async () => {
  const { ctx } = await apprentissage();
  const id = ajouter(ctx,mois(121),200);
  ctx.fiches.get(1).premiere_facture = ml.dateDe(t-20);
  ctx.parOdoo.set(2,id);
  ctx.fiches.set(2,{ premiere_facture:ml.dateDe(t-400) });
  await entrainerModeles(ctx);
  assert.equal(ctx.modeles.activation.parametres[0].effectif,0);
  assert.equal(ctx.modeles.retours.parametres.find(g=>g.motif==="inscrite_recente").effectif,0);
  const c = await unique(etablies(), ctx => { ctx.fiches.get(1).premiere_facture = ml.dateDe(t-20); });
  assert.equal(c.anciennete,120);
});

for (const [nom,l,n,k,poids,phrase] of [
  ["risque",mois(121,200,1),10,0,5,"Le délai depuis la dernière commande compte dans la prévision."],
  ["baisse",etablies(100),10,3,-5,"Le montant des commandes évolue ces dernières semaines."],
  ["croissance",petite,ml.NOMS_CROISSANCE.length,2,5,"La fréquence des commandes a changé."],
  ["demarrage",mois(22),ml.NOMS_DEMARRAGE.length,0,-5,"Le nombre de jours facturés compte dans la prévision."]
]) await test("Raisons du modèle fiable " + nom, async () => {
  const c = await unique(l,(ctx,id) => {
    const parametres = { poids:Array(n+1).fill(0), moyennes:Array(n).fill(0), ecarts:Array(n).fill(1) };
    parametres.poids[k+1] = poids;
    ctx.modeles[nom].parametres = parametres;
    if (nom==="risque") ctx.scoresPrecedents.set(id,{ risque_nuits_fort:1 });
  });
  assert.equal(c.modeles[nom].source,"modele");
  assert.equal(c.motif_conseille,nom==="croissance" ? "potentiel" : nom);
  if (nom==="baisse") assert.equal(c.alerte,"baisse");
  assert.ok(c.raisons.includes(phrase));
  assert.ok(c.raisons.length>=2 && c.raisons.length<=4);
});

await test("Une reprise exige une alerte écartée et une nouvelle commande", async () => {
  for (const l of [[jour(t-1)],suite(31,i=>jour(t-360+i*12,1200)),mois(121,200,15)]) {
    const c = await unique(l);
    assert.equal(c.alerte,null);
    assert.ok(!c.raisons.includes("Reprise après fermeture"));
  }
  for (const trou of [8,9]) {
    const c = await unique([...mois(91,200,30),...mois(23-trou,200,7+trou),...mois(7)]);
    assert.equal(c.alerte,trou===9 ? null : "baisse");
    assert.equal(c.raisons.includes("Reprise après fermeture"),trou===9);
  }
});
await test("Accords des âges, récences et jours facturés", async () => {
  for (const n of [0,1,2]) {
    const duree = ["0 jour.","1 jour.","2 jours."][n];
    assert.ok((await unique([],undefined,n)).raisons.includes("Fiche ouverte depuis "+duree));
    assert.ok((await unique([jour(t-n)])).raisons.includes(n ? "Aucune commande depuis "+duree : "Dernière commande le jour du calcul."));
    const c = await unique([jour(t-210),...mois(n)]);
    assert.ok(c.raisons.includes(["Aucun jour facturé","1 jour facturé","2 jours facturés"][n]+" sur les trente derniers jours."));
  }
});
await test("Nuit forte après un jour manqué", async () => {
  const c = await unique(petite,(ctx,id)=>ctx.scoresPrecedents.set(id,{ date_calcul:ml.dateDe(t-2), risque_nuits_fort:4 }));
  assert.equal(c.risque_nuits_fort,1);
  assert.equal(c.motif_conseille,"potentiel");
});

await test("Activation, trente jours révolus à chaque seuil", async () => {
  const {ctx} = await apprentissage();
  for (let i=0;i<50;i++) ajouter(ctx,[jour(t-17)],37);
  for (let i=0;i<150;i++) ajouter(ctx,[],8);
  await entrainerModeles(ctx);
  assert.deepEqual(ctx.modeles.activation.parametres.slice(0,2),[
    { seuil:7,effectif:50,probabilite:1 },{ seuil:14,effectif:0,probabilite:0 }]);
});
await test("Tables figées avant la mise en service", async () => {
  const {ctx} = await apprentissage();
  ctx.reglages.service_le = ml.dateDe(t-200);
  ajouter(ctx,[jour(t-280)],300);
  ajouter(ctx,[jour(t-180)],200);
  await entrainerModeles(ctx);
  assert.equal(ctx.modeles.activation.parametres[0].effectif,1);
  const g = ctx.modeles.retours.parametres.find(g=>g.motif==="inscrite_recente");
  assert.deepEqual([g.effectif,g.positifs],[2,2]);
});

await test("Magasin illisible, lectures indépendantes et alerte de nuit prioritaire", async () => {
  const { action,tables } = await api();
  const panne = () => { throw new Error("Lecture impossible"); };
  const magasin = { sante:panne,lireEtat:panne };
  const deps = { modules:{ series:{ creerSeriesCrm:()=>magasin } } };
  const lire = async () => (await action("etat",{},{deps})).donnees;
  tables.crm_moteur_passages.push({ mode:"nuit",statut:"echec",debut:date,erreur_code:"series_illisibles" });
  tables.crm_modeles.push({ nom:"risque",actif:true,mesures:{} });
  const d = await lire();
  assert.deepEqual(d.alerte,{ niveau:"rouge",code:"nuit_echec" });
  assert.equal(d.dernier.erreur_code,"series_illisibles");
  assert.ok(d.dernier.signalements.includes("series_illisibles"));
  assert.equal(d.modeles[0].nom,"risque");
  assert.equal(d.series,null);
  assert.equal(d.reprise,null);
  tables.crm_moteur_passages.length=0;
  magasin.sante = async () => ({ mois:[],dernier_jour_complet:date });
  assert.equal((await lire()).series.dernier_jour_complet,date);
  magasin.sante = panne;
  magasin.lireEtat = async () => ({ terminee:true });
  assert.equal((await lire()).reprise.terminee,true);
});

for (const [nom,decalage,horizon] of [["risque",150,45],["baisse",150,56],["croissance",240,90],["demarrage",60,90]])
  await test("Une seule activité dans la fenêtre de " + nom, async () => {
    for (const [ecart,attendu] of [[-1,1],[0,1],[1,0],[horizon,0],[horizon+1,1]]) {
      const {ctx,premier,tables} = await apprentissage();
      const photo = premier+decalage;
      ctx.date = ml.dateDe(photo+horizon+1);
      const id = ajouter(ctx,suite(decalage-59,i=>jour(premier+60+i)));
      tables.crm_plan_inscriptions.push({ id,compte_id:id,temoin:false });
      tables.crm_activites.push({ id,statut:"fait",inscription_id:id,realise_at:ml.dateDe(photo+ecart)+"T12:00:00Z" });
      const {modeles} = await entrainerModeles(ctx);
      assert.equal(modeles.find(m=>m.nom===nom).observations,attendu,"activité à J"+ecart);
    }
  });

await test("Censure du démarrage, de la croissance et valeur des installées", async () => {
  const {ctx,premier} = await apprentissage();
  for (const [i,blocage,m] of [[1,150,900],[2,330,200],[3,331,100],[4,332,50]]) {
    const id = ajouter(ctx,suite(301,j=>jour(premier+60+j,m)));
    ctx.fiches.get(i).etat = "bloquee";
    ctx.comptes.get(id).sans_cip_depuis = ml.dateDe(premier+blocage);
  }
  await entrainerModeles(ctx);
  assert.equal(ctx.modeles.croissance.mesures.observations,2);
  const d = ctx.modeles.demarrage.mesures;
  assert.deepEqual([d.observations,d.positifs,d.valeur_installee],[3,2,4500]);
});

await test("Affinité, blocage après l’achat et avant la fin de l’essai", async () => {
  const {ctx,detail} = await apprentissage();
  for (let i=1;i<=21;i++) {
    const id = ajouter(ctx,[]);
    for (const p of [1,2,3]) detail.push([ml.jourIndex("2026-11-01"),i,p,1,10]);
    if (i<=17) detail.push([ml.jourIndex(i<=8 ? "2026-11-01" : "2027-02-01"),i,4,1,10]);
    if (i===17) {
      ctx.fiches.get(i).etat = "bloquee";
      ctx.comptes.get(id).sans_cip_depuis = "2027-03-01";
    }
  }
  const {modeles} = await entrainerModeles(ctx);
  const m = modeles.find(m=>m.nom==="affinite");
  assert.equal(m.observations,20);
  assert.equal(m.mesures.nouvelles_acheteuses,17);
});

for (const [nom,decalage,horizon,cas] of [
  ["baisse",150,56,[[200,99],[200,101]]],
  ["croissance",240,90,[[200,259],[200,261],[100,149]]]
]) await test("Étiquettes de " + nom + " autour des seuils", async () => {
  const {ctx,premier} = await apprentissage();
  const photo = premier+decalage;
  ctx.date = ml.dateDe(photo+horizon);
  for (const [avant,apres] of [...cas,...suite(4,()=>[200,200])])
    ajouter(ctx,suite(90+horizon,i=>jour(photo-89+i,i<90 ? avant : apres)));
  await entrainerModeles(ctx);
  const m = ctx.modeles[nom].mesures;
  assert.deepEqual([m.observations,m.positifs],[cas.length+4,1]);
});

await test("Retours par motif, seuils et échéances de la reconquête", async () => {
  const {ctx,premier} = await apprentissage();
  const photo = premier+60;
  ctx.date = ml.dateDe(photo+66);
  for (const reussi of [true,false]) {
    const retour = jour(photo+(reussi ? 60 : 61));
    ajouter(ctx,[jour(photo-31),retour]);
    ajouter(ctx,[jour(photo-60),retour]);
    ajouter(ctx,[jour(photo-60),jour(photo),...suite(reussi ? 4 : 3,i=>jour(photo+1+i,500))]);
    // Deux commandes espacées dans la base : pas de fermeture à corriger.
    for (const montant of [2000,3600]) {
      ajouter(ctx,[jour(photo-60,17999),jour(photo-35,1),jour(photo,montant),jour(photo+60,reussi ? 5100 : 5099)]);
      ctx.fiches.get(ctx.fiches.size).premiere_facture = ml.dateDe(photo-180);
    }
    ajouter(ctx,[jour(photo-60,17999,8999,9000),jour(photo-35,1),jour(photo,6000),jour(photo+30,2000,0,reussi ? 1800 : 1799)]);
  }
  await entrainerModeles(ctx);
  const lignes = ctx.modeles.retours.parametres;
  assert.deepEqual(ctx.modeles.retours.mesures.table,lignes);
  for (const motif of ["silence","essai","decrochage","baisse","gamme","a_consolider"]) {
    const g = lignes.find(g=>g.motif===motif);
    assert.deepEqual([g.effectif,g.positifs,g.attendu],[2,1,0.5],motif);
  }
});
await test("Retour des perdues à J60, trop tard à J61", async () => {
  const {ctx,premier} = await apprentissage();
  const photo = premier+95;
  ctx.date = ml.dateDe(photo+61);
  for (const j of [60,61]) ajouter(ctx,[jour(premier,2000),jour(photo-60,1000),jour(photo+j)]);
  await entrainerModeles(ctx);
  const g = ctx.modeles.retours.parametres.find(g=>g.motif==="perdue");
  assert.deepEqual([g.effectif,g.positifs],[2,1]);
});

await test("Retours du risque, seule la période après J15 et jusqu’à J45 compte", async () => {
  const {ctx,premier} = await apprentissage();
  const serie = j => [jour(j-100),jour(j-2),jour(j-1),jour(j)];
  for (let i=0;i<30;i++) {
    const l = serie(premier+150);
    if (i<15) l.push(jour(premier+195));
    ajouter(ctx,l);
  }
  const photo = premier+150+80*7;
  for (const j of [15,45]) ajouter(ctx,[...serie(photo),jour(photo+j)]);
  await entrainerModeles(ctx);
  const g = ctx.modeles.retours.parametres.find(g=>g.motif==="risque");
  assert.deepEqual([g.effectif,g.positifs],[2,1]);
});

for (const reussites of [true,false]) await test("Gains à J90 " + (reussites ? "des seules réussites" : "sans réussite"), async () => {
  const {ctx,premier} = await apprentissage();
  // Référence de 6 000 € sur les deux fenêtres, une seule photo de croissance par compte.
  const serie = (j,ca) => [jour(j-100,6000),jour(j-80,12000),jour(j-1,3000),jour(j,3000),jour(j+90,ca)];
  for (let i=0;i<31;i++) ajouter(ctx,serie(premier+240,i<15 ? 36000 : 18000));
  const photo = premier+240+30*14;
  for (const ca of reussites ? [3000,6000,6900,8100] : [3000,6000]) ajouter(ctx,serie(photo,ca));
  await entrainerModeles(ctx);
  const gains = ctx.modeles.gains;
  assert.deepEqual(gains.mesures.table,gains.parametres);
  assert.equal(gains.parametres.length,1);
  const [g] = gains.parametres;
  assert.deepEqual([g.effectif,g.attendu,g.gain],reussites ? [4,0.5,1500] : [2,0,null]);
  const c = await unique(petite,ctx => {
    ctx.modeles.gains = gains;
    ctx.modeles.croissance.fiable = false;
  });
  assert.equal(c.modeles.enjeu.formule,reussites ? "gain_median" : "hypothese_depart");
});
console.log(ok + " ok, " + ko + " ko");
process.exit(ko ? 1 : 0);
