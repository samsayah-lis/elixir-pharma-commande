import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { creerBancCrm } from "./banc/crm-banc.mjs";
import { appeler, demarrerPlan, nuitSuivante } from "./banc/crm-banc-series.mjs";

globalThis.fetch = () => { throw new Error("Réseau interdit"); };
// Hors du dépôt (13.4) : dossier temporaire du système, ou celui de CRM_RENDUS.
const dossier = pathToFileURL((process.env.CRM_RENDUS || join(tmpdir(), "crm-rendus")).replace(/\/?$/, "/"));
mkdirSync(dossier, { recursive: true });
const jour = "2027-03-01", date = jour + "T10:00:00Z";
const require = createRequire(import.meta.url);
const fichiers = ["Demarrage", "Plans", "PanneauAction", "ReglagesPlans", "Communication", "Planning",
  "Promotions", "ReglagesCommunication", "Objectifs", "Analyse", "ReglagesCalcul"];
const compilation = await build({
  stdin: { resolveDir: process.cwd(), contents: [
    ...fichiers.map(f => 'export { Vue as ' + f + ' } from "./src/crm/' + f + '.jsx";'),
    'export { VueJour } from "./src/crm/Quotidien.jsx";',
    'export { VueMessage, VueFiche } from "./src/crm/Communication.jsx";',
  ].join("\n") },
  banner: { js: `class Date extends globalThis.Date {
    constructor(...args) { super(...(args.length ? args : ["${date}"])); }
    static now() { return globalThis.Date.parse("${date}"); }
  }` },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", loader: { ".css": "empty" },
  plugins: [{ name: "react-partage", setup(b) {
    b.onResolve({ filter: /^react(?:\/|$)/ }, a => ({ path: pathToFileURL(require.resolve(a.path)).href, external: true }));
  } }],
});
const vues = await import("data:text/javascript;base64," + Buffer.from(compilation.outputFiles[0].contents).toString("base64"));
const styles = ["styles/tokens", "crm/crm", "crm/accueil", "crm/plans", "crm/communication", "crm/objectifs"]
  .map(f => readFileSync("src/" + f + ".css", "utf8")).join("\n")
  .replace(/url\("(\.\.\/\.\.\/node_modules\/[^"]+\.woff2)"\)/g, (_, chemin) =>
    'url("data:font/woff2;base64,' + readFileSync(new URL("../src/styles/" + chemin, import.meta.url)).toString("base64") + '")');

const banc = await creerBancCrm({ moteur: true, date });
const api = (...args) => appeler(banc.repondre, ...args);
const vide = await creerBancCrm({ date });
const calcul = await api("intelligence.etat");
const synthese = await api("plans.synthese");
const equipe = await api("equipe.noms");
const compte = banc.tables.crm_comptes[1];
const { id } = banc.tables.crm_promotions[0];
const etatCanaux = await api("canaux.etat");
const message = await api("messages.creer", { donnees: { canal: "email", promotion_id: id, date_prevue: jour,
  titre: "Sélection fictive", corps: "Découvrez {produit} au tarif de {prix}. {lien} {expediteur}" } });
const fiche = { ...await api("promotions.lire", { id }), audience: await api("promotions.audience", { id }) };
const promotions = { ...await api("promotions.lister"), ...await api("promotions.candidats") };
const planning = { donnees: await api("messages.lister", { filtres: { du: jour, au: "2027-03-31" } }) };
const accueil = await api("accueil.jour");
const rien = () => {};
const commun = { jour, aujourdHui: jour, peut: () => true, utilisateur: { role: "admin", email: banc.utilisateurs.admin.email },
  naviguer: rien, recharger: rien, fermer: rien, choisir: rien, ecriture: { recharger: rien },
  calcul, etatCanaux, canaux: etatCanaux.canaux };
const donneesPlans = { "plans.synthese": synthese, "equipe.noms": equipe, equipe: banc.tables.crm_equipe };
const sansPlans = { donnees: { "plans.synthese": { plans: [], charge: [] }, "equipe.noms": { membres: [] }, equipe: [] } };
const ecrans = [];
function ajouter(vue, titre, plein, vide, props = {}) {
  ecrans.push({ vue, titre, plein, vide, props });
}
ajouter("VueJour", "Accueil", accueil, await appeler(vide.repondre, "accueil.jour"));
ajouter("Demarrage", "Démarrage", accueil.demarrage, { etapes: [] });
ajouter("Plans", "Plans d’action", { donnees: donneesPlans }, sansPlans,
  { detail: (await api("plans.lire", { donnees: { code: "reconquete" } })).plan });
ajouter("ReglagesPlans", "Répartition", { donnees: donneesPlans }, sansPlans);
ajouter("Communication", "Communication", planning, { donnees: { lignes: [] } });
ajouter("Planning", "Planning", planning, { donnees: { lignes: [] } });
ajouter("Promotions", "Promotions", promotions, { lignes: [], total: 0 });
ajouter("VueFiche", "Fiche de promotion", fiche, { ...fiche, messages: [], audience: null });
ajouter("VueMessage", "Message", await api("messages.lire", { id: message.id }),
  { message: { date_prevue: jour, canal: "email" } }, { apercu: await api("messages.apercu", { id: message.id }) });
ajouter("ReglagesCommunication", "Canaux", etatCanaux, { canaux: [] });
const objectifs = await api("objectifs.synthese");
// Les identifiants générés par le banc ne donnent pas un ordre reproductible.
objectifs.suivis.sort((a, b) => a.objectif.indicateur.localeCompare(b.objectif.indicateur));
ajouter("Objectifs", "Objectifs", { donnees: objectifs }, { donnees: {} });
ajouter("Analyse", "Analyse", { donnees: await api("intelligence.compte", { id: compte.id }) },
  { donnees: {} }, { compte, compteId: compte.id, plans: synthese.plans, donneesDu: calcul.donnees_du });
// La durée et la mémoire dépendent du processus qui joue le banc.
calcul.modeles.sort((a, b) => a.nom.localeCompare(b.nom));
calcul.dernier.etapes.forEach(e => { e.duree_ms = null; });
ajouter("ReglagesCalcul", "État du calcul", { donnees: { ...calcul, memoire_mo: null } }, { donnees: {} });
await demarrerPlan(banc, "reconquete");
await nuitSuivante(banc);
const action = banc.tables.crm_activites.find(a => a.origine === "plan" && a.compte_id === banc.tables.crm_comptes[4].id);
ajouter("PanneauAction", "Action de reconquête", { donnees: await api("plans.action", { id: action.id }) }, { donnees: {} });

function rendre({ vue, plein, vide, props }, cle) {
  const etat = { charge: plein, vide, chargement: { chargement: true }, erreur: { erreur: "Lecture impossible." } }[cle];
  const options = { ...commun, ...props, etat };
  if (vue === "VueJour") Object.assign(options, { chargement: etat.chargement, erreur: etat.erreur });
  if (vue === "Analyse" && cle === "vide") options.donneesDu = null;
  if (vue === "VueMessage" && cle === "vide") options.apercu = null;
  const contenu = element(vues[vue], options);
  const page = ["VueFiche", "VueMessage"].includes(vue) ?
    element(vues.Communication, { ...commun, etat, sousVue: "promotions" }, contenu) : contenu;
  const html = renderToStaticMarkup(page);
  assert.ok(html.length);
  if (cle === "chargement") assert.match(html, /Chargement|crm-squelette/);
  if (cle === "erreur") assert.match(html, /Lecture impossible|Impossible de/);
  return html;
}

let ok = 0, ko = 0;
const ancien = await creerBancCrm({ date, schemaLot: false });
for (const [vue, action] of Object.entries({
  VueJour: "accueil.jour", Demarrage: "accueil.jour", Plans: "intelligence.etat",
  ReglagesPlans: "intelligence.etat", Communication: "canaux.etat", ReglagesCommunication: "canaux.etat",
  Objectifs: "objectifs.synthese", Analyse: "intelligence.etat", ReglagesCalcul: "intelligence.etat",
})) {
  try {
    const calcul = await appeler(ancien.repondre, action);
    const etat = ["VueJour", "Demarrage", "Communication", "ReglagesCommunication"].includes(vue) ? calcul : { donnees: calcul };
    const html = renderToStaticMarkup(element(vues[vue], { ...commun, calcul, etat }));
    assert.match(html, /Script SQL non joué/);
    ok++;
  } catch (e) { console.error(vue, e.message.slice(0, 180)); ko++; }
}
const index = [];
const entete = titre => '<!doctype html><html lang="fr"><meta charset="utf-8"><title>' + titre + '</title>';
const etats = { chargement: "Chargement", vide: "Vide", charge: "Chargé", erreur: "Erreur" };
for (const ecran of ecrans) {
  index.push("<section><h2>" + ecran.titre + "</h2>");
  for (const [cle, libelle] of Object.entries(etats)) {
    const titre = ecran.titre + " · " + libelle;
    try {
      const html = rendre(ecran, cle);
      index.push("<p>" + libelle);
      for (const largeur of [775, 935]) {
        const fichier = ecran.vue + "-" + cle + "-" + largeur + ".html";
        const page = entete(titre) + '<meta name="viewport" content="width=' + largeur + '"><style>' + styles +
          '</style><body style="margin:0;width:' + largeur + 'px"><main class="crm crm-main">' + html + "</main></body></html>";
        writeFileSync(new URL(fichier, dossier), page);
        index.push(' <a href="' + fichier + '">' + largeur + ' px</a>');
        ok++;
      }
      index.push("</p>");
    } catch (e) { console.error(titre, e.message.slice(0, 250)); ko += 2; }
  }
  index.push("</section>");
}
writeFileSync(new URL("index.html", dossier), entete("Recette CRM") +
  '<style>body{font:16px system-ui;margin:2rem;color:#153f42}a{margin-left:1rem;color:#00665d}nav{columns:21rem}section{break-inside:avoid}</style>' +
  '<body><h1>Recette CRM</h1><p>Données fictives · Rendus statiques</p><nav>' +
  index.join("") + "</nav></body></html>");
console.log("À vérifier à la main : navigation et retour, clavier et focus, filtres et pagination, saisie, confirmations, glisser-déposer, liens, envois, effets React et débordements visuels.");
console.log(dossier.pathname, ok, "ok", ko, "ko");
process.exit(ko ? 1 : 0);
