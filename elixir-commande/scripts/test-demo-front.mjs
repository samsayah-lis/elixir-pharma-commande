// Sans DOM ni réseau : navigateur en mémoire, vraie porte et vrai handler injectés.
// Lit dist/ s'il est plus récent que src/ ; sinon lance npm run build.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { runInNewContext } from "node:vm";
import http from "node:http";
import https from "node:https";
import http2 from "node:http2";
import net from "node:net";
import tls from "node:tls";
const interdit = () => { throw new Error("Réseau interdit"); };
globalThis.fetch = interdit;
http.request = http.get = https.request = https.get = http2.connect = net.connect = net.createConnection = tls.connect = interdit;
syncBuiltinESMExports();
const intervalle = globalThis.setInterval;
globalThis.setInterval = (...a) => { const t = intervalle(...a); t.unref(); return t; };
const { creerHandler } = await import("../netlify/functions/demo.js");
globalThis.setInterval = intervalle;
const { porteDemo } = await import("../netlify/functions/_demo-porte.js");
const { PRODUITS, MENUS, OFFICINE, RUBRIQUES_DEMO } = await import("../src/demo/jeu.js");
const { DIRECTES } = await import("../src/demo/routes.js");
const actif = await import("../src/demo/actif.js");
const etatLocal = await import("../src/demo/etat-local.js");
const lire = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const pause = () => new Promise(r => setImmediate(r));
const differee = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const rep = (body = { ok: true, magasin: "apple" }, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
class Stockage {
  valeurs = new Map();
  get length() { return this.valeurs.size; }
  key(i) { return [...this.valeurs.keys()][i] ?? null; }
  getItem(k) { return this.valeurs.get(k) ?? null; }
  setItem(k, v) { this.valeurs.set(k, String(v)); }
  removeItem(k) { this.valeurs.delete(k); }
  clear() { this.valeurs.clear(); }
}
let numero = 0;
async function navigateur(repondre = () => rep(), href = "https://demo.example.invalid/") {
  const local = new Stockage(), session = new Stockage(), appels = [], sorties = [], natif = [], elements = [];
  local.setItem("pharmacy_token", "elxdemo.factice");
  const location = { href, ...Object.fromEntries(["origin", "pathname", "hash", "search"].map(k => [k, new URL(href)[k]])), replace: u => sorties.push(u) };
  const transport = async (entree, options) => {
    const req = new Request(entree instanceof Request ? entree : new URL(String(entree), href), options);
    const appel = { url: new URL(req.url), method: req.method, headers: req.headers, body: await req.clone().text(), entree, options };
    appels.push(appel); return repondre(appel);
  };
  const element = () => ({ style: {}, setAttribute(k, v) { this[k] = v; }, appendChild(e) { elements.push(e); } });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { sendBeacon: (...a) => { appels.push({ beacon: a }); return true; } } });
  Object.assign(globalThis, { localStorage: local, sessionStorage: session, location,
    document: { createElement: element, head: element(), body: element() },
    window: { location, fetch: transport, navigator: globalThis.navigator, localStorage: local,
      Capacitor: { Plugins: { Filesystem: { rmdir: async () => natif.push("documents") }, Preferences: { remove: async o => natif.push(o.key) } } } },
  });
  const mode = await import(`../src/demo/mode.js?test=${++numero}`);
  return { mode, local, session, appels, sorties, natif, elements, transport };
}

// Détection une seule fois, stockage refusé toléré, suffixe exact (pas de sous-domaine ajouté).
let b = await navigateur();
assert.equal((await import(`../src/demo/actif.js?test=${++numero}`)).DEMO, true);
b.local.setItem("pharmacy_token", "normal");
const detecte = await import(`../src/demo/actif.js?test=${++numero}`);
assert.equal(detecte.DEMO, false); b.local.setItem("pharmacy_token", "elxdemo.x"); assert.equal(detecte.DEMO, false);
const stock = globalThis.localStorage;
globalThis.localStorage = { getItem() { throw new Error("refus"); } };
assert.equal((await import(`../src/demo/actif.js?test=${++numero}`)).DEMO, false); globalThis.localStorage = stock;
for (const [a, oui] of [[" APPLE@RELECTURE.ELIXIRPHARMA.FR ", true], ["x@relecture.elixirpharma.fr", true], ["apple@relecture.elixirpharma.fr.invalid", false], [null, false]]) assert.equal(actif.estAdresseRelecture(a), oui);
etatLocal.ranger("chaine intacte +/="); assert.equal(etatLocal.lire(), "chaine intacte +/="); etatLocal.effacer(); assert.equal(etatLocal.lire(), "");

// Purge fermée et panier indexé : chaque position conservée correspond à un code du jeu.
b = await navigateur();
for (const k of ["display_config", "admin_promos", "cart_special", "cart_justif", "admin_token", "favoris", "inconnue"]) { b.local.setItem(k, "ancien"); b.session.setItem(k, "ancien"); }
b.local.setItem("pharmacy_refresh_token", "elxdemo.factice"); b.local.setItem("demo_etat", "etat");
b.local.setItem("session_email", "apple@relecture.elixirpharma.fr");
b.local.setItem("cart_quantities", JSON.stringify({ "promo_demo_toilette-0": 2000, "promo_demo_visage-2": 2.9, "promo_demo_visage-3": -1, "promo_demo_visage-99": 1, "master-0": 4, special: 5 }));
assert.equal(await b.mode.installe(), true);
assert.deepEqual([...b.local.valeurs.keys()].sort(), ["pharmacy_token", "pharmacy_refresh_token", "session_name", "session_email", "session_cip", "demo_etat", "cart_quantities"].sort());
assert.equal(b.session.length, 0); assert.equal(b.local.getItem("session_cip"), OFFICINE.cip);
assert.deepEqual(JSON.parse(b.local.getItem("cart_quantities")), { "promo_demo_toilette-0": 999, "promo_demo_visage-2": 2 });
assert.deepEqual(actif.modeDemo.rubriques, [...RUBRIQUES_DEMO, "accueil", "saisie"]); assert.equal(actif.modeDemo.magasin, "apple");
assert(b.elements.some(e => e.role === "status" && e.style.pointerEvents === "none" && e.style.top.includes("safe-area-inset-top")));
assert(b.elements.some(e => e.textContent.includes("@media print")));
const fetchInstalle = globalThis.window.fetch; await b.mode.installe(); assert.equal(globalThis.window.fetch, fetchInstalle);

// URL relative/absolue/URL/Request, corps et méthodes ; chaque appel reprend le jeton rangé.
for (const entree of ["/.netlify/functions/favoris?q=a%20b&x=1&x=2", "https://demo.example.invalid/.netlify/functions/favoris?q=a%20b&x=1&x=2", new URL("https://demo.example.invalid/.netlify/functions/favoris?q=a%20b&x=1&x=2"), new Request("https://demo.example.invalid/.netlify/functions/favoris?q=a%20b&x=1&x=2")]) {
  for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
    b.local.setItem("pharmacy_token", "elxdemo.renouvele");
    const options = { method, headers: { "X-Autre": "oui" }, ...(!["GET", "HEAD"].includes(method) ? { body: "corps intact" } : {}) };
    await globalThis.window.fetch(entree, options); const a = b.appels.at(-1);
    assert.equal(a.url.pathname, "/.netlify/functions/demo"); assert.equal(a.url.searchParams.get("f"), "favoris");
    assert.equal(a.url.searchParams.get("q"), "a b"); assert.deepEqual(a.url.searchParams.getAll("x"), ["1", "2"]);
    assert.equal(a.method, method); assert.equal(a.body, options.body || ""); assert.equal(a.headers.get("X-Autre"), "oui");
    assert.equal(a.headers.get("Authorization"), "Bearer elxdemo.renouvele"); assert.equal(a.headers.get("X-Demo-Etat"), "etat");
  }
}
await globalThis.window.fetch(new Request("https://demo.example.invalid/.netlify/functions/favoris", { method: "POST", body: "corps Request", headers: { "X-Source": "Request" } }));
assert.equal(b.appels.at(-1).body, "corps Request"); assert.equal(b.appels.at(-1).headers.get("X-Source"), "Request");
for (const f of DIRECTES) { await globalThis.window.fetch(`/.netlify/functions/${f}?x=1`); assert.equal(b.appels.at(-1).url.pathname, `/.netlify/functions/${f}`); }
for (const path of ["/", "/assets/morceau.js", "/image.png"]) { await globalThis.window.fetch(path); assert.equal(b.appels.at(-1).entree, path); }
const nombre = b.appels.length;
for (const u of ["https://ailleurs.invalid/x", "//ailleurs.invalid/.netlify/functions/order-save", new Request("https://ailleurs.invalid/x")]) await assert.rejects(globalThis.window.fetch(u), TypeError);
assert.equal(b.appels.length, nombre);
const warn = console.warn, avertis = []; console.warn = (...a) => avertis.push(a);
try { await globalThis.window.fetch("/.netlify/functions/fonction-future"); } finally { console.warn = warn; }
assert.equal(avertis.length, 1); assert.equal(b.appels.at(-1).url.searchParams.get("f"), "fonction-future");
assert.equal(navigator.sendBeacon("https://ailleurs.invalid/x", "x"), false);
assert.equal(navigator.sendBeacon("/.netlify/functions/favoris", "beacon"), true); await globalThis.window.fetch("/.netlify/functions/favoris", { method: "POST" });
assert.equal(b.appels.at(-2).body, "beacon"); assert.equal(b.appels.at(-2).url.searchParams.get("f"), "favoris");

console.log("✓ Détection, purge et réécriture");
// Vraie porte, vrai handler : jamais d'appel réseau même pour la notification d'essai.
const env = { DEMO_OUVERT: "1", DEMO_CODE_APPLE: "111111", DEMO_CODE_GOOGLE: "222222", DEMO_JETON_SECRET: "secret-factice-de-test-uniquement-00000000" };
const notifications = [];
const deps = { env, maintenant: () => new Date("2026-12-22T12:00:00Z"), hoteAutorise: () => true, journal: () => {}, essais: new Map(),
  natif: async (...a) => { notifications.push(a); return { ok: true }; }, limite: { memoire: () => 0, durable: async () => ({ refus: null }) } };
const handler = creerHandler(deps);
const vraiTransport = async a => {
  const f = a.url.pathname.split("/").at(-1);
  const event = { httpMethod: a.method, headers: Object.fromEntries(a.headers), body: a.body, queryStringParameters: Object.fromEntries(a.url.searchParams) };
  if (f === "demo") {
    const r = await handler(event);
    return new Response(r.isBase64Encoded ? Buffer.from(r.body, "base64") : r.body, { status: r.statusCode, headers: r.headers });
  }
  assert(["pharmacy-otp-send", "pharmacy-otp-verify"].includes(f));
  const corps = JSON.parse(a.body), r = await porteDemo(f.endsWith("send") ? "envoi" : "verification", { event, email: corps.email, code: corps.token }, deps);
  return rep(r.corps, r.statusCode);
};
b = await navigateur(vraiTransport);
const email = "apple@relecture.elixirpharma.fr";
const post = (f, body) => globalThis.window.fetch("/.netlify/functions/" + f, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
assert.equal((await (await post("pharmacy-otp-send", { email })).json()).etape, "code");
const porte = await (await post("pharmacy-otp-verify", { email, token: "111111" })).json();
assert.equal(porte.demo, true); assert.equal(porte.success, false);
// Le véritable chemin de nettoyage est attendu, sans dépendre de l'ancien helper qui rend undefined.
const clientNotif = await import("../src/notifications/client.js");
const oubli = differee(); let oubliCommence = false;
clientNotif.installerNavigateur({ enregistrement: async () => null });
b.local.setItem("admin_token", "ancien");
const entree = b.mode.entrer(porte.jeton_demo, email, async () => { oubliCommence = true; await oubli.promise; });
await pause(); assert(oubliCommence); assert.equal(b.sorties.length, 0); assert.equal(b.local.getItem("admin_token"), "ancien");
oubli.resolve(); await entree;
assert.deepEqual(b.natif, ["documents", "elixir_notifications"]); assert.equal(b.local.getItem("admin_token"), null);
assert.equal(b.local.getItem("pharmacy_token"), porte.jeton_demo); assert.equal(b.local.getItem("pharmacy_refresh_token"), porte.jeton_demo);
assert.deepEqual(b.sorties, ["/"]); assert.equal(await b.mode.installe(), true);
const catalogue = await (await globalThis.window.fetch("/.netlify/functions/products-get")).json(); assert.equal(catalogue.products.length, 40);
const recherche = await (await globalThis.window.fetch(`/.netlify/functions/odoo-catalog?q=${PRODUITS[0].cip}`)).json(); assert.equal(recherche.products[0].cip, PRODUITS[0].cip);
await Promise.all([post("favoris", { action: "ajouter", cips: [PRODUITS[0].cip] }), post("favoris", { action: "ajouter", cips: [PRODUITS[1].cip] })]);
assert.deepEqual(new Set((await (await globalThis.window.fetch("/.netlify/functions/favoris")).json()).cips), new Set(PRODUITS.slice(0, 2).map(p => p.cip)));
const [commande] = await Promise.all([post("order-save", { items: [{ cip: PRODUITS[0].cip, qty: 3 }] }).then(r => r.json()), post("restock-alert", { cip: PRODUITS[2].cip })]);
const commandes = await (await globalThis.window.fetch("/.netlify/functions/order-list")).json(); assert(commandes.orders.some(c => c.id === commande.id && c.libelle.includes("non transmise")));
const toutes = await (await globalThis.window.fetch("/.netlify/functions/mes-commandes")).json(); assert(toutes.commandes.every(c => c.etat.includes("exemple")));
assert.equal((await (await globalThis.window.fetch("/.netlify/functions/restock-alert")).json())[0].cip, PRODUITS[2].cip);
const bon = await (await post("mes-commandes", { action: "bons", reference: `DEMO-${commande.id}` })).json();
const pdf = await globalThis.window.fetch(`/.netlify/functions/chat-fichier?id=${encodeURIComponent(bon.fichier_id)}`);
assert.equal(pdf.headers.get("Content-Type"), "application/pdf"); assert((await pdf.text()).startsWith("%PDF"));
const natif = { canal: "apns", jeton: "a".repeat(64), auth: Buffer.alloc(16, 1).toString("base64url") }, endpoint = "apns:" + natif.jeton;
assert.equal((await (await post("push-abonnement", { action: "abonner", natif })).json()).success, true);
assert.equal((await (await post("push-abonnement", { action: "statut", endpoint })).json()).appareil.actuel, true);
assert.equal((await (await post("push-abonnement", { action: "test", endpoint })).json()).success, true); assert.equal(notifications.length, 1);
await b.mode.sortir(); assert.equal(b.local.length + b.session.length, 0);

console.log("✓ Parcours avec le vrai serveur sans réseau");
// Le chemin par défaut attend bien le même client que la déconnexion habituelle.
b = await navigateur();
const liberation = differee(); let desinscrit = false;
clientNotif.installerNavigateur({
  enregistrement: async () => ({ pushManager: { getSubscription: async () => ({
    toJSON: () => ({ endpoint: "apns:" + "b".repeat(64), keys: { auth: "factice" } }),
    unsubscribe: async () => { desinscrit = true; },
  }) } }),
  fetch: async () => { await liberation.promise; return rep({ role: "pharmacie" }); },
});
const nettoyage = b.mode.entrer(porte.jeton_demo, email);
await pause(); assert.equal(b.sorties.length, 0); liberation.resolve(); await nettoyage; assert(desinscrit);
// Horloge doublée : exactement 3 s au plus pour l'oubli, même si sa promesse ne se termine jamais.
b = await navigateur();
const minuteur = globalThis.setTimeout; let borne;
globalThis.setTimeout = (fn, ms) => { borne = ms; return minuteur(fn, 0); };
try { await b.mode.entrer(porte.jeton_demo, email, () => new Promise(() => {})); }
finally { globalThis.setTimeout = minuteur; }
assert.equal(borne, 3000); assert.deepEqual(b.sorties, ["/"]);

// Lectures lentes avant ET pendant une écriture, file libérée après une panne.
let lente, ecriture;
b = await navigateur(async a => {
  if (a.url.searchParams.get("f") === "etat") return rep();
  if (a.method === "GET") { await lente.promise; return rep({}, 200, { "X-Demo-Etat": "ancien" }); }
  await ecriture.promise; return rep({}, 200, { "X-Demo-Etat": "nouveau" });
});
await b.mode.installe(); lente = differee(); ecriture = differee();
const lecture = globalThis.window.fetch("/.netlify/functions/favoris"); await pause();
const ecrit = post("favoris", {}); await pause();
const pendant = globalThis.window.fetch("/.netlify/functions/favoris"); await pause();
ecriture.resolve(); await ecrit; lente.resolve(); await Promise.all([lecture, pendant]); assert.equal(etatLocal.lire(), "nouveau");
let panne = true;
b = await navigateur(a => { if (a.url.searchParams.get("f") === "etat") return rep(); if (panne) { panne = false; throw new TypeError("panne"); } return rep({}, 200, { "X-Demo-Etat": "reprise" }); });
await b.mode.installe(); await assert.rejects(post("favoris", {})); await post("favoris", {}); assert.equal(etatLocal.lire(), "reprise");
b = await navigateur(() => rep({ ok: true }, 200, { "X-Demo-Etat": "reduit" })); await b.mode.installe(); assert.equal(etatLocal.lire(), "reduit");
for (const [status, error, purge] of [[401, "demo_refus", true], [404, "indisponible", true], [404, "introuvable", false], [403, "hors_demo", false]]) {
  b = await navigateur(a => a.url.searchParams.get("f") === "etat" ? rep() : rep({ error }, status)); await b.mode.installe();
  const r = globalThis.window.fetch("/.netlify/functions/chat-fichier");
  if (purge) { await assert.rejects(r); assert.equal(b.local.length + b.session.length, 0); assert.deepEqual(b.sorties, ["/"]); }
  else { assert.equal((await r).status, status); assert(b.local.length > 0); assert.equal(b.sorties.length, 0); }
}
for (const status of [401, 404]) { b = await navigateur(() => rep({ error: "indisponible" }, status)); assert.equal(await b.mode.installe(), false); assert.deepEqual(b.sorties, ["/"]); }
b = await navigateur(() => { throw new TypeError("panne réseau"); }); assert.equal(await b.mode.installe(), true); assert.notEqual(globalThis.window.fetch, b.transport); await assert.rejects(globalThis.window.fetch("https://ailleurs.invalid"), TypeError);
for (const chemin of ["/admin", "/admin/", "/#admin", "/#crm", "/#crm/clients", "/crm"]) { b = await navigateur(() => { throw new Error("appel interdit"); }, "https://demo.example.invalid" + chemin); assert.equal(await b.mode.installe(), false); assert.equal(b.local.length, 0); assert.deepEqual(b.sorties, ["/"]); }

// Une réponse en vol et une écriture en file ne recréent jamais une session après sortir().
const vol = differee();
b = await navigateur(async a => { if (a.url.searchParams.get("f") === "etat") return rep(); await vol.promise; return rep({}, 200, { "X-Demo-Etat": "trop tard" }); });
await b.mode.installe();
const enVol = post("favoris", {}), enFile = post("favoris", {});
const rejets = Promise.all([assert.rejects(enVol), assert.rejects(enFile)]);
await pause(); await b.mode.sortir(); vol.resolve(); await rejets;
assert.equal(b.local.length + b.session.length, 0);
assert.equal(b.appels.length, 2); // etat puis la seule écriture partie avant la déconnexion

console.log("✓ Concurrence et refus");
// Extraits réellement évalués : entrées de connexion et filtre placé après toutes les fusions.
const app = lire("src/App.jsx"), main = lire("src/main.jsx");
const lookup = app.slice(app.indexOf("  const handleEmailLookup ="), app.indexOf("  const handleConfirmPharmacy ="));
const verify = app.slice(app.indexOf("  const handleVerifyOtp ="), app.indexOf("  const handleNewClientSubmit ="));
function connexion(source, nom, response, options = {}) {
  const traces = [], contexte = { emailInput: email, otpInput: "111111", authMode: "legacy", APPLI: null, DEV: true,
    estAdresseRelecture: actif.estAdresseRelecture, codeRelecture: true, ...options,
    fetch: async url => { traces.push(["fetch", url]); return rep(response); },
    chargeMode: async () => ({ entrer: async (...a) => traces.push(["entrer", ...a]) }),
    localStorage: { setItem: () => { throw new Error("Session normale interdite"); } } };
  for (const n of ["setOnboardingError", "setObStep", "setOtpInput", "setCodeRelecture", "setOtpBusy"]) contexte[n] = v => traces.push([n, v]);
  const fn = runInNewContext(source.replaceAll("import.meta.env.DEV", "DEV").replaceAll('import("./demo/mode.js")', "chargeMode()") + `\n${nom}`, contexte);
  return fn().then(() => traces);
}
for (const response of [{ unknown: true }, { success: true }, { demo: true, error: "fermée" }]) {
  const t = await connexion(lookup, "handleEmailLookup", response); assert(!t.some(x => x[1] === "new_client"));
}
let traces = await connexion(lookup, "handleEmailLookup", { demo: true, etape: "code" }); assert(traces.some(x => x[1] === "otp")); assert(traces.some(x => x[1]?.includes?.("pharmacy-otp-send")));
traces = await connexion(lookup, "handleEmailLookup", {}, { DEV: false }); assert(!traces.some(x => x[0] === "fetch")); assert(traces.some(x => x[1]?.includes?.("Elixir Pharma app")));
traces = await connexion(verify, "handleVerifyOtp", { success: true, token: "normal" }); assert(traces.some(x => x[0] === "setOnboardingError" && x[1]));
traces = await connexion(verify, "handleVerifyOtp", { demo: true, jeton_demo: "elxdemo.factice" }); assert(traces.some(x => x[0] === "entrer"));
traces = await connexion(verify, "handleVerifyOtp", { demo: true, error: "fermée" }); assert(traces.some(x => x[1] === "fermée"));
const meta = runInNewContext(app.match(/const SECTION_META = (\{[\s\S]*?\n\});/)[0] + "\nSECTION_META");
const fusion = app.slice(app.indexOf("    const merged = {};", app.indexOf("const CATALOG_WITH_ADMIN")), app.indexOf("  }, [dbProducts", app.indexOf("const CATALOG_WITH_ADMIN")));
const catalogueContexte = { SECTION_META: meta, dbProducts: PRODUITS, campaigns: [], promoSections: MENUS, pharmacyEmail: email, gpAllowed: true, actingFor: null,
  getDisplayConfig: () => ({ customSections: [{ key: "inconnue", label: "Interdit" }], labels: {} }), LABO_SECTIONS: [], cleLabo: () => false, modeDemo: actif.modeDemo };
const filtrer = DEMO => runInNewContext(`(function(){${fusion}})()`, { ...catalogueContexte, DEMO });
{ // liste blanche : les cinq rayons du jeu, plus l'accueil et la saisie (vues sans produit réel) ; rien d'autre
  const cles = Object.keys(filtrer(true));
  assert.deepEqual(cles.filter(k => k.startsWith("promo_")), RUBRIQUES_DEMO);
  assert.deepEqual(cles.filter(k => !k.startsWith("promo_")).sort(), ["accueil", "saisie"]);
} assert(Object.keys(filtrer(false)).includes("groupees"));
assert(!Object.keys(meta).some(k => RUBRIQUES_DEMO.includes(k) && k !== "saisie"));
assert.match(app, /extra=\{!DEMO &&/); assert.match(lire("src/liens-outils.js"), /DEMO \? \[\]/);
assert.match(lire("src/components/MyOrdersPanel.jsx"), /DEMO && <div[^>]*>\{order\.libelle \|\| /);
assert.match(app, /Commande d'exemple : rien n'a été transmis\./);
const branche = main.slice(main.indexOf("if (DEMO) {"), main.indexOf('} else if (import.meta.env.VITE_ESSAI_A_BLANC')) + "}";
for (const resultat of [true, false, "chargement", "installation"]) {
  const appels = [], racine = { appendChild() {} };
  runInNewContext(branche.replaceAll("import('./demo/mode.js')", "chargerMode()").replaceAll("import('./nouvelle-version.js')", "chargerVersion()"), {
    DEMO: true, chargerMode: () => resultat === "chargement" ? Promise.reject(new Error("panne")) : Promise.resolve({ installe: async () => { appels.push("installe"); if (resultat === "installation") throw new Error("panne"); return resultat; } }),
    chargerVersion: () => Promise.resolve({ demarrer() {} }), demarre: () => appels.push("React"), apresDemarrage() {},
    console: { error() {} }, document: { getElementById: () => racine, createElement: () => ({}) }, plugin: () => null,
  });
  await pause(); assert.equal(appels.includes("React"), resultat === true); if (resultat === true) assert.deepEqual(appels, ["installe", "React"]);
  if (typeof resultat === "string") assert.match(racine.textContent, /Review mode unavailable/);
}
// Aucun autre transport vers les fonctions n'est apparu depuis la mise en place de l'intercepteur.
assert(!fichiers(new URL("../src/", import.meta.url)).filter(f => /\.(js|jsx)$/.test(f.pathname)).some(f => /new\s+XMLHttpRequest\b/.test(readFileSync(f, "utf8"))));
const banc = lire("scripts/banc/plugin.mjs");
assert.match(banc, /import\("\.\.\/\.\.\/netlify\/functions\/demo.js"\)\.then\(m => m.creerHandler\(depsDemo\)\)/);
assert.doesNotMatch(banc, /import \{ creerHandler \} from/);
assert.match(banc, /await porteDemo\([\s\S]*?depsDemo\)/);
assert.match(banc, /DEMO_CODE_APPLE: "111111", DEMO_CODE_GOOGLE: "222222"/);
assert.match(banc, /DEMO_JETON_SECRET: randomBytes\(32\)/);
// Réutilisation de la logique AST du lot 7b (non exportée) : toutes les fonctions de src doivent rester classées.
const contrat = spawnSync(process.execPath, [new URL("test-demo-contrat.mjs", import.meta.url).pathname], { encoding: "utf8" });
assert.equal(contrat.status, 0, contrat.stdout + contrat.stderr);

// Dist frais seulement : aucun produit du jeu ni implémentation du mode dans le JS principal.
function fichiers(url) { return readdirSync(url, { withFileTypes: true }).flatMap(f => { const u = new URL(f.name + (f.isDirectory() ? "/" : ""), url); return f.isDirectory() ? fichiers(u) : [u]; }); }
const dist = new URL("../dist/", import.meta.url), index = new URL("index.html", dist);
const plusRecent = Math.max(...fichiers(new URL("../src/", import.meta.url)).map(f => statSync(f).mtimeMs));
if (!existsSync(index) || statSync(index).mtimeMs < plusRecent) {
  const build = spawnSync("npm", ["run", "build"], { cwd: new URL("../", import.meta.url), encoding: "utf8", timeout: 120000 });
  assert.equal(build.status, 0, build.stdout + build.stderr); console.log("demo-front : npm run build exécuté (dist absent ou périmé)");
} else console.log("demo-front : lecture de dist/ frais, aucun rebuild");
const assets = new URL("assets/", dist), noms = readdirSync(assets);
const principal = noms.filter(n => /^index-.*\.js$/.test(n)).map(n => readFileSync(new URL(n, assets), "utf8")).join("\n");
assert(principal.length > 0);
for (const p of PRODUITS) { assert(!principal.includes(p.name)); assert(!principal.includes(p.name.split(" — ")[1])); }
assert(!principal.includes("Compte de relecture — aucune commande")); assert(!principal.includes("demo/mode.js"));
assert(noms.some(n => /^mode-.*\.js$/.test(n) && readFileSync(new URL(n, assets), "utf8").includes("aucune commande")));
console.log("✓ demo-front : purge, transport, concurrence, refus, connexion, parcours complet, menus et morceaux séparés");
