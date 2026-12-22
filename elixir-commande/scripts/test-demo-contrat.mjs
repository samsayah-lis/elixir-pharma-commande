import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { contexte, json, PRODUITS, OFFICINE, ROUTES, HORS_DEMO, instant, reseau } from "./test-demo-fonction.mjs";
import { DIRECTES } from "../src/demo/routes.js";
import { preparer, chercher } from "../netlify/functions/_recherche.js";
const require = createRequire(import.meta.url), { parse } = require("espree");
const lire = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const ast = s => parse(s, { ecmaVersion: "latest", sourceType: "module", range: true, loc: true, ecmaFeatures: { jsx: true } });
// Extraction AST des seules fonctions pures du banc : aucun démarrage Vite, fichier figé ou produit réel chargé.
function fonctionBanc(fichier, nom, contexte) {
  const s = lire(fichier);
  const noeud = ast(s).body.map(n => n.declaration || n).find(n => n.type === "FunctionDeclaration" && n.id.name === nom);
  assert(noeud, nom);
  return runInNewContext(`(${s.slice(...noeud.range)})`, contexte);
}
const messageReel = fonctionBanc("netlify/functions/odoo-catalog.js", "messageRecherche", {});
const bancaire = fonctionBanc("scripts/banc/plugin.mjs", "getCalcule", {
  pharmacieBanc: () => OFFICINE, stocks: () => Object.fromEntries(PRODUITS.map(p => [p.cip, { dispo: p.in_stock ? 1 : 0 }])),
  fige: () => null, catalogueLocal: () => PRODUITS, chercher, preparer, messageRecherche: messageReel,
  echantillon: () => PRODUITS.slice(1, 7), produits: () => PRODUITS, commandesFictives: () => [],
  alertesBanc: () => [], pushBanc: { reglages: { ouverture: "toutes" } },
});
const fictive = fonctionBanc("src/dev/reponses-fictives.js", "reponseFictive", { PHARMACIE_FICTIVE: OFFICINE });
const type = v => v === null ? "null" : Array.isArray(v) ? "array" : typeof v;
function comparer(obtenu, attendu, chemin) {
  // null est un champ optionnel : sa présence reste obligatoire, son type non nul est vérifié dans les scénarios.
  if (attendu === null) return;
  assert.equal(type(obtenu), type(attendu), chemin);
  if (Array.isArray(attendu)) { if (attendu.length) { assert(obtenu.length, chemin); comparer(obtenu[0], attendu[0], `${chemin}[0]`); } }
  else if (attendu && typeof attendu === "object") for (const k of Object.keys(attendu)) {
    assert(Object.hasOwn(obtenu, k), `${chemin}.${k} absent`); comparer(obtenu[k], attendu[k], `${chemin}.${k}`);
  }
}
const c = contexte(), couverts = new Map();
async function verifier(f, methode, corps, query, attendu, source, entetes = {}) {
  const r = await c.appel(f, methode, corps, query, entetes);
  comparer(json(r), attendu, f); couverts.set(f, source); return json(r);
}
for (const f of ["products-get", "stock-get", "campaign-get", "supplier-code-refs", "group-order", "lab-justif", "restock-alert"]) {
  const q = f === "stock-get" ? { cips: PRODUITS[0].cip } : {};
  await verifier(f, "GET", {}, q, bancaire(f, q), "banc : scripts/banc/plugin.mjs:getCalcule");
}
for (const f of ["quota-status", "stock-limite", "promo-limites", "search-track", "send-email"]) {
  await verifier(f, "POST", {}, {}, fictive({ fn: f }), "banc : src/dev/reponses-fictives.js:reponseFictive");
}
await verifier("order-save", "POST", { verifier: true }, {}, fictive({ fn: "order-save", corps: { verifier: true } }), "banc : reponseFictive ; src/App.jsx:968");
await verifier("order-save", "POST", { items: [{ cip: PRODUITS[0].cip, qty: 1 }] }, {}, { success: true, id: 1 }, "vraie forme : netlify/functions/order-save.js:301");
await verifier("admin-refresh", "POST", {}, {}, { success: true, token: "", refresh_token: "", expires_in: 1 }, "vraie forme : netlify/functions/admin-refresh.js:34");
await verifier("config-get", "GET", {}, { key: "pharmacy_auth_mode" }, { key: "", value: "", updated_at: "" }, "vraie forme : netlify/functions/config-get.js:26 ; src/App.jsx:649");
for (const key of ["display_config", "admin_promos"]) assert(json(await c.appel("config-get", "GET", {}, { key })).value != null);
for (const q of [{ q: PRODUITS[0].cip }, { count: "1" }, { expiry_months: "4" }])
  await verifier("odoo-catalog", "GET", {}, q, bancaire("odoo-catalog", q), "banc : getCalcule ; src/components/OrderEntry.jsx");
for (const q of [{ mode: "reorder", pharmacy_cip: OFFICINE.cip }, { cip: PRODUITS[0].cip }, {}])
  await verifier("ml-recommend", "GET", {}, q, bancaire("ml-recommend", q), "banc : getCalcule ; src/components/MLRecommendations.jsx:33");
await verifier("order-list", "GET", {}, { pharmacy_cip: OFFICINE.cip }, bancaire("order-list", { pharmacy_cip: OFFICINE.cip }), "banc : getCalcule ; netlify/functions/order-list.js:117");
const commandes = json(await c.appel("order-list")).orders;
for (const o of commandes) comparer(o, { id: null, date: "", pharmacyName: "", pharmacyEmail: "", pharmacyCip: "", isClient: true,
  items: [{ cip: "", name: "", qty: 1, pn: 1, total: 1 }], totalHt: 1, nbLignes: 1, csv: "", processed: true, source: "", enteredBy: null }, "order-list.orders");

// Fonctions injectables : vraies fonctions exécutées, dépendances de données remplacées par des objets inventés.
const personne = { id: "factice", email: "demo@example.invalid", email_confirmed_at: "2026-01-01" };
const fiche = { id: 1, name: OFFICINE.name, city: OFFICINE.ville, cip: "9999999", company_id: [2, "Exemple"], parent_id: false, active: true, is_company: true, customer_rank: 1, email: personne.email, x_studio_tourne: "1" };
const depsIdentite = { utilisateur: async () => personne, verifierJeton: async () => ({ ...personne, isAdmin: false }),
  sb: async p => p.startsWith("elixir_pharmacies?") ? [{ odoo_id: 1, cip: fiche.cip, email: personne.email }] : [],
  odoo: async (modele, methode) => modele === "res.partner" ? [fiche] : methode === "search_count" ? 0 : [],
  maintenant: () => new Date(instant), reglages: {}, stock: {} };
const evt = (f, methode = "GET", body = {}, q = {}) => ({ ...c.event(f, methode, body, q), headers: { host: "commandes-elixir.netlify.app", authorization: "Bearer factice", "x-nf-client-connection-ip": "198.51.100.77" } });
const favoris = await import("../netlify/functions/favoris.js");
const rf = await favoris.traiter(evt("favoris"), { ...depsIdentite, favoris: { lister: async () => [] } });
assert.equal(rf.statusCode, 200);
await verifier("favoris", "GET", {}, {}, json(rf), "vraie fonction injectée : favoris.traiter");
const suppression = await import("../netlify/functions/compte-suppression.js");
const rs = await suppression.traiter(evt("compte-suppression", "POST", { action: "demander", confirmation: true }), {
  verifier: async () => ({ email: "contrat@exemple.test", cip: "9999999" }), envoyerMail: async () => ({ sent: true }),
  kv: { lire: async () => null, ecrire: async () => {} }, lirePharmacie: async () => null,
  maintenant: () => new Date(instant), alea: () => Buffer.from("abcd", "hex"), journal: () => {},
});
assert.equal(rs.statusCode, 200);
const ds = await verifier("compte-suppression", "POST", { action: "demander", confirmation: true }, {}, json(rs), "vraie fonction injectée : compte-suppression.traiter");
assert.equal(ds.exemple, true); assert.equal(ds.numero, "SUP-EXEMPLE"); assert.equal(ds.accuse, false);
assert(Number.isFinite(Date.parse(ds.le)));
const livraison = await import("../netlify/functions/livraison.js");
const rl = await livraison.traiter(evt("livraison"), depsIdentite); assert.equal(rl.statusCode, 200);
await verifier("livraison", "GET", {}, {}, json(rl), "vraie fonction injectée : livraison.traiter ; src/components/accueil/Livraison.jsx:17");
assert(Object.hasOwn(json(rl), "mode"));
const mes = await import("../netlify/functions/mes-commandes.js");
const rm = await mes.traiter(evt("mes-commandes"), depsIdentite); assert.equal(rm.statusCode, 200);
await verifier("mes-commandes", "GET", {}, {}, json(rm), "vraie fonction injectée : mes-commandes.traiter");
const detail = json(await c.appel("mes-commandes", "GET", {}, { reference: "DEMO-001" }));
comparer(detail, { commandes: [{ reference: "", date: "", heure: "", origine: "", etat: "", etapes: [], lignes: [{ produit: "", cip: "", commande: 1, servi: 1, non_servi: 1 }], lots: [], factures: [], avoirs: [], livraisons: [], retours: [], reference_site: null }], site: null }, "detail");
const peremption = await import("../netlify/functions/peremption.js");
const rp = await peremption.creerHandler({ fetch: async (url, opts) => { assert.equal(opts?.method || "GET", "GET"); const rows = url.includes("peremption_reglages?") ? [{ id: 1 }] : []; return { ok: true, text: async () => JSON.stringify(rows), json: async () => rows }; }, url: "https://example.invalid", cle: "factice", maintenant: () => instant, env: { SUPABASE_KEY: "factice" } })(evt("peremption", "GET", {}, { action: "page" }));
assert.equal(rp.statusCode, 200);
await verifier("peremption", "GET", {}, { action: "page" }, json(rp), "vraie fonction injectée : peremption.creerHandler");
const push = await import("../netlify/functions/push-abonnement.js");
const endpoint = "apns:" + "a".repeat(64);
const appareil = { id: "factice", endpoint, role: "pharmacie", pharmacy_cip: fiche.cip, appareil: "Exemple", plateforme: "ios", installe: true, categories: ["stock"], created_at: new Date(instant).toISOString(), last_seen_at: new Date(instant).toISOString() };
const hp = push.creerHandler({ verifierJeton: async () => ({ cip: fiche.cip }), config: () => ({ ok: true, cle_publique: null }),
  maintenant: () => new Date(instant), limite: () => 0, natif: { apns: { ok: false }, fcm: { ok: false } },
  stock: { reglages: { lire: async () => ({ ouverture: "toutes", plafond_offres_7j: 2, plafond_infos_7j: 2 }) }, abonnements: { deIdentite: async () => [appareil] } } });
const rn = await hp(evt("push-abonnement", "POST", { action: "statut", endpoint })); assert.equal(rn.statusCode, 200);
// l'appareil n'est rendu qu'après activation : l'état d'un appareil activé est joint à la demande
const activation = await c.appel("push-abonnement", "POST", { action: "abonner", natif: { canal: "apns", jeton: "a".repeat(64), auth: Buffer.alloc(16, 1).toString("base64url") } });
await verifier("push-abonnement", "POST", { action: "statut", endpoint }, {}, json(rn), "vraie fonction injectée : push-abonnement.creerHandler", { "X-Demo-Etat": activation.headers["X-Demo-Etat"] });

// Cas non injectables / branche fermée : schémas tirés des consommateurs, avec emplacement de lecture.
const schemas = {
  etat: [{ ok: true, magasin: "", expire: 1, version_jeu: 1 }, "conception docs/compte-demonstration.md §3 (route nouvelle)"],
  "quota-liste": [{ produits: {} }, "src/App.jsx:1458 ; netlify/functions/quota-liste.js:3"],
  "gp-pharmacy": [{ allowed: false }, "src/App.jsx:448 ; netlify/functions/gp-pharmacy.js:25"],
  "gp-upload": [{ error: "" }, "src/components/GroupOrders.jsx:99"],
  chat: [{ error: "", message: "" }, "src/components/assistant/api.js:64 ; netlify/functions/chat.js:181"],
  "api-compte": [{ error: "", raison: "", message: "" }, "src/components/AccesApi.jsx:12 ; netlify/functions/api-compte.js:126"],
  "submit-order": [{ queued: false }, "src/App.jsx:2281 ; src/dev/reponses-fictives.js:51"],
  "accueil-offres": [{ version: 1, genere_le: "", periode: { du: "", au: "", jours: [""] }, slides: [{ cip: "", nom: "", nom_court: "", boite: {}, pv: 1, pn: 1, menu: { key: "", label: "" }, variantes: [], serie_15j: [1] }], reserves: [], perime: false, vedettes: { maj: "", repli: true, defilement: true, items: [] } }, "src/components/accueil/resolution.js:40,89 ; src/dev/reponses-fictives.js:117"],
};
for (const [f, [schema, source]] of Object.entries(schemas)) await verifier(f, "POST", {}, {}, schema, source);
// Les branches fermées de l'assistant et de l'accès API sont elles aussi comparées à leurs vraies réponses.
const chat = await import("../netlify/functions/chat.js");
const hc = chat.creerHandler({ identifier: async () => { throw Object.assign(new Error("indisponible"), { status: 503 }); }, journal: () => {}, limiteIp: () => null });
for (const action of ["etat", "ouvrir"]) {
  const r = await hc(evt("chat", "POST", { action }));
  await verifier("chat", "POST", { action }, {}, json(r), "vraie fonction injectée : chat.creerHandler (indisponible)");
}
const api = await import("../netlify/functions/api-compte.js");
const ra = await api.creerHandler({ identifier: async () => ({ admin: true, mode: "complet", odooId: 1 }), stock: { acces: { lire: async () => null } }, journal: () => {} })(evt("api-compte", "POST", { action: "creer_cle" }));
assert.equal(ra.statusCode, 403);
await verifier("api-compte", "POST", {}, {}, json(ra), "vraie fonction injectée : api-compte.creerHandler (lecture seule)");
const accueil = await import("../netlify/functions/accueil-offres.js");
const rac = await accueil.creerHandler({ rateLimit: () => null, verifierJeton: async () => ({ email: personne.email }),
  maintenant: () => instant, sb: async p => p.startsWith("elixir_pharmacies?") ? [{ email: personne.email }] : [],
  kvGet: async cle => cle.includes("echec") ? { at: new Date(instant).toISOString() } : null,
  justifs: async () => new Set(), quotaProducts: async () => [] })(evt("accueil-offres"));
assert.equal(rac.statusCode, 200);
await verifier("accueil-offres", "GET", {}, {}, json(rac), "vraie fonction injectée : accueil-offres.creerHandler ; éléments : src/components/accueil/resolution.js:40");
const fichier = json(await c.appel("mes-commandes", "POST", { action: "bons", reference: "DEMO-001" })).fichier_id;
const pdf = await c.appel("chat-fichier", "GET", {}, { id: fichier });
assert.equal(pdf.headers["Content-Type"], "application/pdf"); assert.match(pdf.headers["Content-Disposition"], /^attachment;/); assert.equal(pdf.isBase64Encoded, true);
couverts.set("chat-fichier", "vraie forme : netlify/functions/chat-fichier.js:169 ; src/components/assistant/api.js:120");
for (const f of ROUTES) assert(couverts.has(f), `Contrat absent : ${f}`);

// Dates toujours relatives, filtres et détail cohérents, y compris à J+60.
const futur = contexte({ t: instant + 60 * 86400e3 });
const liste = json(await futur.appel("mes-commandes")); assert.equal(liste.total, 8);
for (const o of liste.commandes) {
  const age = (instant + 60 * 86400e3 - Date.parse(o.date)) / 86400e3;
  assert(age >= 0 && age < 26);
  assert.equal(json(await futur.appel("mes-commandes", "GET", {}, { reference: o.reference })).commandes[0].reference, o.reference);
}
assert.equal(json(await futur.appel("mes-commandes", "GET", {}, { etat: "en_cours" })).total, 2);
assert.equal(json(await futur.appel("mes-commandes", "GET", {}, { recherche: "DEMO-008" })).total, 1);
assert.equal(json(await futur.appel("mes-commandes", "GET", {}, { debut: "2027-02-19", fin: "2027-02-19" })).total, 1);

// Analyse des littéraux et gabarits de TOUT src, pas seulement des fetch directs.
const classes = [...ROUTES, ...HORS_DEMO, ...DIRECTES]; assert.equal(new Set(classes).size, classes.length);
const sources = [];
function parcourir(url) { for (const f of readdirSync(url, { withFileTypes: true })) {
  const chemin = new URL(f.name + (f.isDirectory() ? "/" : ""), url);
  if (f.isDirectory()) parcourir(chemin); else if (/\.(js|jsx)$/.test(f.name)) sources.push(chemin);
} }
parcourir(new URL("../src/", import.meta.url));
const cites = new Set(), dynamiques = [];
for (const url of sources) {
  if (url.pathname.includes("/src/demo/")) continue;
  const s = readFileSync(url, "utf8"), arbre = ast(s);
  const voir = n => {
    if (!n || typeof n !== "object") return;
    if (n.type === "Literal" && typeof n.value === "string") {
      for (const m of n.value.matchAll(/\/\.netlify\/functions\/([a-z][a-z0-9-]*)/g)) cites.add(m[1]);
    }
    if (n.type === "CallExpression" && ["requeteAssistant", "call"].includes(n.callee?.name) && typeof n.arguments[0]?.value === "string" && /^[a-z][a-z0-9-]*$/.test(n.arguments[0].value)) cites.add(n.arguments[0].value);
    if (n.type === "TemplateLiteral") {
      const brut = n.quasis.map(q => q.value.raw).join("${}");
      const direct = /\/\.netlify\/functions\/([a-z][a-z0-9-]*)/.exec(brut); if (direct) cites.add(direct[1]);
      if (n.expressions[0]?.name === "API" && /^[a-z][a-z0-9-]*$/.test(n.quasis[1]?.value.raw || "")) cites.add(n.quasis[1].value.raw);
      if (brut.includes("/.netlify/functions/${}")) dynamiques.push([url.pathname, n.expressions[0]?.name]);
    }
    for (const [k, v] of Object.entries(n)) if (!["loc", "range"].includes(k)) {
      if (Array.isArray(v)) v.forEach(voir); else if (v && typeof v === "object") voir(v);
    }
  }; voir(arbre);
}
for (const f of cites) assert(classes.includes(f), `Fonction non classée dans src : ${f}`);
for (const [f, variable] of dynamiques) assert(f.endsWith("/components/GroupOrders.jsx") && variable === "fn", `Gabarit à classer : ${f} / ${variable}`);
assert(cites.has("mes-commandes") && cites.has("crm") && cites.has("gp-upload") && cites.has("push-abonnement"));
assert(lire("src/notifications/client.js").includes('appel(API, { method: "POST"'));
assert.equal(reseau, 0);
for (const [f, source] of couverts) console.log(`${f} : ${source}`);
console.log(`demo-contrat : ${ROUTES.length} routes, ${cites.size} fonctions citées, J+60 OK (aucun réseau)`);

// Constats 11, 13, 17 : mêmes phrases que le serveur réel, titres d'accueil lisibles.
const { messageRecherche } = await import("../netlify/functions/demo.js");
for (const r of [{}, { correction: "shampooing" }, { approche: true }, { note: "autres_dosages" },
  { introuvables: [] }, { introuvables: ["2999999999999"] }, { introuvables: Array(21).fill("2999999999999") },
  { correction: "shampooing", approche: true, note: "autres_dosages", introuvables: ["2999999999999"] }])
  assert.equal(messageRecherche(r), messageReel(r));
for (const q of ["shampoing", "savon 500mg", `${PRODUITS[0].cip} 2999999999999`, `${PRODUITS[0].cip} ${PRODUITS[1].cip}`, "savonnn"]) {
  const r = chercher(PRODUITS.map(preparer), q), d = json(await c.appel("odoo-catalog", "GET", {}, { q }));
  assert.equal(d.message ?? null, messageReel(r), q);
  assert.equal(Object.hasOwn(d, "introuvables"), !!r.introuvables?.length);
  assert.equal(d.approche, r.approche || undefined);
}
const { OFFRES, MARQUE } = await import("../src/demo/jeu.js");
for (const offre of OFFRES) {
  assert.equal(offre.popularite, null); assert.equal(offre.boite.labo, null);
  assert.equal(offre.famille, offre.nom.slice(MARQUE.length + 3));
  for (const champ of [offre.famille, offre.nom, offre.nom_court, offre.labo, ...Object.values(offre.boite), offre.menu.label])
    assert(!/^\d{13}$/.test(champ));
  assert(json(await c.appel("odoo-catalog", "GET", {}, { q: offre.famille })).products.some(p => p.cip === offre.cip));
}
console.log("demo-contrat : parité des messages et vitrine lisible OK");
