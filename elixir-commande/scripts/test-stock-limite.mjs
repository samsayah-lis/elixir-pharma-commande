// Hors ligne, références et données entièrement FICTIVES. Tout réseau non simulé échoue.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_KEY = "fictif";
process.env.ODOO_URL = "https://odoo.test";
process.env.ODOO_DB = "fictif";
process.env.ODOO_USER = "fictif@example.test";
const A = "9900000000001", B = "9900000000002", C = "9900000000003";
let n = 0;
const eq = (nom, a, b) => { assert.deepEqual(a, b, nom); n++; };
globalThis.fetch = async () => { throw new Error("Réseau interdit"); };
const { controleStock, stockVendableLots } = await import("../netlify/functions/_stock-limite.js");
const { lignesProduits } = await import("../netlify/functions/odoo-stock-sync.js");
const { maxCommandable, depassementsStock } = await import("../src/stock-limite.js");
let promos = [], catalog = [], produits = [], vol = new Map(), panne = false, configPanne = false, catalogPanne = false, calls = 0;
const sb = async path => {
  if (path.startsWith("ec_config")) { if (configPanne) throw new Error("config"); return [{ value: promos }]; }
  if (catalogPanne) throw new Error("catalogue");
  return catalog;
};
const reponseOdoo = (m, op) => {
  if (m === "product.product" && op === "search_read") return produits;
  if (m === "stock.quant" && op === "read_group") return produits.filter(p => !p.sansQuantVendable).map(p => ({
    product_id: [p.id, "ARTICLE FICTIF"], quantity: p.quantity ?? 0, reserved_quantity: p.reserved_quantity ?? 0,
  }));
  throw new Error(`Lecture Odoo non simulée : ${m}/${op}`);
};
const lire = async (m, op, args, kw) => { calls++; eq("contexte société", kw.context, { allowed_company_ids: [2], company_id: 2 }); if (panne) throw new Error("Odoo"); return reponseOdoo(m, op); };
const deps = { sb, lire, enVol: async () => vol };
const item = (cip = A, qty = 4, extra = {}) => ({ cip, qty, name: "ARTICLE FICTIF", ...extra });
const controle = (items = [item()], source = "catalogue", extra = {}) => controleStock({ items, source }, { ...deps, ...extra });
produits = [{ id: 1, barcode: A, quantity: 5 }, { id: 2, default_code: B, quantity: 2 }];
eq("dans le stock", (await controle()).over, []);
eq("au-delà", (await controle([item(A, 8)])).over, [{ cip: A, nom: "ARTICLE FICTIF", demande: 8, max: 5 }]);
eq("cumul CIP", (await controle([item(), item()])).over[0].demande, 8);
vol = new Map([[A, 3]]);
eq("stock moins relais", (await controle()).over[0].max, 2);
vol.set(A, 20);
eq("rupture", (await controle()).over[0].max, 0);
eq("message rupture", (await controle()).message.includes("à retirer"), true);
vol.clear();
promos = [{ active: true, sansStock: true, products: [{ cip: A }] }];
eq("précommande active", (await controle([item(A, 80)])).over, []);
promos[0].active = false;
eq("précommande inactive", (await controle([item(A, 80)])).over[0].max, 5);
// Ligne non commandable : le plus restrictif des menus actifs gagne.
promos = [{ active: true, sansStock: true, products: [{ cip: A, rupture: true }] }];
calls = 0;
eq("forcé précommande avec stock positif", (await controle()).over[0].max, 0);
eq("forcé seul : aucune lecture Odoo", calls, 0);
let lecturesStockForce = 0;
await controle([item()], "catalogue", {
  sb: async path => { if (!path.startsWith("ec_config")) lecturesStockForce++; return [{ value: promos }]; },
  lire: async () => { lecturesStockForce++; throw new Error("lecture interdite"); },
  enVol: async () => { lecturesStockForce++; return new Map(); },
});
eq("forcé seul : aucune lecture Odoo, catalogue ou relais", lecturesStockForce, 0);
panne = true; catalogPanne = true;
eq("forcé sans Odoo ni catalogue", (await controle()).message, "ARTICLE FICTIF : en rupture de stock, à retirer de la commande");
promos[0].products.push({ cip: C, rupture: true });
eq("forcé inconnu", (await controle([item(C)])).over[0].max, 0);
configPanne = true;
eq("marquage illisible : non contrôlé", (await controle()).controle, false);
configPanne = false;
eq("forcé conservé pendant panne Odoo d'un autre CIP", (await controle([item(), item(B)])).over[0].max, 0);
catalogPanne = false; catalog = [{ cip: A, available: 20 }, { cip: B, available: 1 }];
eq("forcé prioritaire sur le repli catalogue", (await controle([item(), item(B)])).over[0].max, 0);
panne = false; catalog = [];
promos.push({ active: true, sansStock: true, products: [{ cip: A }] });
eq("forcé dans un autre menu actif", (await controle()).over[0].max, 0);
promos.reverse();
eq("ordre des menus sans effet", (await controle()).over[0].max, 0);
eq("forcé justif exempté", (await controle([item(A, 4, { justif: {} })])).over, []);
eq("forcé source API exemptée", (await controle([item()], "api")).controle, false);
eq("forcé group : répartition conservée", (await controle([item(A, 4, { group: "FICTIF" }), item(B, 1, { group: "FICTIF" })])).over[0].max, 1);
promos = [{ active: false, sansStock: true, products: [{ cip: A, rupture: true }] }];
eq("marquage inactif ignoré", (await controle()).over, []);
promos = [];
for (const source of ["justificatif", "ulabs", "api", "a_verifier"]) eq(`source ${source}`, (await controle([item(A, 80)], source)).controle, false);
eq("ligne justif", (await controle([item(A, 80, { justif: {} })])).over, []);
eq("group : somme plafonnée", (await controle([item(A, 8, { group: "FICTIF" }), item(B, 1, { group: "FICTIF" })])).over, [{ cip: A, nom: "ARTICLE FICTIF", demande: 9, max: 6 }]);
eq("group : CIP répété, stock compté une seule fois", (await controle([item(A, 8, { group: "FICTIF" }), item(A, 1, { group: "FICTIF" })])).over[0].max, 5);
calls = 0;
await controle([item(A, 8), item(B, 8)]);
eq("deux lectures Odoo groupées", calls, 2);
const lectures = [];
let terminerProduits;
const lectureParallele = stockVendableLots((m, op, args, kw) => {
  lectures.push({ m, op, args, kw });
  return m === "product.product" ? new Promise(resolve => { terminerProduits = resolve; }) : Promise.resolve(reponseOdoo(m, op));
}, [A, A, B, "invalide"]);
eq("lectures lancées ensemble", lectures.map(l => [l.m, l.op]), [["product.product", "search_read"], ["stock.quant", "read_group"]]);
terminerProduits(produits);
await lectureParallele;
eq("produits : CIP13 uniques et champs", lectures[0].args, [["|", ["barcode", "in", [A, B]], ["default_code", "in", [A, B]]]]);
eq("champs produits", lectures[0].kw.fields, ["id", "barcode", "default_code", "sale_ok"]);
eq("quants : domaine vendable et agrégats", lectures[1].args, [
  [["company_id", "=", 2], ["location_id.usage", "=", "internal"], ["location_id.do_not_export", "=", false], ["location_id.scrap_location", "=", false],
    "|", ["product_id.barcode", "in", [A, B]], ["product_id.default_code", "in", [A, B]]],
  ["quantity:sum", "reserved_quantity:sum"], ["product_id"],
]);
eq("agrégation sans lazy", lectures[1].kw.lazy, false);
for (const l of lectures) eq("société des deux lectures", l.kw.context, { allowed_company_ids: [2], company_id: 2 });
panne = true; catalog = [{ cip: A, available: 2 }];
eq("repli catalogue", (await controle()).over[0].max, 2);
catalogPanne = true;
eq("tout illisible", await controle(), { controle: false, over: [], message: "" });
catalogPanne = false; panne = false; catalog = [];
eq("CIP inconnu", (await controle([item(C, 80)])).over, []);
catalog = [{ cip: C, available: 1 }];
eq("absent Odoo mais connu catalogue", (await controle([item(C, 80)])).over[0].max, 1);
catalog = [{ cip: A, available: 1 }];
eq("délai Odoo : repli", (await controle([item()], "catalogue", { lire: () => new Promise(() => {}), budgetMs: 5 })).over[0].max, 1);
configPanne = true;
eq("exemptions illisibles : pas de refus", (await controle()).controle, false);
configPanne = false;
for (const [max, regle, attendu] of [[11, { step: 6 }, 6], [11, { step: 2, multiple: 3 }, 6], [5, { min: 6 }, 0], [8, { step: 3, min: 7 }, 0], [0, {}, 0], [3.9, {}, 3]]) eq("arrondi vers le bas", maxCommandable(max, regle), attendu);
eq("panier cumul et reste de la ligne", depassementsStock([{ key: "a", cip: A, qty: 6, step: 2 }, { key: "b", cip: A, qty: 2, step: 1 }], { [A]: { max: 5 } }, () => ({})), { a: 2, b: 0 });
eq("ajustement : déblocage immédiat", depassementsStock([{ key: "a", cip: A, qty: 4, step: 2 }], { [A]: { max: 5 } }, () => ({})), {});

// Fiches jumelles, réservations et absence de quants vendables.
produits = [{ id: 101, barcode: A, quantity: 0 }, { id: 102, default_code: A, quantity: 12 }];
eq("référence pourvue : jusqu'au stock", (await controle([item(A, 12)])).over, []);
eq("référence pourvue : maximum", (await controle([item(A, 13)])).over[0].max, 12);
produits[0].quantity = 20; produits[1].quantity = 0;
eq("référence vide prioritaire : rupture", (await controle()).message.includes("en rupture de stock"), true);
produits[1].sale_ok = false;
let selection = await stockVendableLots(lire, [A]);
eq("toutes les jumelles, même non vendables", selection.fiches.get(A), [101, 102]);
eq("référence non vendable ignorée", [selection.get(A), selection.produits.get(A)], [20, [101]]);
produits = [{ id: 103, barcode: A, quantity: 7 }];
selection = await stockVendableLots(lire, [A, C]);
eq("code-barres seul désigné", [selection.get(A), selection.produits.get(A)], [7, [103]]);
eq("inconnu sans fiche désignée", [selection.get(C), selection.produits.get(C)], [0, []]);
produits = [{ id: 104, default_code: A, quantity: 6 }, { id: 105, default_code: A, quantity: 5, reserved_quantity: 2 }, { id: 106, barcode: A, quantity: 90 }];
selection = await stockVendableLots(lire, [A]);
eq("deux références : somme moins réservations", [selection.get(A), selection.produits.get(A)], [9, [104, 105]]);
eq("réservations : maximum", (await controle([item(A, 10)])).over[0].max, 9);
produits = [{ id: 107, default_code: A, quantity: 80, sansQuantVendable: true }];
eq("stock seulement hors emplacements vendables : rupture", (await controle()).message.includes("en rupture de stock"), true);
produits = [{ id: 108, default_code: A, quantity: 3.9 }];
eq("stock fractionnaire arrondi", (await controle()).over[0].max, 3);
produits[0].reserved_quantity = 5;
eq("stock négatif ramené à zéro", (await controle()).over[0].max, 0);
catalog = [{ cip: A, available: 2 }];
for (const modele of ["product.product", "stock.quant"]) {
  for (const defaut of ["délai", "panne", "illisible"]) {
    const resultat = await controle([item()], "catalogue", { budgetMs: 10, lire: (m, op, args, kw, opts) => {
      eq("délai transmis aux deux lectures", opts.timeoutMs, 10);
      if (m !== modele) return Promise.resolve(reponseOdoo(m, op));
      if (defaut === "délai") return new Promise(() => {});
      if (defaut === "panne") return Promise.reject(new Error("panne fictive"));
      return Promise.resolve({});
    } });
    eq(`${defaut} de ${modele} seul : repli catalogue`, resultat.over[0].max, 2);
  }
}
let appelsVides = 0;
selection = await stockVendableLots(() => { appelsVides++; }, ["invalide"]);
eq("aucun CIP13 : aucune lecture", [selection.size, selection.produits.size, selection.fiches.size, appelsVides], [0, 0, 0, 0]);
const pageFictive = [{ id: 111, default_code: "FICTIF", barcode: A }, { id: 112, barcode: B }, { id: 113, default_code: A, barcode: B }, { id: 114, barcode: "invalide" }];
eq("catalogue : code-barres écarté, référence conservée", lignesProduits(pageFictive, [{ default_code: A }, { default_code: B }]), { rows: [pageFictive[2]], ecartees: pageFictive.slice(0, 2) });
eq("catalogue : code-barres sans référence concurrente conservé", lignesProduits(pageFictive, []), { rows: pageFictive.slice(0, 3), ecartees: [] });

// Chemins réels order-save / stock-limite / Odoo / relais, avec fetch simulé.
let commandes = [], ecritures = 0, stockReads = 0, apiPanne = false;
produits = [{ id: 1, barcode: A, quantity: 5 }, { id: 2, barcode: B, quantity: 0 }];
catalog = []; promos = [];
const response = (b, status = 200) => new Response(JSON.stringify(b), { status });
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url === "https://odoo.test/jsonrpc") {
    if (apiPanne) throw new Error("Odoo en panne");
    const p = JSON.parse(opts.body).params;
    if (p.service === "common") return response({ result: 1 });
    stockReads++;
    return response({ result: reponseOdoo(p.args[3], p.args[4]) });
  }
  if (url === "https://supabase.test/auth/v1/user") {
    const token = opts.headers.Authorization;
    return token === "Bearer pharmacie" ? response({ id: "fictif", email: "pharmacie@example.test" })
      : token === "Bearer admin" ? response({ id: "admin", email: "admin@example.test", app_metadata: { role: "admin" } }) : response({}, 401);
  }
  if (!url.startsWith("https://supabase.test/rest/v1/")) throw new Error("Réseau interdit : " + url);
  const u = new URL(url), table = u.pathname.split("/").at(-1);
  if (table === "elixir_pharmacies") return response([{ cip: "9900001", name: "PHARMACIE FICTIVE" }]);
  if (table === "ec_config") return response([{ value: promos }]);
  if (table === "odoo_catalog") return catalogPanne ? response({}, 503) : response(catalog);
  if (table === "elixir_orders") {
    if (opts.method === "POST") {
      const row = JSON.parse(opts.body);
      if (commandes.some(c => c.id === row.id)) return response({ code: "23505" }, 409);
      commandes.push(row); ecritures++; return response({});
    }
    const id = Number(u.searchParams.get("id")?.replace("eq.", ""));
    return response(commandes.filter(c => !id || c.id === id));
  }
  if (["ec_notifications", "decrement_stock"].includes(table)) return response({});
  // enVolRelais : table KV sans tâche en cours dans ce scénario.
  if (table === "kv_store") return response([]);
  throw new Error("Lecture non simulée : " + table);
};
const { handler: save } = await import("../netlify/functions/order-save.js");
const { handler: stock } = await import("../netlify/functions/stock-limite.js");
let ip = 0;
const evt = (body, token = "pharmacie") => ({ httpMethod: "POST", headers: { authorization: token ? `Bearer ${token}` : "", "x-elixir-session": "jeton", "x-nf-client-connection-ip": `192.0.2.${++ip}` }, body: JSON.stringify(body) });
const call = async (fn, body, token) => { const r = await fn(evt(body, token)); return { status: r.statusCode, ...JSON.parse(r.body) }; };
const order = (qty, extra = {}) => ({ id: 1800000000001, source: "catalogue", pharmacyEmail: "pharmacie@example.test", items: [item(A, qty)], ...extra });
promos = [{ active: true, sansStock: true, products: [{ cip: A, rupture: true }] }];
let r = await call(save, order(4));
eq("forcé order-save : 400 sans écriture ni Odoo", [r.status, r.success, r.stock?.[0]?.max, ecritures, stockReads], [400, false, 0, 0, 0]);
r = await call(stock, { lignes: [item()] });
eq("forcé endpoint panier", r.stock, { [A]: { max: 0 } });
promos = [];
r = await call(save, order(8));
eq("400 rien écrit et stock renvoyé", [r.status, r.stock?.[0]?.max, ecritures], [400, 5, 0]);
r = await call(save, order(8, { enteredByAdmin: true }), "admin");
eq("saisie Elixir contrôlée", [r.status, ecritures], [400, 0]);
r = await call(save, order(4));
eq("dans le stock enregistré", [r.status, r.success, ecritures], [200, true, 1]);
produits[0].quantity = 0; stockReads = 0;
r = await call(save, order(4));
eq("même numéro et contenu : deja sans contrôle", [r.status, r.deja, stockReads, ecritures], [200, true, 0, 1]);
r = await call(save, { verifier: true });
eq("verifier : aucun contrôle", [r.status, stockReads], [200, 0]);
r = await call(stock, { lignes: [item()] }, "");
eq("jeton exigé", r.status, 401);
produits[0].quantity = 5;
r = await call(stock, { lignes: [item(A, 4), item(B, 1)] });
eq("seules les lignes au-delà", r.stock, { [B]: { max: 0 } });
r = await call(stock, { lignes: [item(A, 3), item(A, 3)] });
eq("endpoint cumule les CIP", r.stock, { [A]: { max: 5 } });
eq("300 lignes au plus", (await call(stock, { lignes: Array.from({ length: 301 }, () => item()) })).status, 400);
process.env.CONTEXT = "deploy-preview";
stockReads = 0;
r = await call(stock, { lignes: [item(A, 80)] });
eq("aperçu vide sans stock lu", [r.stock, stockReads], [{}, 0]);
delete process.env.CONTEXT;
apiPanne = true; catalog = [{ cip: A, available: 2 }];
r = await call(save, order(4, { id: 1800000000002 }));
eq("order-save repli catalogue", [r.status, r.stock?.[0]?.max, ecritures], [400, 2, 1]);
catalogPanne = true;
r = await call(save, order(4, { id: 1800000000002 }));
eq("order-save tout illisible accepté", [r.status, ecritures], [200, 2]);
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
eq("module du panier à la demande", app.includes('import("./components/stock/StockLimite.jsx")'), true);
eq("ancien avertissement retiré", app.includes("ce produit peut ne pas être disponible à la livraison"), false);
eq("envoi bloqué", app.includes('|| stockBloque || justifCheck.length'), true);
eq("trois menus : rupture admin prioritaire", (app.match(/const stockInterdit = p.rupture \|\|/g) || []).length, 3);
eq("cloches de ligne absentes si marquées", (app.match(/!p.rupture && <AlerteRetour/g) || []).length, 2);
const admin = readFileSync(new URL("../src/AdminPanel.jsx", import.meta.url), "utf8");
eq("admin : case et repère", admin.includes("Non commandable (rupture)") && admin.includes("⛔ non commandable"), true);
eq("admin : modification conservée", admin.includes("rupture: !!prod.rupture"), true);
eq("trois menus : contrôles désactivés", (app.match(/const stockInterdit =/g) || []).length, 3);
eq("aperçus : réponse neutre navigateur", readFileSync(new URL("../src/dev/reponses-fictives.js", import.meta.url), "utf8").includes('case "stock-limite":'), true);

// Exécuter le vrai contrôleur React avec une horloge et des hooks déterministes, sans DOM ni réseau.
const compilation = await build({ entryPoints: [new URL("../src/components/stock/StockLimite.jsx", import.meta.url).pathname], bundle: true, write: false, format: "esm", platform: "node",
  plugins: [{ name: "hooks-fictifs", setup(b) {
    b.onResolve({ filter: /icons\.jsx$/ }, () => ({ path: "icons", namespace: "fictif" }));
    b.onResolve({ filter: /^react$/ }, () => ({ path: "react", namespace: "fictif" }));
    b.onLoad({ filter: /.*/, namespace: "fictif" }, args => ({ contents: args.path === "icons" ? "export const Icone=()=>null;" : 'export const useState=(...a)=>globalThis.hooksStock.useState(...a),useEffect=(...a)=>globalThis.hooksStock.useEffect(...a),useRef=(...a)=>globalThis.hooksStock.useRef(...a); export default {createElement:()=>null};' }));
  } }] });
const { Controle } = await import(`data:text/javascript;base64,${Buffer.from(compilation.outputFiles[0].text).toString("base64")}`);
const vraiNow = Date.now, vraiTimeout = globalThis.setTimeout, vraiClear = globalThis.clearTimeout;
let horloge = 100000, numeroTimer = 0, curseur = 0, dirty = false, effets = [], slots = [], timers = new Map(), appelsUi = 0, panneUi = false, vu;
Date.now = () => horloge;
globalThis.setTimeout = (fn, ms = 0) => { const id = ++numeroTimer; timers.set(id, { fn, at: horloge + ms }); return id; };
globalThis.clearTimeout = id => timers.delete(id);
globalThis.hooksStock = {
  useState(initial) { const i = curseur++; slots[i] ??= { value: initial }; return [slots[i].value, v => { slots[i].value = v; dirty = true; }]; },
  useRef(initial) { const i = curseur++; slots[i] ??= { current: initial }; return slots[i]; },
  useEffect(fn, deps) {
    const i = curseur++, old = slots[i];
    if (!old || deps.some((v, k) => !Object.is(v, old.deps[k]))) {
      slots[i] = { deps, cleanup: old?.cleanup };
      effets.push(() => { slots[i].cleanup?.(); slots[i].cleanup = fn(); });
    }
  },
};
let props = { items: [{ key: "a", cip: A, qty: 8, step: 1 }], promos: [], justifs: {}, regle: () => ({}), identite: "fictive-a", statut: null,
  onEtat: e => { vu = e; }, appel: async () => { appelsUi++; if (panneUi) throw new Error("panne fictive"); return response({ stock: { [A]: { max: 5 } } }); } };
const render = () => { let tours = 0; do { dirty = false; curseur = 0; effets = []; Controle(props); for (const f of effets) f(); assert.ok(++tours < 10, "pas de boucle de rendu"); } while (dirty); };
const avance = async ms => { horloge += ms; for (const [id, t] of [...timers]) if (t.at <= horloge) { timers.delete(id); await t.fn(); } if (dirty) render(); };
try {
  render(); await avance(0);
  eq("panier ouverture : lecture et blocage", [appelsUi, vu], [1, { a: 5 }]);
  props = { ...props, items: [{ ...props.items[0], qty: 4 }] }; render();
  eq("panier diminution : déblocage sans attendre", vu, {});
  props = { ...props, items: [{ ...props.items[0], qty: 8 }] }; render(); await avance(59999);
  eq("panier modifications : au plus une fois par minute", appelsUi, 1);
  await avance(1); eq("panier lecture différée effectuée", appelsUi, 2);
  props = { ...props, statut: "sending" }; render();
  props = { ...props, statut: null }; render(); await avance(0);
  eq("panier refus : lecture immédiate", appelsUi, 3);
  panneUi = true;
  props = { ...props, statut: "sending" }; render();
  props = { ...props, statut: null }; render(); await avance(0);
  eq("panier lecture impossible : aucun blocage", vu, {});
  panneUi = false;
  props = { ...props, identite: "fictive-b" }; render();
  eq("panier changement pharmacie : ancien état caché", vu, {});
  await avance(0); eq("panier nouvelle pharmacie relue", appelsUi, 5);
  props = { ...props, promos: [{ active: true, sansStock: true, products: [{ cip: A }] }] }; render();
  eq("panier précommande active exemptée", vu, {});
  props = { ...props, identite: "fictive-forcee", promos: [...props.promos, { active: true, products: [{ cip: A, rupture: true }] }],
    appel: async (_url, opts) => {
      eq("panier forcé précommande : CIP lu", JSON.parse(opts.body).lignes, [{ cip: A, qty: 8 }]);
      return response({ stock: { [A]: { max: 0 } } });
    } }; render(); await avance(0);
  eq("panier forcé : Retirer et envoi bloqué", vu, { a: 0 });
  props = { ...props, promos: [], justifs: { [A]: { dispo: 0 } } }; render();
  eq("panier justificatif exempté", vu, {});
  props = { ...props, justifs: {}, items: [{ ...props.items[0], supplierCode: "FICTIF" }] }; render();
  eq("panier multi-CIP exempté", vu, {});
  let resoudre;
  props = { ...props, identite: "fictive-c", items: [{ key: "a", cip: A, qty: 8, step: 1 }], appel: () => new Promise(resolve => { resoudre = resolve; }) }; render();
  const attente = avance(0);
  props = { ...props, identite: "fictive-d" }; render();
  resoudre(response({ stock: { [A]: { max: 0 } } })); await attente;
  eq("panier réponse ancienne ignorée", vu, {});
} finally {
  for (const slot of slots) slot?.cleanup?.();
  Date.now = vraiNow; globalThis.setTimeout = vraiTimeout; globalThis.clearTimeout = vraiClear;
  delete globalThis.hooksStock;
}
console.log(`${n} vérifications stock réussies (données fictives, hors ligne).`);
process.exit(0); // rateLimit entretient un intervalle par instance serveur
