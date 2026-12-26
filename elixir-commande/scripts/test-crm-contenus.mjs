import assert from "node:assert/strict";
import { readdirSync, existsSync, readFileSync } from "node:fs";
import {
  PLANS_DEFAUT, EXPEDITEUR, MODELES_PLANNING, TEXTES_CANAUX, OBJECTIONS, PIED_EMAIL, promotionsSuggerees,
} from "../netlify/functions/_crm-contenus.js";
import { etapePlanSchema, reglagesMoteurSchema } from "../netlify/functions/_crm-regles.js";
import { lienValide } from "../src/notifications/regles.js";
import { rendre } from "../netlify/functions/_crm-canaux.js";
import { AIDE } from "../src/crm/aide.js";

let ok = 0, ko = 0;
function test(nom, fn) {
  try { fn(); ok++; }
  catch (e) { ko++; console.error("✗", nom, e); }
}

const source = readFileSync(new URL("../netlify/functions/_crm-contenus.js", import.meta.url), "utf8");
const canaux = "site whatsapp_groupe push email whatsapp telephone visite colis".split(" ");
const motifs = {
  reconquete: "silence risque decrochage baisse gamme perdue essai",
  lancement: "inscrite_recente inscrite_tiede inscrite_ancienne demarrage a_consolider",
  developpement: "potentiel",
};
const etapes = Object.values(PLANS_DEFAUT).flatMap(plan => Object.values(plan.etapes).flat());
const variablesPlan = "pharmacie contact commercial jours expediteur";
const variablesCanal = "produit prix liste fin lien conditions accroche expediteur";
function verifierVariables(texte, liste) {
  const sansVariables = texte.replace(new RegExp("\\{(?:" + liste.split(" ").join("|") + ")\\}", "g"), "");
  assert.doesNotMatch(sansVariables, /[{}]/u, texte);
}
function verifierGuide(texte) {
  const lignes = texte.replace(/\n\{conditions\}/gu, "").split("\n");
  for (const [i, libelle] of ["Objectif", "Ouverture", "Questions", "Proposition", "Conclusion", "À noter"].entries()) {
    assert.ok(lignes[i].startsWith(libelle + " — ") && lignes[i].length > libelle.length + 3);
  }
  assert.ok([2, 3].includes(lignes[2].split("?").length - 1));
}

const structure = {
  silence: "appel_courtoisie 0 appel suivi -, message 2 whatsapp offre -, relance 3 appel suivi -, bilan 5 tache suivi -",
  risque: "appel_courtoisie 0 appel suivi -, message 2 whatsapp offre -, relance 3 appel suivi -, bilan 5 tache suivi -",
  decrochage: "diagnostic 0 appel suivi -, message 2 whatsapp offre -, point_etape 8 appel suivi -, bilan 10 tache suivi -",
  baisse: "diagnostic 0 appel suivi -, message 2 whatsapp offre -, point_etape 8 appel suivi -, bilan 10 tache suivi -",
  gamme: "gamme 0 appel suivi -, relance 5 appel suivi -",
  perdue: "responsable 0 appel suivi -, visite 5 visite suivi enjeu_visite, message 5 whatsapp offre -, bilan 10 tache suivi -",
  essai: "reactivation 0 appel suivi -, message 2 whatsapp offre -",
  inscrite_recente: "bienvenue 0 appel suivi -, message 2 whatsapp suivi -, accompagnement 3 appel suivi -, relance 5 appel suivi -, dernier_contact 10 appel suivi -",
  inscrite_tiede: "accueil 0 appel suivi -, message 5 whatsapp suivi -, dernier_contact 10 appel suivi -",
  inscrite_ancienne: "interet 0 appel suivi -, message 2 whatsapp suivi -",
  demarrage: "message 1 whatsapp suivi -, point_etape 20 appel suivi score_faible, bilan 5 tache suivi score_faible",
  a_consolider: "elargissement 0 appel suivi -, suivi 10 appel suivi -",
  potentiel: "revue 0 appel suivi -, message 5 whatsapp offre -, suivi 10 appel suivi -, bilan 15 tache suivi -",
};
const audiences = {
  site: ["toutes"], whatsapp_groupe: ["groupe"], push: ["cibles"], email: ["cibles", "toutes"],
  whatsapp: ["cibles"], telephone: ["cibles"], visite: ["cibles"], colis: ["toutes"],
};
const sequences = Object.assign({}, ...Object.values(PLANS_DEFAUT).map(plan => plan.etapes));

test("Structure complète des séquences de 8.3", () => {
  assert.deepEqual(Object.keys(PLANS_DEFAUT).sort(), Object.keys(motifs).sort());
  assert.deepEqual(Object.fromEntries(Object.entries(sequences).map(([motif, suite]) => [
    motif, suite.map(e => [e.cle, e.delai, e.type, e.nature, e.condition === null ? "-" : e.condition].join(" ")).join(", "),
  ])), structure);
});

test("Chaque motif a son propre guide et ses objections", () => {
  const guides = Object.values(sequences).map(suite => suite.find(e => e.type === "appel").script);
  assert.equal(new Set(guides.map(g => g.split("\n")[1])).size, 13);
  assert.equal(new Set(etapes.filter(e => e.type === "appel").map(e => e.script)).size, 24);
  assert.deepEqual(Object.keys(OBJECTIONS).sort(), Object.keys(structure).sort());
  const toutes = Object.values(OBJECTIONS).flat();
  for (const liste of Object.values(OBJECTIONS)) {
    assert.equal(liste.length, 3);
    for (const cle of ["objection", "reponse"]) {
      assert.equal(new Set(liste.map(o => o[cle])).size, 3);
      assert.ok(liste.filter(o => toutes.every(x => x === o || x[cle] !== o[cle])).length >= 2);
      for (const o of liste) {
        assert.ok(o[cle].trim());
        assert.doesNotMatch(o[cle], /[{}]/u);
      }
    }
  }
});

test("Aucun chiffre de l’officine ni jargon dans les contenus", () => {
  const textes = [
    ...etapes.flatMap(e => [e.titre, e.script, e.objet, e.message]),
    ...Object.values(OBJECTIONS).flat().flatMap(o => [o.objection, o.reponse]),
    ...Object.values(TEXTES_CANAUX).flatMap(c => Object.values(c).flatMap(t => [t.titre, t.corps])),
    ...Object.values(PIED_EMAIL), ...MODELES_PLANNING.map(m => m.nom),
  ];
  for (const texte of textes) {
    assert.doesNotMatch(texte, /\d|[%€]|\{jours\}|chiffre d[’']affaires|baisse|risque|machine learning|\bauc\b|score|modèle|probabilité|promo/iu);
  }
});

for (const [code, liste] of Object.entries(motifs)) {
  const plan = PLANS_DEFAUT[code];
  test(code, () => {
    assert.equal(plan.modele, code);
    assert.deepEqual(Object.keys(plan.etapes).sort(), liste.split(" ").sort());
  });
  for (const motif of liste.split(" ")) test(motif, () => {
    const sequence = plan.etapes[motif];
    assert.equal(sequence[0].type, motif === "demarrage" ? "whatsapp" : "appel");
    assert.equal(new Set(sequence.map(e => e.cle)).size, sequence.length);
    for (const e of sequence) {
      etapePlanSchema.parse(e);
      assert.doesNotMatch(e.titre, /[{}]/u);
      verifierVariables(e.script, variablesPlan + " produits ecarts raisons");
      if (e.type === "appel") verifierGuide(e.script);
      for (const texte of [e.message, e.objet]) {
        verifierVariables(texte, variablesPlan);
        assert.doesNotMatch(texte, /\d|\{jours\}|chiffre d’affaires|baisse|risque/iu);
      }
      if (["whatsapp", "email"].includes(e.type)) {
        assert.ok(e.message.includes("{expediteur}") && e.objet.trim());
        assert.doesNotMatch(e.objet, /[\r\n\u2028\u2029]/u);
        if (e.type === "whatsapp") assert.ok(e.message.length <= 700);
        assert.equal(e.message.split("?").length, 2);
        if (e.nature === "suivi") assert.doesNotMatch(e.message, /tarif|prix|réassort|produit|référence/iu);
      }
    }
  });
}

test("J1, J21, J26", () => {
  assert.deepEqual(PLANS_DEFAUT.lancement.etapes.demarrage.map(e => [e.type, e.delai, e.condition]),
    [["whatsapp", 1, null], ["appel", 20, "score_faible"], ["tache", 5, "score_faible"]]);
});
test("Revue des deux familles", () => {
  const { script } = PLANS_DEFAUT.developpement.etapes.potentiel[0];
  for (const texte of ["écarts aux pharmacies semblables", "{ecarts}", "{produits}"]) {
    assert.ok(script.includes(texte));
  }
  assert.doesNotMatch(script, /\d|trois familles|achats courants|fond de rayon|ensemble|gamme chère|glp|€|euros?/iu);
});

test("Réglages et canaux de base de la section 9.1", () => {
  reglagesMoteurSchema.parse({ planning: { modeles: MODELES_PLANNING }, textes: TEXTES_CANAUX, email: { pied: PIED_EMAIL } });
  assert.equal(MODELES_PLANNING.length, 3);
  assert.equal(new Set(MODELES_PLANNING.map(m => m.code)).size, 3);
  assert.deepEqual(Object.keys(TEXTES_CANAUX).sort(), [...canaux].sort());
  for (const { lignes } of MODELES_PLANNING) {
    assert.ok(lignes.length);
    for (const l of lignes) assert.ok(canaux.includes(l.canal) && audiences[l.canal].includes(l.audience));
  }
  const lancement = MODELES_PLANNING[0].lignes;
  assert.deepEqual(lancement.map(l => l.canal), "site whatsapp_groupe telephone push whatsapp email whatsapp_groupe colis".split(" "));
  assert.equal(lancement[2].taille, 15);
});

for (const canal of canaux) test(canal, () => {
  const textes = TEXTES_CANAUX[canal];
  for (const type of ["offre_prix", "mise_en_avant", "medicament"]) {
    const { titre, corps } = textes[type];
    assert.ok(titre.trim() && corps.trim());
    verifierVariables(titre, variablesCanal);
    verifierVariables(corps, variablesCanal);
    for (const ligne of (titre + "\n" + corps).split("\n")) {
      if (/\{(?:conditions|accroche)\}/u.test(ligne)) assert.match(ligne.trim(), /^\{(?:conditions|accroche)\}$/u);
    }
    if (canal === "push") assert.ok(titre.length <= 60 && corps.length <= 160);
    if (canal.startsWith("whatsapp")) assert.ok(titre.length + corps.length <= 700);
    if (canal.startsWith("whatsapp") || canal === "email") assert.ok(corps.includes("{expediteur}"));
    if (canal === "email") assert.doesNotMatch(titre, /[\r\n\u2028\u2029]/u);
    if (type !== "medicament") {
      const variables = Object.fromEntries(variablesCanal.split(" ").map(k => [k, "Exemple"]));
      const sans = rendre(corps, { ...variables, accroche: "", conditions: "" });
      assert.equal(rendre(corps, { ...variables, accroche: "À découvrir", conditions: "" }), "À découvrir\n" + sans);
      assert.doesNotMatch(sans, /^\n|\n\n/u);
      if (canal === "telephone") verifierGuide(sans);
    }
    if (type === "mise_en_avant") assert.doesNotMatch(corps, /\{(?:prix|liste)\}/u);
  }
  const { titre, corps } = textes.medicament;
  assert.doesNotMatch(titre + corps, /promo/iu);
  assert.equal(titre, "Tarif et disponibilité");
  const lien = canal === "push" ? "" : "\n{lien}";
  const signature = canal === "email" || canal.startsWith("whatsapp") ? "\n{expediteur}" : "";
  assert.equal(corps, "{produit} — {prix}\n{conditions}\nJusqu’au {fin}" + lien + signature);
});

test("Identité unique et absence de données réelles", () => {
  assert.ok(EXPEDITEUR.trim());
  assert.doesNotMatch(EXPEDITEUR, /[@\d]/u);
  assert.equal(source.toLowerCase().split(EXPEDITEUR.toLowerCase()).length, 2);
  assert.doesNotMatch(source, /@|(?:\d[ .-]?){9}|€|\d+\s*euros?|répondez\s+stop/iu);
  assert.doesNotMatch(JSON.stringify([etapes, TEXTES_CANAUX, OBJECTIONS, AIDE, PIED_EMAIL]), /répondez\s+stop/iu);
  assert.equal(PIED_EMAIL.mention, "");
  assert.ok(PIED_EMAIL.raison.trim());
  assert.equal(PIED_EMAIL.adresse, "");
  assert.equal(PIED_EMAIL.raison_sociale, "");
});

test("Aide des écrans", () => {
  const ecrans = "accueil demarrage plans action communication planning promotions activites tableau objectifs comptes compte analyse contacts opportunites equipe reglages repartition canaux calcul";
  for (const ecran of ecrans.split(" ")) assert.ok(AIDE[ecran]?.titre && AIDE[ecran].texte);
  for (const { titre, texte } of Object.values(AIDE)) {
    assert.doesNotMatch(titre + " " + texte, /machine learning|\bauc\b|score|modèle|probabilité/iu);
  }
});

test("Trois brouillons indépendants sans modification des candidats", () => {
  const candidats = [1, 2, 3, 4].map(id => Object.freeze({ produit: Object.freeze({
    id, cip: "299000" + id, nom: "Article fictif " + id, classe: id === 1 ? "medicament" : "hors_medicament",
  }) }));
  Object.freeze(candidats);
  const contexte = Object.freeze({ date: "2027-12-30" });
  const resultats = promotionsSuggerees(candidats, contexte);
  assert.deepEqual(resultats, promotionsSuggerees(candidats, contexte));
  assert.deepEqual(resultats.map(r => r.promotion.produits[0].id), [2, 3, 4]);
  for (const { promotion, messages } of resultats) {
    assert.ok(promotion.debut > contexte.date && promotion.fin > promotion.debut);
    assert.ok(messages.length > 0);
    for (const m of messages) {
      assert.ok(promotion.canaux.includes(m.canal));
      assert.ok(m.date_prevue >= promotion.debut && m.date_prevue <= promotion.fin);
      assert.equal(m.statut ?? "brouillon", "brouillon");
    }
  }
  resultats[0].promotion.produits[0].nom = "";
  assert.ok(promotionsSuggerees(candidats, contexte)[0].promotion.produits[0].nom);
  assert.equal(promotionsSuggerees(candidats.slice(1, 2), contexte).length, 3);
  assert.deepEqual(promotionsSuggerees([], contexte), []);
});

test("Brouillons du week-end prêts à programmer", () => {
  const produit = { id: 1, nom: "A".repeat(150), cip: "2990001", classe: "hors_medicament" };
  function verifierJour(date) {
    assert.ok([1, 2, 3, 4, 5].includes(new Date(date).getUTCDay()), date);
  }
  for (const date of ["2027-01-02", "2027-01-03"]) {
    const idees = promotionsSuggerees([{ produit }], { date });
    assert.equal(idees.length, 3);
    for (const { promotion: p, messages } of idees) {
      assert.deepEqual(Object.keys(p).sort(), ["audience", "canaux", "debut", "fin", "nom", "produits", "type"]);
      assert.equal(p.type, "mise_en_avant");
      assert.equal(p.nom, ("Mise en avant · " + produit.nom).slice(0, 120));
      assert.equal(p.produits[0].nom, produit.nom);
      assert.ok(date < p.debut && p.debut < p.fin);
      verifierJour(p.debut);
      verifierJour(p.fin);
      assert.ok(messages.length);
      for (const m of messages) {
        assert.ok(p.canaux.includes(m.canal) && audiences[m.canal].includes(m.audience));
        assert.ok(m.titre.trim() && m.corps.trim());
        assert.ok(lienValide(m.lien));
        verifierJour(m.date_prevue);
        assert.ok(p.debut <= m.date_prevue && m.date_prevue <= p.fin);
      }
    }
  }
  const prochainOuvre = jour => ({ "2027-01-11": "2027-01-12", "2027-01-25": "2027-01-26" })[jour] ?? jour;
  const [idee] = promotionsSuggerees([{ produit }], { date: "2027-01-04", prochainOuvre });
  assert.equal(idee.promotion.debut, "2027-01-12");
  assert.equal(idee.messages[0].date_prevue, "2027-01-12");
  assert.equal(idee.promotion.fin, "2027-01-26");
});

const dossier = new URL("../src/crm/", import.meta.url);
const boutons = new Set(readdirSync(dossier).filter(f => f.endsWith(".jsx")).flatMap(f =>
  [...readFileSync(new URL(f, dossier), "utf8").matchAll(/<Aide ecran="(\w+)"/gu)].map(m => m[1])));
for (const ecran of Object.keys(AIDE)) test("Bouton d’aide · " + ecran, () => assert.ok(boutons.has(ecran)));
for (const [ecran, attendu] of Object.entries({
  accueil: /administrateur.*À décider/u, compte: /Sollicitations.*Ne pas contacter/u,
  communication: /dans sa fiche.*planning.*arrêtez la liste/iu, promotions: /médicament.*menu du site.*attester/u,
  planning: /brouillon.*validé de nouveau.*duplique/u, objectifs: /administrateur.*corriger/u,
  tableau: /évolution avant .*indicative/u, equipe: /lecture seule.*Réglages › Répartition/u,
  repartition: /attendent.*promotion.*laissées de côté/u,
})) test("Conseil · " + ecran, () => {
  assert.match(AIDE[ecran].texte, attendu);
  if (ecran === "tableau") assert.doesNotMatch(AIDE[ecran].texte, /gain/iu);
});

const guide = readFileSync(new URL("../docs/crm-plans.md",import.meta.url), "utf8");
for (const [sujet, attendu] of Object.entries({
  refus: /Sollicitations.*Lever ce refus/u, effacement: /administrateur.*Effacer les communications.*EFFACER/u,
  medicament: /médicament.*rattacher.*menu du site.*fiche du produit/u,
  notification: /jour même.*administrateur.*Envoyer.*date est passée/u,
  lien: /Secret présent.*Oui.*Essai du lien : réussi/u,
  pression: /sept jours.*trente jours.*plans comptent.*pas bloquées/u,
  temoins: /groupe de comparaison.*aucun message individuel/u,
  arret: /Arrêter l.envoi.*25 lignes/u, duplication: /dupliquer.*toute la liste/u,
  visites: /série de visites.*un geste/u, externe: /admin du site.*refus/u,
  demarrage: /21e jour.*date des données.*attend.*aucune prévision/u,
  reprise: /55 jours.*saisir TOUT REFAIRE/u, pied: /raison de la réception.*adresse web complète/u,
  relecture: /modifier les étapes ou leurs textes exige/u, capacite: /cinq prochains.*file d.attente/u,
  planning: /aucun message après la fin.*à la main/u, vague: /entrent ensemble/u,
  plafond: /Développement.*80 au départ/u, lecture: /lecture seule ne reçoit aucune action/u,
  anciennes: /180 jours.*À trier/u, territoire: /département inconnu.*hors des plans/u,
  anomalie: /troisième nuit.*référence.*nuit suivante/u, renvoi: /^### Modèles/mu,
})) test("Guide · " + sujet, () => assert.ok(attendu.test(guide),sujet));

function textesDeRelecture() {
  const textes = [EXPEDITEUR];
  for (const [motif, suite] of Object.entries(sequences)) {
    for (const e of suite) textes.push(...[e.titre, e.script, e.objet, e.message].filter(Boolean));
    for (const o of OBJECTIONS[motif]) textes.push(o.objection, o.reponse);
  }
  const produit = { id: 1, nom: "[nom du produit]", cip: "2990001", classe: "hors_medicament" };
  textes.push(...MODELES_PLANNING.map(m => m.nom), promotionsSuggerees([{ produit }], { date: "2027-01-01" })[0].promotion.nom);
  for (const canal of canaux) {
    for (const t of Object.values(TEXTES_CANAUX[canal])) textes.push(t.titre, t.corps);
    if (canal === "email") textes.push(...Object.values(PIED_EMAIL).map(t => t || "À compléter dans Canaux"));
  }
  for (const aide of Object.values(AIDE)) textes.push(aide.titre, aide.texte);
  return textes;
}

const cheminGrille = new URL("../hors-depot/contenus-par-defaut.md", import.meta.url);
if (existsSync(cheminGrille)) test("Grille de relecture fidèle aux exports", () => {
  const grille = readFileSync(cheminGrille, "utf8");
  const citations = grille.match(/(?:^> .*\n)+/gmu).map(bloc => bloc.trimEnd().replace(/^> /gmu, "").replace(/  \n/gu, "\n"));
  assert.deepEqual(citations, textesDeRelecture());
});

console.log("Contenus du CRM —", ok, "ok,", ko, "ko");
process.exit(ko ? 1 : 0);
