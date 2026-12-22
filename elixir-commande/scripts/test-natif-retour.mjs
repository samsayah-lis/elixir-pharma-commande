// Node pur : pont, événements et historique en mémoire, aucun réseau.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { demarrer } from "../src/natif/demarrage-natif.js";
import { afficher } from "../src/nouvelle-version.js";

const ancien = globalThis.window, ancienDoc = globalThis.document;
// Propagation DOM : window capture, puis window remontée depuis document.
class Fenetre {
  ecouteurs = [];
  addEventListener(nom, fn, capture = false) { this.ecouteurs.push({ nom, fn, capture }); }
  removeEventListener(nom, fn, capture = false) { this.ecouteurs = this.ecouteurs.filter(e => e.nom !== nom || e.fn !== fn || e.capture !== capture); }
  dispatchEvent(e) { for (const capture of [true, false]) for (const l of this.ecouteurs.filter(l => l.nom === e.type && l.capture === capture)) l.fn(e); }
}
const w = new Fenetre(), appels = [];
let retour, poses = 0;
w.history = { back: () => appels.push("back") };
w.Capacitor = { Plugins: { App: {
  addListener: (nom, fn) => { assert.equal(nom, "backButton"); poses++; retour = fn; },
  minimizeApp: async () => { appels.push("minimize"); },
} } };
globalThis.window = w;
globalThis.document = { dispatchEvent: e => { assert.equal(e.bubbles, true); w.dispatchEvent(e); } };
try {
  demarrer({ pont: true, plateforme: "android" }); demarrer({ pont: true, plateforme: "android" });
  assert.equal(poses, 1);
  const annuler = e => { assert.equal(e.cancelable, true); e.preventDefault(); };
  w.addEventListener("elixir:retour", annuler);
  retour({ canGoBack: true }); retour({ canGoBack: false }); assert.deepEqual(appels, []);
  w.removeEventListener("elixir:retour", annuler);
  retour({ canGoBack: true }); retour({ canGoBack: false }); assert.deepEqual(appels, ["back", "minimize"]);
  await new Promise(resolve => setImmediate(resolve));
} finally { globalThis.window = ancien; globalThis.document = ancienDoc; }
console.log("✓ Retour annulé, historique, minimisation et écoute unique");

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const extrait = app.slice(app.indexOf("  // Ordre de superposition"), app.indexOf("  const [ribFile,"));
const surfaces = ["showPharmacyPicker", "vueClient", "promoPopupOpen", "showMyOrders", "compteOuvert", "notifOuvert", "assistantOuvert", "cartOpen", "sidebarOpen"];
const fermees = [], effets = [];
const contexte = { APPLI: { pont: true }, isDesktop: false, activeTab: "expert", promoSections: [{ active: true }],
  obStep: "email", setObStep() {}, setOnboardingError() {}, compteDisponible: true, fermerCompte: () => fermees.push("compteOuvert"),
  notif: { visible: true }, assistantDispo: true, reorderSuggestions: [{}], window: new Fenetre(),
  onboardingDone: true, showAdmin: false, actingFor: null, reconnexion: false, annulerReconnexion: () => fermees.push("reconnexion"),
  useRef: () => ({ current: null }), useEffect: fn => effets.push(fn) };
for (const nom of surfaces) {
  contexte[nom] = true;
  contexte["set" + nom[0].toUpperCase() + nom.slice(1)] = valeur => { assert.equal(valeur, false); fermees.push(nom); };
}
vm.runInNewContext(extrait, contexte);
const nettoyages = effets.map(fn => fn());
assert(!extrait.includes("showReorder"));
const media = readFileSync(new URL("../src/components/ProductMedia.jsx", import.meta.url), "utf8");
const capture = media.slice(media.indexOf('    if (!APPLI?.pont || !url) return;'), media.indexOf('  }, [onClose, url]);'));
let photos = 0;
const enleverPhoto = vm.runInNewContext(`(function () { ${capture} })()`, { APPLI: { pont: true }, url: "photo", window: contexte.window, onClose: () => photos++ });
const photo = new Event("elixir:retour", { bubbles: true, cancelable: true });
contexte.window.dispatchEvent(photo);
assert.equal(photos, 1); assert.equal(photo.defaultPrevented, true); assert.deepEqual(fermees, []);
enleverPhoto();
for (const nom of surfaces) {
  const e = new Event("elixir:retour", { cancelable: true }); contexte.window.dispatchEvent(e);
  assert.equal(e.defaultPrevented, true); assert.equal(fermees.at(-1), nom);
}
assert.deepEqual(fermees, surfaces);
const vide = new Event("elixir:retour", { cancelable: true }); contexte.window.dispatchEvent(vide);
assert.equal(vide.defaultPrevented, false); nettoyages.forEach(fn => fn?.());
console.log("✓ Surfaces : une seule fermeture par appui, dans l’ordre du rendu");

// Écran de connexion : les surfaces restées ouvertes derrière lui (le panier pendant une reconnexion) ne sont pas à l'écran
for (const [reconnexion, attendu] of [[true, ["reconnexion"]], [false, []]]) {
  const vus = [], eff = [];
  const ctx = { ...contexte, window: new Fenetre(), onboardingDone: false, reconnexion, cartOpen: true, useEffect: fn => eff.push(fn),
    annulerReconnexion: () => vus.push("reconnexion"), setCartOpen: () => vus.push("panier") };
  vm.runInNewContext(extrait, ctx);
  const net = eff.map(fn => fn());
  const e = new Event("elixir:retour", { cancelable: true }); ctx.window.dispatchEvent(e);
  assert.deepEqual([vus, e.defaultPrevented], [attendu, reconnexion]);
  const suite = new Event("elixir:retour", { cancelable: true }); ctx.window.dispatchEvent(suite);
  assert.equal(suite.defaultPrevented, false);   // un seul appui consommé : le suivant laisse l'appli passer en arrière-plan
  net.forEach(fn => fn?.());
}
console.log("✓ Écran de connexion : Retour annule la reconnexion, jamais le panier caché");

const main = readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
const chargement = main.slice(main.indexOf('  const charger = () => import("./natif/demarrage-natif.js")'), main.indexOf('  // Indépendant'))
  .replace('import("./natif/demarrage-natif.js")', 'importer()');
for (const echecs of [0, 1, 2, 3]) {
  let essais = 0, demarrages = 0, timer;
  const fenetre = new EventTarget();
  vm.runInNewContext(chargement, { APPLI: {}, window: fenetre,
    setTimeout: (fn, ms) => { assert.equal(ms, 3000); timer = fn; },
    importer: async () => { if (++essais <= echecs) throw Error("import"); return { demarrer: () => demarrages++ }; } });
  await new Promise(resolve => setImmediate(resolve));
  timer?.(); await new Promise(resolve => setImmediate(resolve));
  fenetre.dispatchEvent(new Event("online")); await new Promise(resolve => setImmediate(resolve));
  fenetre.dispatchEvent(new Event("online")); await new Promise(resolve => setImmediate(resolve));
  assert.equal(essais, Math.min(echecs + 1, 3)); assert.equal(demarrages, echecs < 3 ? 1 : 0);
}
console.log("✓ Import natif : tentative initiale, 3 secondes, puis online une seule fois");

const elements = [];
const doc = { querySelector: () => null, head: { appendChild() {} }, body: { appendChild() {} },
  createElement: () => { const e = { setAttribute() {}, appendChild() {}, addEventListener: (nom, fn) => { e[nom] = fn; } }; elements.push(e); return e; } };
let recharges = 0;
afficher({ doc, fenetre: { setTimeout() {}, location: { reload: () => recharges++ } } });
const bouton = elements.find(e => e.textContent === "Recharger");
bouton.click(); bouton.click(); assert.equal(bouton.disabled, true); assert.equal(recharges, 1);
console.log("✓ Recharger : désactivé au premier appui, un seul rechargement");

for (const fichier of ["../src/App.jsx", "../src/components/OrderEntry.jsx"]) {
  const source = readFileSync(new URL(fichier, import.meta.url), "utf8");
  const ligne = source.split("\n").find(l => l.startsWith("const BoutonScanner ="));
  const charger = vm.runInNewContext(ligne.replace(/import\([^)]*\)/, "echouer()") + "\nBoutonScanner;",
    { React: { lazy: fn => fn }, echouer: async () => { throw Error("hors ligne"); } });
  assert.equal((await charger()).default(), null);
}
console.log("✓ Scanner : import indisponible absorbé dans les deux points d’entrée");

const nettoyageAppareil = app.slice(app.indexOf("  const deconnecterAppareil ="), app.indexOf("  const handleLogout ="));
const debutLogout = app.slice(app.indexOf("  const handleLogout ="), app.indexOf('    setPharmacyName("");', app.indexOf("  const handleLogout =")));
for (const APPLI of [null, { pont: true }]) {
  let nettoyages = 0;
  vm.runInNewContext((nettoyageAppareil + debutLogout).replace('import("./natif/documents.js")', "chargerDocuments()") + "}; handleLogout();",
    { APPLI, DEMO: false, fermetureCompte: { current: { envoi: false } }, localStorage: { removeItem() {} }, setCompteOuvert(v) { assert.equal(v, false); }, oublierAppareilNotifications() {}, chargerDocuments: async () => ({ viderDocuments: async () => nettoyages++ }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(nettoyages, APPLI ? 1 : 0);
}
// Demande de suppression en cours d'envoi : « Se déconnecter » attend la réponse, rien n'est nettoyé ni fermé.
vm.runInNewContext((nettoyageAppareil + debutLogout) + "}; handleLogout();",
  { APPLI: null, DEMO: false, fermetureCompte: { current: { envoi: true } }, localStorage: { removeItem() { assert.fail("nettoyage pendant l'envoi"); } },
    setCompteOuvert() { assert.fail("panneau fermé pendant l'envoi"); }, oublierAppareilNotifications() { assert.fail("appareil oublié pendant l'envoi"); } });
console.log("✓ Déconnexion : cache des documents vidé seulement avec le pont natif ; rien pendant l'envoi d'une demande");

// Plusieurs Retours pendant l'envoi : chacun est consommé ; après l'envoi, une seule fermeture.
{
  const eff = [], vus = [];
  let occupe = true;
  const ctx = { ...contexte, window: new Fenetre(), useEffect: fn => eff.push(fn), fermerCompte: () => { if (occupe) return false; vus.push('compte'); } };
  for (const nom of surfaces) ctx[nom] = nom === 'compteOuvert';
  vm.runInNewContext(extrait, ctx); const net = eff.map(fn => fn());
  for (let i = 0; i < 3; i++) { const e = new Event('elixir:retour', { cancelable: true }); ctx.window.dispatchEvent(e); assert(e.defaultPrevented); }
  assert.deepEqual(vus, []); occupe = false;
  const e = new Event('elixir:retour', { cancelable: true }); ctx.window.dispatchEvent(e); assert(e.defaultPrevented); assert.deepEqual(vus, ['compte']);
  const suite = new Event('elixir:retour', { cancelable: true }); ctx.window.dispatchEvent(suite); assert.equal(suite.defaultPrevented, false);
  net.forEach(fn => fn?.());
}
// Devenir client : Retour restaure l'étape e-mail, sans toucher à l'adresse.
{
  const eff = [], vus = [];
  const ctx = { ...contexte, window: new Fenetre(), onboardingDone: false, obStep: 'new_client', useEffect: fn => eff.push(fn),
    setObStep: v => vus.push(v), setOnboardingError: v => assert.equal(v, '') };
  vm.runInNewContext(extrait, ctx); const net = eff.map(fn => fn());
  const e = new Event('elixir:retour', { cancelable: true }); ctx.window.dispatchEvent(e); assert(e.defaultPrevented); assert.deepEqual(vus, ['email']);
  const suite = new Event('elixir:retour', { cancelable: true }); ctx.window.dispatchEvent(suite); assert.equal(suite.defaultPrevented, false);
  assert(extrait.includes('[obStep, compteOuvert'));
  net.forEach(fn => fn?.());
}
console.log('✓ Retour : fermeture refusée pendant l’envoi et retour de Devenir client');
