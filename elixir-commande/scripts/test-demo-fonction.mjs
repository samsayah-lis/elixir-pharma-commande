// Toutes les données et variables sont inventées. Barrière réseau installée AVANT les imports applicatifs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import { inflateSync } from "node:zlib";
import { createRequire, syncBuiltinESMExports } from "node:module";
import http from "node:http";
import https from "node:https";
import http2 from "node:http2";
import net from "node:net";
import tls from "node:tls";
import { generateKeyPairSync } from "node:crypto";
import { EventEmitter } from "node:events";
const { parse } = createRequire(import.meta.url)("espree");
export let reseau = 0;
const interdit = () => { reseau++; throw new Error("Réseau interdit dans les tests demo"); };
globalThis.fetch = interdit;
http.request = http.get = https.request = https.get = http2.connect = net.connect = net.createConnection = tls.connect = interdit;
syncBuiltinESMExports();
process.env = { TZ: "UTC", SUPABASE_URL: "https://compteurs.example.invalid", SUPABASE_KEY: "factice", GP_KEY_SECRET: "secret-compteurs-factice" };
// rate-limit.js garde un intervalle de ménage : ne pas retenir le processus de test.
const intervalle = globalThis.setInterval;
globalThis.setInterval = (...a) => { const t = intervalle(...a); t.unref(); return t; };
export const { creerHandler } = await import("../netlify/functions/demo.js");
globalThis.setInterval = intervalle;
export const { configDemo, signer } = await import("../netlify/functions/_demo-jeton.js");
export const { PRODUITS, OFFICINE } = await import("../src/demo/jeu.js");
export const { ROUTES, HORS_DEMO } = await import("../src/demo/routes.js");
export const env = { DEMO_OUVERT: "1", DEMO_CODE_APPLE: "123456", DEMO_CODE_GOOGLE: "654321", DEMO_JETON_SECRET: "secret-factice-de-test-uniquement-00000000" };
export const instant = Date.parse("2026-12-22T10:00:00Z");
export const hote = "commandes-elixir.netlify.app";
export const json = r => JSON.parse(r.body);
export const encode = o => Buffer.from(JSON.stringify(o)).toString("base64url");
export function contexte(options = {}) {
  let t = options.t ?? instant;
  const maintenant = () => new Date(t);
  const envois = [], compteurs = [], logs = [];
  const handler = creerHandler({ env, maintenant, journal: x => logs.push(x),
    natif: async (...a) => { envois.push(a); return { ok: true }; },
    limite: { memoire: () => 0, durable: async (...a) => { compteurs.push(a); return { refus: null }; } }, ...options.deps });
  const jeton = () => signer(configDemo(options.deps?.env || env), { c: "apple" }, maintenant);
  const event = (f, method = "GET", body = {}, q = {}, headers = {}) => ({ httpMethod: method,
    headers: { host: hote, Authorization: `Bearer ${jeton()}`, ...headers }, queryStringParameters: { f, ...q }, body: JSON.stringify(body) });
  const appel = (...a) => handler(event(...a));
  return { handler, event, appel, envois, compteurs, logs, avancer: ms => { t += ms; }, jeton };
}
// Liste fermée : chaque ajout au périmètre nécessite une revue explicite.
const modulesAdmis = ["netlify/functions/cors.js", "netlify/functions/_demo-jeton.js", "netlify/functions/_api-http.js",
  "netlify/functions/_recherche.js", "src/demo/jeu.js", "netlify/functions/_demo-pdf.js", "netlify/functions/_push-natif.js", "netlify/functions/_push-cles.js",
  "src/notifications/regles.js", "netlify/functions/_push-charge.js", "netlify/functions/_kv.js", "netlify/functions/rate-limit.js",
  "netlify/functions/_demo-etat.js", "netlify/functions/_demo-notif.js", "src/demo/routes.js", "src/livraison.js", "netlify/functions/demo.js"];
export function grapheImports(remplacements = {}) {
  const racine = fileURLToPath(new URL("../", import.meta.url));
  const admis = new Set(modulesAdmis.map(f => resolve(racine, f))), vus = new Set();
  function visite(f) {
    assert(admis.has(f), `Module hors liste blanche : ${f}`);
    if (vus.has(f)) return; vus.add(f);
    const source = remplacements[f.slice(racine.length)] ?? readFileSync(f, "utf8");
    const arbre = parse(source, { ecmaVersion: "latest", sourceType: "module" });
    function parcours(n) {
      if (!n || typeof n !== "object") return;
      if (n.type === "Literal") assert(!["require", "createRequire", "eval", "Function"].includes(n.value), `Chargement indirect : ${f}`);
      if (n.type === "Identifier") assert(!["require", "createRequire", "eval", "Function"].includes(n.name), `Chargement indirect : ${f}`);
      if (["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression"].includes(n.type) && n.source) {
        assert(n.source.type === "Literal" && typeof n.source.value === "string", `Import calculé : ${f}`);
        const chemin = n.source.value;
        if (chemin.startsWith(".")) visite(resolve(dirname(f), chemin));
        else assert(["node:crypto", "node:http2", "pdf-lib"].includes(chemin), `Externe hors liste blanche : ${chemin}`);
      }
      for (const v of Object.values(n)) if (Array.isArray(v)) v.forEach(parcours); else if (v && typeof v === "object") parcours(v);
    }
    parcours(arbre);
  }
  visite(resolve(racine, "netlify/functions/demo.js"));
  return vus;
}
function testsGraphe() {
  assert.equal(grapheImports().size, modulesAdmis.length);
  for (const source of [
    'import {\n x,\n} from "./auth.js";', 'import{x}from"./auth.js";',
    'export {\n x\n} from "./auth.js";', 'export * from "./auth.js";',
    'import "./send-email.js";', 'import "node:child_process";', 'import "web-push";',
    'import(foo);', 'import(`./auth.js`);', 'require("./auth.js");',
    'createRequire(import.meta.url)("./auth.js");', 'eval("x");', 'globalThis["eval"]("x");',
  ]) {
    // Un module intermédiaire : on vérifie aussi la récursion, pas seulement la racine.
    assert.throws(() => grapheImports({ "netlify/functions/demo.js": 'import "./_demo-pdf.js";', "netlify/functions/_demo-pdf.js": source }), undefined, source);
  }
  for (const source of ['import{pdfSpecimen}from"./_demo-pdf.js";', 'import {\n pdfSpecimen,\n} from "./_demo-pdf.js";',
    'export {\n pdfSpecimen\n} from "./_demo-pdf.js";', 'await import("./_demo-pdf.js");'])
    assert([...grapheImports({ "netlify/functions/demo.js": source })].some(f => f.endsWith("_demo-pdf.js")));
}
export async function testsFonction() {
  const c = contexte();
  for (const f of ROUTES) for (const methode of ["GET", "POST"]) {
    const r = await c.appel(f, methode);
    assert([200, 400, 403, 404, 503].includes(r.statusCode), `${f} : ${r.statusCode}`);
    assert.notEqual(r.statusCode, 401, f);
    assert.equal(r.headers["Cache-Control"], "no-store");
  }
  const event = c.event("etat");
  assert.equal((await creerHandler({ env: {} })({ ...event, httpMethod: "OPTIONS" })).statusCode, 204);
  assert.equal((await creerHandler({ env: {} })(event)).statusCode, 404);
  assert.equal((await c.handler({ ...event, headers: { ...event.headers, host: "apercu--commandes-elixir.netlify.app" } })).statusCode, 404);
  for (const token of ["", "elxdemo.forge.invalide", signer(configDemo(env), { c: "apple" }, () => new Date(instant - 31 * 86400e3)),
    signer(configDemo({ ...env, DEMO_CODE_APPLE: "987654" }), { c: "apple" }, () => new Date(instant))]) {
    const r = await c.handler({ ...event, headers: { host: hote, authorization: `Bearer ${token}` } });
    assert.equal(r.statusCode, 401); assert.equal(json(r).error, "demo_refus");
  }
  assert.equal((await c.appel("")).statusCode, 400);
  for (const f of HORS_DEMO) { const r = await c.appel(f); assert.equal(r.statusCode, 403, f); assert.equal(json(r).error, "hors_demo"); }   // jamais le 404 « indisponible » de la porte fermée
  assert.deepEqual(json(await c.appel("future-fonction")), {}); assert.equal(c.logs.length, 1);
  const { vide, lireEtat } = await import("../netlify/functions/_demo-etat.js");
  const mauvais = ["x".repeat(4097), "{illisible", encode({ ...vide(), favoris: ["2999999999999"] }),
    encode({ ...vide(), commandes: [{ id: instant, t: instant, lignes: [[PRODUITS[0].cip, 1000]] }] }),
    encode({ ...vide(), commandes: [{ id: instant, t: instant + 999999, lignes: [[PRODUITS[0].cip, 1]] }] }),
    Buffer.from('{"v":1,"commandes":[],"favoris":[],"alertes":[],"notif":{"categories":[]},"__proto__":{"pollue":true}}').toString("base64url"),
    encode({ ...vide(), commandes: [{ id: instant, t: instant, lignes: Array.from({ length: 41 }, () => [PRODUITS[0].cip, 1]) }] }),
    Buffer.from("{cassé").toString("base64url"),
    encode({ ...vide(), notif: { categories: [], endpoint_abrege: ["apns:" + "a".repeat(32)] } })];
  for (const s of mauvais) {
    assert.deepEqual(lireEtat(s, instant), vide());
    assert.deepEqual(json(await c.appel("favoris", "GET", {}, {}, { "X-Demo-Etat": s })).cips, []);
  }
  assert.equal({}.pollue, undefined);
  let etat;
  const sauvegarde = await c.appel("order-save", "POST", { items: [{ cip: PRODUITS[0].cip, qty: 6, name: "TEXTE_HOSTILE", pn: -800 }, { cip: "inconnu", qty: 2 }] });
  assert.equal(sauvegarde.statusCode, 200); etat = sauvegarde.headers["X-Demo-Etat"];
  const commandes = json(await c.appel("order-list", "GET", {}, {}, { "X-Demo-Etat": etat })).orders;
  assert.equal(commandes.length, 9); assert.equal(commandes[0].items[0].name, PRODUITS[0].name);
  assert.equal(commandes[0].items[0].pn, PRODUITS[0].price_tiers[0].price);
  assert(!JSON.stringify(commandes).includes("TEXTE_HOSTILE"));
  assert.equal((await c.appel("order-save", "POST", { items: [{ cip: "inconnu", qty: 1 }] })).statusCode, 400);
  c.avancer(300001);
  assert.match(json(await c.appel("order-list", "GET", {}, {}, { "X-Demo-Etat": etat })).orders.find(o => o.appareil).libelle, /préparée/);
  assert.deepEqual(json(await c.appel("mes-commandes", "GET", {}, {}, { "X-Demo-Etat": etat })).en_attente, []);
  const fichier = json(await c.appel("mes-commandes", "POST", { action: "bons", reference: "DEMO-001" })).fichier_id;
  const pdf = await c.appel("chat-fichier", "GET", {}, { id: fichier });
  assert.equal(pdf.statusCode, 200); assert.equal(pdf.isBase64Encoded, true);
  const brut = Buffer.from(pdf.body, "base64"); assert.equal(brut.subarray(0, 4).toString(), "%PDF");
  let contenu = brut.toString("latin1");
  for (const m of contenu.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try { contenu += inflateSync(Buffer.from(m[1], "latin1")).toString("latin1"); } catch { /* flux non compressé */ }
  }
  // pdf-lib encode les chaînes de texte en hexadécimal dans les flux.
  contenu += [...contenu.matchAll(/<([0-9a-fA-F]+)>/g)].map(m => Buffer.from(m[1], "hex").toString("latin1")).join("\n");
  assert.match(contenu, /SP[ÉE]CIMEN/);
  for (const interdit of ["SIRET", "TVA intracommunautaire", "Facture", hote, "expepharma"]) assert(!contenu.includes(interdit), interdit);
  assert.equal((await c.appel("chat-fichier", "GET", {}, { id: fichier.slice(0, -5) + "aaaaa" })).statusCode, 404);
  assert.equal((await c.appel("chat-fichier", "GET", {}, { id: "non-signe" })).statusCode, 404);
  c.avancer(900001); assert.equal((await c.appel("chat-fichier", "GET", {}, { id: fichier })).statusCode, 404);
  const n = contexte();
  const natif = { canal: "apns", jeton: "a".repeat(64), auth: Buffer.alloc(16, 1).toString("base64url") }, endpoint = `apns:${natif.jeton}`;
  let e = "";
  async function push(action, b = {}) {
    const r = await n.appel("push-abonnement", "POST", { action, ...b }, {}, { "X-Demo-Etat": e });
    e = r.headers["X-Demo-Etat"] || e; return r;
  }
  assert.equal(json(await push("abonner", { natif, categories: ["stock"] })).appareil.actuel, true);
  assert(!Buffer.from(e, "base64url").toString().includes(natif.jeton));
  assert.equal(json(await push("statut", { endpoint })).appareils.length, 1);
  await push("categories", { endpoint, categories: ["commandes"] });
  assert.deepEqual(json(await push("statut", { endpoint })).appareil.categories, ["commandes"]);
  const avant = e;
  assert.equal((await push("test", { endpoint: "https://example.invalid/push" })).statusCode, 400);
  assert.equal(n.envois.length, 0); assert.equal(n.compteurs.length, 0);
  assert.equal((await push("test", { endpoint })).statusCode, 200); assert.equal(e, avant);
  assert.equal(n.envois.length, 1);
  assert.equal(JSON.parse(n.envois[0][1]).corps, "Notification d'essai du compte de relecture.");
  // Nouvelle instance : le seul état fourni par le téléphone suffit à retrouver les catégories.
  assert.deepEqual(json(await contexte().appel("push-abonnement", "POST", { action: "statut", endpoint }, {}, { "X-Demo-Etat": e })).appareil.categories, ["commandes"]);
  await push("retirer", { endpoint });
  assert.equal(json(await push("statut")).appareil, null);
  assert.equal(json(await push("oublier", { endpoint })).success, true);
  // Réglages et essai seulement après activation (comme la vraie fonction) : l'état d'un appareil activé est joint
  const active = async (ep) => { const i = ep.indexOf(":");
    return { "X-Demo-Etat": (await contexte().appel("push-abonnement", "POST", { action: "abonner", natif: { canal: ep.slice(0, i), jeton: ep.slice(i + 1), auth: natif.auth } })).headers["X-Demo-Etat"] }; };
  const hActif = await active(endpoint);
  assert.equal((await contexte().appel("push-abonnement", "POST", { action: "test", endpoint })).statusCode, 404);
  assert.equal((await contexte().appel("push-abonnement", "POST", { action: "categories", endpoint, categories: ["stock"] })).statusCode, 404);
  assert.equal((await contexte().appel("push-abonnement", "POST", { action: "test", endpoint: "apns:" + "c".repeat(64) }, {}, hActif)).statusCode, 404);   // autre appareil
  const desactive = await contexte().appel("push-abonnement", "POST", { action: "retirer", endpoint }, {}, hActif);
  assert.equal(json(await contexte().appel("push-abonnement", "POST", { action: "statut", endpoint }, {}, { "X-Demo-Etat": desactive.headers["X-Demo-Etat"] })).appareil, null);
  const limite = contexte({ deps: { limite: { durable: async () => ({ refus: null }) } } });
  for (let i = 0; i < 4; i++) assert.equal((await limite.appel("push-abonnement", "POST", { action: "test", endpoint }, {}, hActif)).statusCode, i < 3 ? 200 : 429);
  limite.avancer(600001); assert.equal((await limite.appel("push-abonnement", "POST", { action: "test", endpoint }, {}, hActif)).statusCode, 200);
  const plafond = contexte({ deps: { limite: { memoire: () => 0, durable: async (compteurs, secondes) => {
    assert.deepEqual(compteurs, [{ nom: "demo-push-appareil", valeur: endpoint, max: 5 }, { nom: "demo-push", valeur: "global", max: 200 }]); assert.equal(secondes, 86400); return { refus: { retryAfter: 30 } }; } } } });
  assert.equal((await plafond.appel("push-abonnement", "POST", { action: "test", endpoint }, {}, hActif)).statusCode, 429);
  assert.equal(plafond.envois.length, 0); assert.equal((await plafond.appel("etat")).statusCode, 200);
  const panne = contexte({ deps: { limite: { durable: async () => { throw new Error("kv indisponible"); } } } });
  for (let i = 0; i < 4; i++) assert.equal((await panne.appel("push-abonnement", "POST", { action: "test", endpoint }, {}, hActif)).statusCode, i < 3 ? 200 : 429);
  // Réécritures successives : état complet, limites 8 commandes / 40 lignes / 4 Ko, aucune mémoire d'appareil au serveur.
  let complet = "";
  for (let i = 0; i < 10; i++) {
    const r = await c.appel("order-save", "POST", { items: PRODUITS.map(p => ({ cip: p.cip, qty: 999 })) }, {}, { "X-Demo-Etat": complet });
    complet = r.headers["X-Demo-Etat"]; assert(complet.length <= 4096);
    const lu = lireEtat(complet, instant + 1200002); assert(lu.commandes.length > 0 && lu.commandes.length <= 8); assert.equal(lu.commandes[0].lignes.length, 40);
  }
  assert.equal(json(await contexte().appel("order-list")).orders.length, 8);
  let favori = await c.appel("favoris", "POST", { action: "ajouter", cips: [PRODUITS[0].cip] });
  assert.deepEqual(json(await c.appel("favoris", "GET", {}, {}, { "X-Demo-Etat": favori.headers["X-Demo-Etat"] })).cips, [PRODUITS[0].cip]);
  favori = await c.appel("favoris", "POST", { action: "retirer", cips: [PRODUITS[0].cip] }, {}, { "X-Demo-Etat": favori.headers["X-Demo-Etat"] });
  assert.deepEqual(json(favori).cips, []);
  const alerte = await c.appel("restock-alert", "POST", { cip: PRODUITS[8].cip, product_name: "HOSTILE" });
  const hh = { "X-Demo-Etat": alerte.headers["X-Demo-Etat"] };
  assert.equal(json(await c.appel("restock-alert", "GET", {}, {}, hh))[0].product_name, PRODUITS[8].name);
  const retire = await c.appel("restock-alert", "DELETE", {}, { cip: PRODUITS[8].cip }, hh);
  assert.deepEqual(json(await c.appel("restock-alert", "GET", {}, {}, { "X-Demo-Etat": retire.headers["X-Demo-Etat"] })), []);
  assert.equal((await n.appel("push-abonnement", "POST", { action: "test", endpoint: "fcm:" + "b".repeat(64) }, {}, await active("fcm:" + "b".repeat(64)))).statusCode, 200);
  assert.deepEqual(json(await n.appel("push-abonnement")).natif, { apns: false, fcm: false });
  for (const action of ["products", "submit", "mes_demandes", "commander", "rx_upload", "config_get", "config_save", "list", "suivi", "send", "ignore", "preview", "rx_get", "test_mail", "test_portail", "run", "product_lookup"])
    assert.equal((await c.appel("lab-justif", "POST", { action })).statusCode, 200);
  testsGraphe();
  await regressions();
  await transportsReels();
  assert.equal(reseau, 0);
  console.log("demo-fonction : routes, refus, état, documents, notifications et graphe OK (aucun réseau)");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await testsFonction();

async function regressions() {
  const { vide, lireEtat, JOUR } = await import("../netlify/functions/_demo-etat.js");
  const { dateFr, resumeLignes } = await import("../src/mes-commandes-format.js");
  // 2 : entrées hostiles et exception interne, réponse maîtrisée avec CORS, sans trace.
  const c = contexte();
  for (const key of [{ toString: 1 }, JSON.parse("[".repeat(20000) + "0" + "]".repeat(20000))]) {
    const event = c.event("config-get", "POST");
    // JSON.stringify récursif déborde lui-même : le corps hostile est construit directement.
    event.body = Array.isArray(key) ? '{"key":' + "[".repeat(20000) + "0" + "]".repeat(20000) + "}" : JSON.stringify({ key });
    assert.equal((await c.handler(event)).statusCode, 200);
  }
  assert.equal(json(await c.appel("config-get", "POST", { key: "a".repeat(200) })).key.length, 100);
  assert.equal((await c.appel("stock-get", "GET", {}, { cips: {} })).statusCode, 200);
  const natif = { canal: "apns", jeton: "a".repeat(64), auth: Buffer.alloc(16, 1).toString("base64url") };
  for (const champ of ["canal", "jeton", "auth"]) assert.equal((await c.appel("push-abonnement", "POST", { action: "abonner", natif: { ...natif, [champ]: { toString: 1 } } })).statusCode, 400);
  const erreurs = [], defaut = contexte({ deps: { maintenant: () => { throw new Error("detail-interdit"); }, journal: x => erreurs.push(x) } });
  const r = await defaut.appel("etat");
  assert.equal(r.statusCode, 500); assert.deepEqual(json(r), { error: "erreur" });
  assert.equal(r.headers["Cache-Control"], "no-store"); assert(Object.hasOwn(r.headers, "Access-Control-Allow-Origin"));
  assert.deepEqual(erreurs, [{ evt: "demo_erreur", f: "etat" }]);
  const defautAsync = contexte({ deps: { limite: { memoire: () => { throw new Error("detail-interdit"); } } } });
  const actif = (await c.appel("push-abonnement", "POST", { action: "abonner", natif })).headers["X-Demo-Etat"];
  assert.equal((await defautAsync.appel("push-abonnement", "POST", { action: "test", endpoint: `apns:${natif.jeton}` }, {}, { "X-Demo-Etat": actif })).statusCode, 500);
  assert.deepEqual(defautAsync.logs, [{ evt: "demo_erreur", f: "push-abonnement" }]);

  // 4, 6, 7, 8, 9, 16 : ordre, heure stable, progression et formats réellement lus par le front.
  const saved = await c.appel("order-save", "POST", { items: [{ cip: PRODUITS[0].cip, qty: 3 }] });
  const h = { "X-Demo-Etat": saved.headers["X-Demo-Etat"] }, ref = `DEMO-${json(saved).id}`;
  const initiales = json(await c.appel("order-list")).orders.map(o => o.date);
  for (const avance of [60000, 240000, 120000]) {
    c.avancer(avance);
    const liste = json(await c.appel("order-list", "GET", {}, {}, h)).orders;
    assert.equal(liste[0].reference, ref); assert.equal(liste[0].processed, false);
    assert.deepEqual(liste.slice(1).map(o => o.date), initiales);
    assert.equal(json(await c.appel("mes-commandes", "GET", {}, {}, h)).commandes[0].reference, ref);
  }
  assert(!json(await c.appel("mes-commandes", "GET", {}, { etat: "en_cours" }, h)).commandes.some(o => o.reference === ref));
  assert(json(await c.appel("mes-commandes", "GET", {}, { etat: "sorties" }, h)).commandes.some(o => o.reference === ref));
  const detail = json(await c.appel("mes-commandes", "GET", {}, { reference: ref }, h)).commandes[0];
  assert(detail.lignes.every(l => l.servi === l.commande && l.non_servi === 0));
  assert(detail.etapes.every(e => e.fait));
  for (const commande of json(await c.appel("mes-commandes", "GET", {}, {}, h)).commandes) {
    const d = json(await c.appel("mes-commandes", "GET", {}, { reference: commande.reference }, h)).commandes[0];
    for (const etape of d.etapes) if (etape.date !== null) { assert.match(etape.date, /^\d{4}-\d{2}-\d{2}$/); assert(dateFr(etape.date)); }
    assert.equal(commande.lignes_non_servies, d.lignes.filter(l => l.servi === 0 && l.non_servi > 0).length);
    assert.equal(commande.lignes_partielles, d.lignes.filter(l => l.servi > 0 && l.non_servi > 0).length);
    if (["DEMO-004", "DEMO-008"].includes(commande.reference)) assert.equal(resumeLignes(commande), "2 lignes · 1 partielle");
  }
  for (const [iso, jour, heure] of [["2026-12-22T23:30:00Z", "2026-12-23", "00:30"], ["2026-07-12T23:30:00Z", "2026-07-13", "01:30"]]) {
    const nuit = contexte({ t: Date.parse(iso) });
    const save = await nuit.appel("order-save", "POST", { items: [{ cip: PRODUITS[0].cip, qty: 1 }] });
    const headers = { "X-Demo-Etat": save.headers["X-Demo-Etat"] };
    const d = json(await nuit.appel("mes-commandes", "GET", {}, {}, headers)).commandes[0];
    assert.equal(d.reference, `DEMO-${json(save).id}`); assert.equal(d.date, jour); assert.equal(d.heure, heure);
    assert.equal(json(await nuit.appel("order-list", "GET", {}, { debut: jour }, headers)).orders.length, 1);
  }
  // 18 : seules les entrées invalides disparaissent ; une lecture rend aussitôt l'état retenu.
  const riche = { ...JSON.parse(Buffer.from(actif, "base64url")), commandes: [{ id: instant, t: instant, lignes: [[PRODUITS[0].cip, 2]] }], favoris: [PRODUITS[1].cip], alertes: [PRODUITS[2].cip] };
  const abime = { ...riche, commandes: [...riche.commandes, { id: instant - 1, t: instant - 91 * JOUR, lignes: [[PRODUITS[0].cip, 2]] }, { lignes: [] }],
    favoris: [...riche.favoris, "inconnu", null], alertes: [...riche.alertes, "inconnu"], notif: { ...riche.notif, categories: [...riche.notif.categories, "inconnue"] } };
  const reduit = await contexte().appel("favoris", "GET", {}, {}, { "X-Demo-Etat": encode(abime) });
  assert.deepEqual(lireEtat(reduit.headers["X-Demo-Etat"], instant), riche);
  const ancien = lireEtat(encode(riche), instant + 91 * JOUR);
  assert.deepEqual(ancien, { ...riche, commandes: [] });
  for (const brut of ["cassé", encode({ ...riche, v: 999 }), encode({ ...riche, favoris: {} }), encode({ ...riche, intrus: true })]) {
    const lu = await contexte().appel("favoris", "GET", {}, {}, { "X-Demo-Etat": brut });
    assert.equal(lu.headers["X-Demo-Etat"], encode(vide()));
  }
  const neuf = { ...riche, commandes: Array.from({ length: 9 }, (_, i) => ({ id: instant - i, t: instant, lignes: [[PRODUITS[0].cip, 1]] })) };
  assert.equal(lireEtat(encode(neuf), instant).commandes.length, 8);
  assert.equal((await contexte().appel("favoris", "GET", {}, {}, { "X-Demo-Etat": encode(riche) })).headers["X-Demo-Etat"], undefined);

  // 10 : rotation abonner(nouveau) puis oublier(ancien), retrait étranger ou sans endpoint sans effet.
  let etat = actif;
  const autre = { ...natif, jeton: "b".repeat(64) }, endpoint = `apns:${autre.jeton}`;
  async function push(action, b = {}) {
    const r = await c.appel("push-abonnement", "POST", { action, ...b }, {}, { "X-Demo-Etat": etat });
    etat = r.headers["X-Demo-Etat"] || etat; return r;
  }
  await push("abonner", { natif: autre }); const avant = etat;
  for (const [action, b] of [["oublier", { endpoint: `apns:${natif.jeton}` }], ["retirer", { endpoint: `apns:${natif.jeton}` }], ["retirer", {}]]) {
    assert.equal((await push(action, b)).headers["X-Demo-Etat"], undefined); assert.equal(etat, avant);
  }
  assert.equal(json(await push("statut", { endpoint })).appareil.actuel, true);
  assert.equal((await push("test", { endpoint })).statusCode, 200);
  await push("retirer", { id: "demo-appareil" }); assert.equal(json(await push("statut", { endpoint })).appareil, null);
  await push("abonner", { natif: autre }); await push("oublier", { endpoint }); assert.equal(json(await push("statut", { endpoint })).appareil, null);

  // 1 : restitution sur toutes les formes d'échec, jamais après succès.
  for (const [resultat, code] of [[{ ok: false, retiree: true }, 410], [{ ok: false }, 502], [{ ok: false, configuration: true }, 503], [null, 502], [{ ok: true }, 200]]) {
    let rendus = 0;
    const echec = contexte({ deps: { natif: async () => { if (!resultat) throw new Error("transport"); return resultat; },
      limite: { memoire: () => 0, durable: async () => ({ refus: null, liberer: async () => { rendus++; } }) } } });
    const r = await echec.appel("push-abonnement", "POST", { action: "test", endpoint: `apns:${natif.jeton}` }, {}, { "X-Demo-Etat": actif });
    assert.equal(r.statusCode, code); assert.equal(rendus, code === 200 ? 0 : 1);
  }
  // 20 : flux PDF réel, troncature WinAnsi, montants français et filigrane traversant les premières lignes.
  const { pdfSpecimen } = await import("../netlify/functions/_demo-pdf.js");
  const brut = Buffer.from(await pdfSpecimen({ reference: "DEMO-TEST", date: new Date(instant).toISOString(), items: [{ name: "Nom inventé très long ".repeat(12), qty: 2, pn: 12, total: 24 }] }, new Date(instant)));
  let flux = "";
  for (const m of brut.toString("latin1").matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) flux += inflateSync(Buffer.from(m[1], "latin1")).toString("latin1");
  const textes = [...flux.matchAll(/<([0-9a-fA-F]+)>/g)].map(m => Buffer.from(m[1], "hex").toString("latin1")).join("\n");
  assert(textes.includes("12,00 \x80")); assert(textes.includes("24,00 \x80")); assert(textes.includes("\x85")); assert(!textes.includes("?"));
  assert.match(flux, /0\.75 0\.75 0\.75 rg/); assert.match(flux, /85 480 Tm/);
  assert.match(brut.toString("latin1"), /\/ca 0\.6/);
}

// 1 et 21 : vraies limiteDurable et envoyerNatif. Seuls fetch et HTTP/2 sont des espions sans socket.
async function transportsReels() {
  const { limiteDurable } = await import("../netlify/functions/rate-limit.js");
  const { envoyerNatif } = await import("../netlify/functions/_push-natif.js");
  const pem = (type, options) => generateKeyPairSync(type, options).privateKey.export({ type: "pkcs8", format: "pem" });
  const configuration = { ...env, APNS_KEY_P8: pem("ec", { namedCurve: "prime256v1" }), APNS_KEY_ID: "DEMO000001", APNS_TEAM_ID: "DEMO000002", APNS_TOPIC: "invalid.example.demo",
    FCM_PRIVATE_KEY: pem("rsa", { modulusLength: 2048 }), FCM_PROJECT_ID: "projet-demo", FCM_CLIENT_EMAIL: "demo@projet-demo.iam.gserviceaccount.com" };
  const appels = [], kv = new Map(), alertes = [];
  let t = instant, mode = "ok", panne = false, numeroIp = 0;
  const reponse = (status, data) => ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(data) });
  const fetchAvant = globalThis.fetch, connectAvant = http2.connect, hasardAvant = Math.random, horlogeAvant = Date.now;
  try {
    Date.now = () => t; Math.random = () => 0; // ménage général rl:* systématiquement exercé
    globalThis.fetch = async (url, init = {}) => {
      const u = new URL(url); appels.push([init.method || "GET", u.href]);
      assert.equal(u.protocol, "https:");
      if (u.origin === "https://compteurs.example.invalid") {
        assert.equal(u.pathname, "/rest/v1/kv_store");
        if (panne) throw new Error("kv indisponible");
        if (init.method === "POST") {
          const r = JSON.parse(init.body); assert.match(r.key, /^rl:demo-push(?:-appareil)?:/); assert.equal(r.value, "1");
          kv.set(r.key, { ...r, updated_at: new Date(t).toISOString() }); return reponse(201, null);
        }
        const filtre = u.searchParams.get("key"); assert.match(filtre, /^(eq|like)\.rl:/);
        const prefixe = filtre.slice(filtre.indexOf(".") + 1).replace(/\*$/, "");
        const lignes = [...kv.values()].filter(r => filtre.startsWith("eq.") ? r.key === prefixe : r.key.startsWith(prefixe));
        if (init.method === "DELETE") {
          const avant = u.searchParams.get("updated_at")?.slice(3);
          for (const r of lignes) if (!avant || r.updated_at < avant) kv.delete(r.key);
          return reponse(200, null);
        }
        assert.equal(init.method || "GET", "GET"); return reponse(200, lignes);
      }
      assert.equal(init.method, "POST");
      if (u.href === "https://oauth2.googleapis.com/token") return reponse(200, { access_token: "factice", expires_in: 3600 });
      assert.equal(u.href, "https://fcm.googleapis.com/v1/projects/projet-demo/messages:send");
      const m = JSON.parse(init.body).message; alertes.push(m.notification);
      assert.deepEqual(m.notification, { title: "Elixir Pharma", body: "Notification d'essai du compte de relecture." });
      return reponse(200, { name: "factice" });
    };
    http2.connect = origine => {
      assert(["https://api.push.apple.com", "https://api.sandbox.push.apple.com"].includes(origine));
      const session = new EventEmitter(); session.remoteSettings = { maxConcurrentStreams: 1 };
      session.close = session.destroy = () => { if (!session.destroyed) { session.destroyed = true; session.emit("close"); } };
      session.request = headers => {
        assert.equal(headers[":method"], "POST"); assert.match(headers[":path"], /^\/3\/device\/[a-f0-9]{64}$/);
        appels.push(["POST", origine + headers[":path"]]);
        const flux = new EventEmitter(); flux.setEncoding = () => {}; flux.close = () => {};
        flux.end = body => {
          const m = JSON.parse(body); alertes.push(m.aps.alert);
          assert.deepEqual(m.aps.alert, { title: "Elixir Pharma", body: "Notification d'essai du compte de relecture." });
          assert.equal(m.url, "/?notifications=1");
          queueMicrotask(() => { flux.emit("response", { ":status": mode === "ok" ? 200 : 400 }); flux.emit("data", JSON.stringify(mode === "ok" ? {} : { reason: "BadDeviceToken" })); flux.emit("end"); });
        };
        return flux;
      };
      return session;
    };
    const c = contexte({ deps: { env: configuration, maintenant: () => new Date(t), natif: envoyerNatif, limite: { durable: limiteDurable } } });
    const actif = async endpoint => {
      const i = endpoint.indexOf(":"), natif = { canal: endpoint.slice(0, i), jeton: endpoint.slice(i + 1), auth: Buffer.alloc(16, 1).toString("base64url") };
      return (await c.appel("push-abonnement", "POST", { action: "abonner", natif })).headers["X-Demo-Etat"];
    };
    const tester = async (endpoint, etat, ip) => {
      t++; return c.appel("push-abonnement", "POST", { action: "test", endpoint, titre: "ignoré", corps: "ignoré", url: "https://example.invalid" }, {},
        { "X-Demo-Etat": etat, "x-nf-client-connection-ip": ip || `2001:db8:${(++numeroIp).toString(16)}::1` });
    };
    const ep = "apns:" + "a".repeat(64), etat = await actif(ep);
    // Lecture, activation, endpoint web et appareil non activé ne sortent jamais.
    await c.appel("push-abonnement"); await c.appel("push-abonnement", "POST", { action: "statut", endpoint: ep }, {}, { "X-Demo-Etat": etat });
    assert.equal((await tester("https://example.invalid/push", etat)).statusCode, 400);
    assert.equal((await tester(ep, "")).statusCode, 404); assert.equal(appels.length, 0);
    mode = "bad";
    for (let i = 0; i < 230; i++) {
      const endpoint = "apns:" + (i + 1).toString(16).padStart(64, "0");
      assert.equal((await tester(endpoint, await actif(endpoint))).statusCode, 410);
      assert.equal(kv.size, 0, "chaque échec restitue appareil ET global");
    }
    assert(appels.some(([, u]) => u.startsWith("https://api.sandbox.push.apple.com/")));
    assert(appels.some(([m, u]) => m === "DELETE" && new URL(u).searchParams.get("key") === "like.rl:*"));
    mode = "ok";
    for (let i = 0; i < 5; i++) assert.equal((await tester(ep, etat)).statusCode, 200);
    const bloque = await tester(ep, etat); assert.equal(bloque.statusCode, 429); assert.match(json(bloque).message, /Réessayez.*try again/); assert(Number(bloque.headers["Retry-After"]) > 0);
    assert.equal([...kv.keys()].filter(k => k.startsWith("rl:demo-push:")).length, 5);
    const ep2 = "apns:" + "b".repeat(64); assert.equal((await tester(ep2, await actif(ep2))).statusCode, 200);
    kv.clear();
    // Une IP garde sa limite mémoire, y compris si kv est indisponible.
    panne = true;
    for (let i = 0; i < 4; i++) assert.equal((await tester(ep, etat, "2001:db8:ffff::1")).statusCode, i < 3 ? 200 : 429);
    panne = false;
    // 40 appareils x 5 succès épuisent exactement le plafond global, aucun 201e envoi.
    for (let i = 0; i < 40; i++) {
      const endpoint = "apns:" + (i + 1000).toString(16).padStart(64, "0"), e = await actif(endpoint);
      for (let j = 0; j < 5; j++) assert.equal((await tester(endpoint, e)).statusCode, 200);
    }
    const avant = alertes.length;
    assert.equal((await tester(ep2, await actif(ep2))).statusCode, 429); assert.equal(alertes.length, avant);
    assert.equal([...kv.keys()].filter(k => k.startsWith("rl:demo-push:")).length, 200);
    t += 86400001;
    assert.equal((await tester(ep2, await actif(ep2))).statusCode, 200);
    const fcm = "fcm:" + "c".repeat(64); assert.equal((await tester(fcm, await actif(fcm))).statusCode, 200);
    assert(appels.some(([, u]) => u === "https://oauth2.googleapis.com/token"));
    assert(appels.some(([, u]) => u.startsWith("https://fcm.googleapis.com/")));
    assert([...kv.keys()].every(k => k.startsWith("rl:")));
  } finally { globalThis.fetch = fetchAvant; http2.connect = connectAvant; Math.random = hasardAvant; Date.now = horlogeAvant; }
  console.log("demo-fonction : transports réels simulés, APNs + sandbox, OAuth + FCM, quotas et restitution OK");
}
