// Contrôles Node purs du lot 5d : branches appli et libellés de production conservés.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { pastilleQuota } from "../src/quota-ligne.js";
const lire = nom => readFileSync(new URL(`../src/${nom}`, import.meta.url), "utf8");
const app = lire("App.jsx"), entree = lire("notifications/entree.jsx"), notif = lire("notifications/Notifications.jsx");
const accueil = lire("components/accueil/Squelette.jsx");
assert.match(accueil, /titre=\{APPLI \? "Une nouvelle version est disponible" : "Une nouvelle version du site est disponible"\}/);
assert.match(accueil, /APPLI \? "Recharger" : "Recharger la page"/);
for (const source of [app.slice(app.indexOf("function MesCommandesIndisponibles"), app.indexOf("const chargerMesCommandes")), entree.slice(entree.indexOf("const SecoursPanneau"), entree.indexOf("const aLaDemande"))]) {
  assert.match(source, /APPLI \? "[^"\n]*" :/);
  assert.match(source, /APPLI && <button[^\n]*window.location.reload\(\)[^\n]*>Recharger<\/button>/);
  assert.match(source, /onClick=\{onClose\}[^\n]*>Fermer<\/button>/);
}
const api = lire("components/assistant/api.js");
const messages = api.slice(api.indexOf("const MESSAGES"), api.indexOf("async function appel"));
for (const APPLI of [null, { pont: true }]) {
  const verifie = vm.runInNewContext(messages + "\nverifie", { APPLI });
  for (const status of [401, 403, 404, 410, 429, 503, 500]) {
    assert.throws(() => verifie({ status, json: { message: "L'assistant est indisponible sur le site." } }), e => {
      if (APPLI) {
        assert.doesNotMatch(e.message, /assistant|téléchargement|site/);
        if (status === 401) assert.equal(e.message, "Votre session a expiré : reconnectez-vous.");
        if ([404, 410].includes(status)) assert.equal(e.message, "Ce document n'est plus disponible : fermez puis rouvrez Mes commandes.");
      } else if ([429, 503].includes(status)) assert.equal(e.message, "L'assistant est indisponible sur le site.");
      else assert.match(e.message, /assistant/);
      return true;
    });
  }
}
assert.match(lire("components/MesCommandesToutes.jsx"), /APPLI \? "Document ouvert\." : "Votre téléchargement est prêt\."/);
assert.match(lire("components/ui/CopieCips.jsx"), /APPLI \? "La copie a été refusée : sélectionnez le texte ci-dessous et copiez-le\." : "Le presse-papiers a été refusé par votre navigateur : sélectionnez le texte ci-dessous et copiez-le \(Ctrl \+ C ou Cmd \+ C\)\."/);
const commandes = lire("components/MyOrdersPanel.jsx");
assert.match(commandes, /APPLI \? "Commandes en ligne" : "Commandes du site"/);
assert.match(commandes, /APPLI \? "Vos commandes envoyées depuis l’application apparaîtront ici, prêtes à être recommandées\." : "Vos commandes envoyées depuis le site apparaîtront ici, prêtes à être recommandées\."/);
assert.match(app, /libelleCommandes: APPLI \? "en ligne" : "sur le site", libelleOrigine: APPLI \? "en ligne" : "du site"/);
for (const identified of [false, true]) {
  const ctx = { liste: { cip: {} }, quota: { identified, products: { cip: { period: "-1", quota: 10, remaining: 8, used: 2 } } } };
  const web = pastilleQuota(ctx, "cip");
  const natif = pastilleQuota({ ...ctx, libelleCommandes: "en ligne", libelleOrigine: "en ligne" }, "cip");
  assert.match(web.bulle, /site/); assert.doesNotMatch(natif.bulle, /site/); assert.match(natif.bulle, /en ligne/);
  assert.deepEqual({ ...web, bulle: "" }, { ...natif, bulle: "" });
}
assert.doesNotMatch(lire("quota-ligne.js"), /\bwindow\b|\bAPPLI\b/);
assert.match(notif, /appli && APPLI\?\.plateforme === "android" \? "Android · application" : "iPhone · application"/);
assert.match(notif, /const texte = appli \? "Vos produits attendus dès leur retour en stock, le suivi de vos commandes et réclamations, nos informations :/);
assert.match(notif, /\{appli \? "Les offres et nouveautés s’activent ensuite, d’un interrupteur, dans « Notifications »\." : inclus \?/);
assert.match(notif, /categories.filter\(c => !appli \|\| c.id !== "offres"\).map/);
assert.match(notif, /\{appli && <p style=\{texteP\}>Les offres et nouveautés s’activent ensuite, d’un interrupteur, dans « Notifications »\.<\/p>\}/);
assert.match(notif, /categories.map\(\(c\) => \(\s*<Interrupteur/); // offres toujours activables après inscription
assert.match(app, /gridTemplateColumns: APPLI \? "1fr" : "1fr 1fr", gap: 8, marginTop: 10/);
const nouveau = app.slice(app.indexOf('{obStep === "new_client"'), app.indexOf('{obStep === "new_client"') + 2700);
assert.match(nouveau, /<h1 style=\{obTitre\}>\{ncDirect \? "Devenir client" : "Pharmacie non reconnue"\}<\/h1>/);
assert.match(nouveau, /L'adresse <strong[^\n]*n'est pas encore dans notre base clients\./);
assert.match(nouveau, /APPLI \? <div[^]*Pour ouvrir un compte, contactez Elixir Pharma :<br \/>[^]*href="mailto:pharmacien@elixirpharma.fr"[^]*href="tel:\+33186043995"[^]*<\/div> : <>[^]*Remplissez notre formulaire[^]*Accéder au formulaire →/);
console.log("✓ Lot 5d : écrans 6 à 12, erreurs document et contingentement pur");

// Retouches après la relecture contradictoire (22/12/2026)
const principal = lire("main.jsx"), groupes = lire("components/GroupOrders.jsx"), toutes = lire("components/MesCommandesToutes.jsx");
assert.match(principal, /APPLI \? "L’écran n’a pas pu s’afficher\. Rechargez pour reprendre votre commande\." : "La page n’a pas pu s’afficher\. Rechargez-la pour reprendre votre commande\."/);
assert.match(principal, /\{APPLI \? "Recharger" : "Recharger la page"\}/);
assert.match(app, /texte=\{APPLI \? "Le chargement a échoué\." : "Le chargement a échoué\. Rechargez la page pour réessayer\."\}/);
assert.match(groupes, /fallback=\{APPLI \? <small>Cadeaux indisponibles\. <button[^]*?window\.location\.reload\(\)[^]*?Recharger<\/button><\/small> : <small>Cadeaux indisponibles : rechargez la page\.<\/small>\}/);
assert.match(toutes, /APPLI && c\.origine === "site" \? "En ligne" : libelleOrigine\(c\.origine\)/);
// Panneau : le canal natif n'est jamais fermé en entrée de charger() ; il est réglé dès le statut lu, avant le test « panneau encore affiché »
const chargerPanneau = notif.slice(notif.indexOf("    try {\n      const { sub } = await C.abonnementLocal();"), notif.indexOf("  useEffect(() => { charger(); }, [charger]);"));
assert(chargerPanneau.length > 200);
assert(!chargerPanneau.includes("canalPret?.(false)"));
assert(chargerPanneau.indexOf("await n.canalPret?.(r.corps.natif?.[n.canal] === true)") > 0);
assert(chargerPanneau.indexOf("await n.canalPret?.(") < chargerPanneau.indexOf("if (!vivant.current) return;"));
// Une seule fois la phrase sur les offres dans la carte d'accueil ; l'appareil courant porte son type, la pastille dit « Cet appareil »
const carte = notif.slice(notif.indexOf("  const texte = appli ?"), notif.indexOf("Vous choisissez ce que vous recevez, à tout moment"));
assert.equal(carte.split("Les offres et nouveautés s’activent ensuite").length - 1, 1);
assert.match(notif, /appli \? \(d\.actuel \? libelleAppareil\(C\.navigateur\(\)\.env\(\)\) : /);
// Démarrage natif : l'import des notifications est réessayé (3 s, puis retour du réseau)
const demarrage = lire("natif/demarrage-natif.js");
assert.match(demarrage, /notifications\(\)\.catch\(\(\) => setTimeout\(\(\) => notifications\(\)\.catch\(\(\) => \{\s*window\.addEventListener\("online", \(\) => notifications\(\)\.catch\(\(\) => \{\}\), \{ once: true \}\);\s*\}\), 3000\)\);/);
console.log("✓ Retouches : textes restants, canal natif du panneau, doublons, reprise de l’import des notifications");
