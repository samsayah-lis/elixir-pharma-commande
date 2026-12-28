// Banc intégral hors ligne : vrai relais, faux HTTP Supabase/Odoo, horloge maîtrisée, données FICTIVES.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_KEY = "sb-test";
process.env.ODOO_URL = "https://odoo.test";
process.env.ODOO_DB = "test";
process.env.ODOO_USER = "test";
process.env.ODOO_APIKEY = "test";
process.env.PML_PORTAIL_URL = "https://portail.test";
process.env.PML_INJECTION_U = "fictif";
process.env.PML_INJECTION_P = "fictif";
process.env.PML_CLE_LECTURE = "fictif";
const NativeDate = Date;
let clock = NativeDate.parse("2026-11-08T10:00:00Z");
globalThis.Date = class extends NativeDate { constructor(...args) { super(...(args.length ? args : [clock])); } static now() { return clock; } };
const avance = ms => { clock += ms; };
let delaiVentes, avantLecture, panneEcriture, tables, hook, requetes, portail, controles, delaiControle;
let stock, ventes, bloque, absent, panne, lectures, refusId;
const logs = [], ecritures = [];
for (const method of ["log", "warn", "error"]) { const original = console[method]; console[method] = (...args) => { logs.push(args.map(String).join(" ")); original(...args); }; }
const json = (v, status = 200) => new Response(JSON.stringify(v), { status });
function reset() {
  tables = { kv_store: [], elixir_orders: [], ec_config: [], elixir_pharmacies: [{ email: "pharmacie@example.test", cip: "9900001" }] };
  delaiVentes = 0; avantLecture = null; panneEcriture = null;
  hook = null; requetes = []; portail = "bloquee"; controles = []; delaiControle = 0;
  stock = [{ id: 1, barcode: "9900000000001", quantity: 5 }, { id: 2, barcode: "9900000000002", quantity: 5 }]; ventes = []; bloque = false; absent = false; panne = ""; lectures = []; ecritures.length = 0; refusId = null;
  avance(1000);
}
reset();
globalThis.fetch = async (input, options = {}) => {
  const u = new URL(input), method = options.method || "GET";
  if (u.origin === "https://supabase.test") {
    if (u.pathname === "/auth/v1/user") return json({ id: "admin", email: "admin@example.test", app_metadata: { role: "admin" } });
    if (method === "GET") { requetes.push(u); avantLecture?.(u.searchParams); }
    const table = u.pathname.replace("/rest/v1/", ""), rows = tables[table];
    assert.ok(rows, `table inattendue ${table}`);
    const filters = [...u.searchParams].filter(([k]) => !["select", "order", "limit", "on_conflict", "offset"].includes(k));
    const match = row => filters.every(([k, v]) => {
      if (k === "or") return v === "(source.eq.catalogue,source.is.null)" ? row.source == null || row.source === "catalogue" : row.source == null || row.source !== "a_verifier";
      if (v.startsWith("gte.")) return Date.parse(row[k]) >= Date.parse(v.slice(4));
      if (v.startsWith("gt.")) return Date.parse(row[k]) > Date.parse(v.slice(3));
      return v.startsWith("eq.") ? String(row[k]) === v.slice(3) : v.startsWith("like.") ? String(row[k]).startsWith(v.slice(5, -1)) : assert.fail(`filtre ${k}`);
    });
    let selected = rows.filter(match);
    const prefer = options.headers?.Prefer || "";
    if (method === "POST") {
      const body = JSON.parse(options.body); ecritures.push(body); const old = rows.find(r => r.key === body.key);
      if (body.key === panneEcriture) return json({}, 503);
      if (body.key?.startsWith(`pmlr:tache:${refusId}`)) return json({}, 409);
      if (old && !prefer.includes("merge-duplicates")) return json({ message: "duplicate key" }, 409);
      if (old) Object.assign(old, body); else rows.push(body);
      return prefer.includes("return=representation") ? json([body]) : new Response(null, { status: 201 });
    }
    if (method === "PATCH") { const body = JSON.parse(options.body); ecritures.push(body); selected.forEach(r => Object.assign(r, body)); }
    if (method === "DELETE") { ecritures.push({ suppression: table }); tables[table] = rows.filter(r => !match(r)); }
    if (method === "GET") {
      if (u.searchParams.get("order") === "updated_at.desc") selected.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
      selected = selected.slice(Number(u.searchParams.get("offset") || 0));
      if (u.searchParams.has("limit")) selected = selected.slice(0, Number(u.searchParams.get("limit")));
      if (u.searchParams.has("select")) selected = selected.map(r => Object.fromEntries(u.searchParams.get("select").split(",").map(k => [k, r[k]])));
    }
    return prefer.includes("return=minimal") ? new Response(null, { status: 204 }) : json(selected);
  }
  if (u.origin === "https://odoo.test" && u.pathname === "/jsonrpc") {
    const p = JSON.parse(options.body).params;
    if (p.method === "login" || p.method === "authenticate") return json({ result: 7 });
    const [, , , model, operation, args, kw] = p.args;
    lectures.push({ model, operation, args });
    if (hook) { const h = hook; hook = null; await h(); }
    if (panne === model) throw new Error("panne fictive");
    let result;
    if (model === "product.product") {
      assert.equal(operation, "search_read");
      assert.deepEqual(kw.fields, ["id", "barcode", "default_code", "sale_ok"]);
      result = stock.filter(p => p.active !== false).map(p => ({ ...p, sale_ok: p.sale_ok !== false }));
      if (args[0]?.[0]?.[1] === "=") { const [k, , v] = args[0][0]; result = stock.filter(r => r[k] === v).slice(0, 1); }
    } else if (model === "stock.quant") {
      assert.equal(operation, "read_group");
      for (const filtre of [["company_id", "=", 2], ["location_id.usage", "=", "internal"], ["location_id.do_not_export", "=", false], ["location_id.scrap_location", "=", false]]) assert.ok(args[0].some(x => JSON.stringify(x) === JSON.stringify(filtre)));
      result = stock.filter(p => !p.do_not_export && !p.scrap_location).map(p => ({ product_id: [p.id, "Fictif"], quantity: p.quantity || 0, reserved_quantity: p.reserved_quantity || 0 }));
    } else if (model === "res.partner") result = absent ? [] : [{ id: 42, name: "Pharmacie Fictive", cip: "9900001", active: !bloque, company_id: [2, "Fictive"] }];
    else if (model === "sale.order.line") {
      avance(delaiVentes);
      const dom = args[0];
      assert.deepEqual(dom.find(x => x[0] === "order_id.partner_id"), ["order_id.partner_id", "child_of", 42]);
      assert.deepEqual(dom.find(x => x[0] === "company_id"), ["company_id", "=", 2]);
      assert.deepEqual(dom.find(x => x[0] === "state"), ["state", "!=", "cancel"]);
      const since = dom.find(x => x[0] === "create_date")[2];
      assert.match(since, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
      const ids = dom.find(x => x[0] === "product_id")[2];
      result = ventes.filter(l => ids.includes(l.product_id[0])).filter(l => !l.create_date || l.create_date > since).filter(l => l.state !== "cancel");
    } else if (model === "mail.mail") result = operation === "create" ? 1 : true;
    else if (model === "sale.order" && operation === "search_count") result = 1;
    else assert.fail(`Odoo inattendu ${model} ${operation}`);
    return json({ result });
  }
  if (u.origin === "https://portail.test") {
    if (u.pathname === "/api/v1/officines") {
      controles.push(u.searchParams.get("id_officine")); avance(delaiControle);
      if (portail === "panne") throw new Error("panne fictive du portail");
      return json({ officines: portail === "absente" ? [] : [{ id_officine: u.searchParams.get("id_officine"), statut: portail, ref_erp: "42" }] });
    }
    if (u.pathname === "/commandes.php") return json({ status: "ok", commandes: 1 });
  }
  throw new Error("réseau interdit : destination non simulée");
};
const R = await import("../netlify/functions/_relais.js");
const K = await import("../netlify/functions/_lab-justif.js");
const { passageRetour, retirerAvisRetour } = await import("../netlify/functions/_retour-stock.js");
const { handler } = await import("../netlify/functions/pml-relais.js");
const cip = "9900000000001", cip2 = "9900000000002";
let id = 1000000, count = 0;
function order(age = 864e5, qty = 3) {
  const o = { id: String(++id), date: new Date(clock - age).toISOString(), pharmacy_cip: "9900001", pharmacy_name: "Pharmacie Fictive", source: "catalogue", processed: false, items: [{ cip, qty, pn: 1, name: "Produit fictif" }] };
  tables.elixir_orders.push(o); return o;
}
const run = opts => passageRetour({ finAvant: clock + 22000, ...opts });
const test = async (nom, fn) => { reset(); await K.kvSet("pmlr:config", { autoRetour: true, voie: "agent", retourJours: 15 }); await K.kvSet("pmlr:agent", { vuA: new Date().toISOString() }); ecritures.length = 0; await fn(); console.log(`OK ${++count} — ${nom}`); };
const motif = (r, m) => r.ecartees.some(e => e.motif === m) || r.totaux?.[m] > 0;
await test("désactivé : rien", async () => { order(); await K.kvSet("pmlr:config", {}); ecritures.length = 0; assert.equal((await run()).actif, false); assert.equal(ecritures.length, 0); assert.equal(lectures.length, 0); });
await test("simulation désactivée : aucune écriture ni journal", async () => { order(); await K.kvSet("pmlr:config", {}); ecritures.length = 0; const before = JSON.stringify(tables), n = logs.length; const r = await run({ simuler: true }); assert.equal(r.envoyees.length, 1); assert.equal(JSON.stringify(tables), before); assert.equal(ecritures.length, 0); assert.equal(logs.length, n); });
await test("retour : tâche auto-retour, référence P2 après envoi partiel", async () => { const o = order(); o.items.unshift({ cip: cip2, qty: 1, synced_at: new Date(clock - 3600e3).toISOString(), synced_ref: o.id }); const r = await run(); assert.equal(r.envoyees[0].ref, `${o.id}P2`); const t = await R.lireTache(`${o.id}P2`); assert.equal(t.creePar, "auto-retour"); assert.deepEqual(t.idx, [1]); assert.ok(await K.kvGet("pmlr:retour:dernier")); assert.equal(await K.kvGet("pmlr:retour:verrou"), null); });
await test("stock partiel : attend", async () => { order(864e5, 6); const r = await run(); assert.equal(r.envoyees.length, 0); assert.ok(motif(r, "stock")); });
await test("stock partagé : plus ancienne", async () => { const jeune = order(); jeune.pharmacy_cip = "9900002"; const ancien = order(2 * 864e5); const r = await run(); assert.deepEqual(r.envoyees.map(x => x.orderId), [ancien.id]); assert.equal(r.totaux.stock, 1); });
await test("âge maximal et précommande inactive jusqu'à 120 jours", async () => { order(16 * 864e5); assert.ok(motif(await run(), "age")); tables.ec_config.push({ key: "admin_promos", value: JSON.stringify([{ active: false, sansStock: true, products: [{ cip }] }]) }); assert.equal((await run()).envoyees.length, 1); const o = order(121 * 864e5); assert.ok(!(await run({ simuler: true })).commandes.some(c => c.orderId === o.id)); });
await test("sources exclues, récente, CIP invalide, lignes faites", async () => { for (const source of ["justificatif", "a_verifier", "api", "ulabs", "inconnue"]) order().source = source; order(30 * 60e3); order().pharmacy_cip = "invalide"; order().items[0].handled_at = new Date().toISOString(); order().items[0].cip = "invalide"; assert.equal((await run()).examinees, 0); });
await test("source absente acceptée", async () => { delete order().source; assert.equal((await run()).envoyees.length, 1); });
await test("client bloqué ou absent", async () => { order(); bloque = true; assert.ok(motif(await run(), "client")); bloque = false; absent = true; assert.ok(motif(await run(), "client")); });
await test("avis double préservé", async () => { const o = order(); await K.kvSet(`pmlr:avis:${o.id}`, { code: "double" }); assert.ok(motif(await run(), "double")); assert.equal((await K.kvGet(`pmlr:avis:${o.id}`)).code, "double"); });
await test("tâches en attente, prises ou incertaines : écartées", async () => { for (const etat of ["a_envoyer", "prise", "incertaine"]) { const o = order(); await K.kvSet(`pmlr:tache:${o.id}`, { orderId: o.id, etat }); } const r = await run(); assert.equal(r.ecartees.filter(e => e.motif === "tache").length, 3); assert.equal(r.envoyees.length, 0); });
await test("recommandé depuis : une seule lecture, avis par ligne", async () => { const o = order(); o.items.push({ cip: cip2, qty: 2 }); ventes = [{ product_id: [1, "Fictif"], pml_order_ref: "AUTRE" }]; const r = await run(); assert.ok(motif(r, "recommande")); assert.equal(r.envoyees[0].lignes, 1); assert.deepEqual((await K.kvGet(`pmlr:avis:${o.id}`)).lignes, [0]); assert.equal(lectures.filter(x => x.model === "sale.order.line").length, 1); });
await test("références propres id, P2, P12 exclues ; autre suffixe non exclu", async () => { const o = order(); ventes = [o.id, `${o.id}P2`, `${o.id}P12`].map(pml_order_ref => ({ product_id: [1, "Fictif"], pml_order_ref })); assert.equal((await run({ simuler: true })).envoyees.length, 1); ventes.push({ product_id: [1, "Fictif"], pml_order_ref: `${o.id}P1` }); assert.ok(motif(await run({ simuler: true }), "recommande")); assert.equal(ecritures.length, 0); });
await test("commande Odoo antérieure ou annulée ignorée", async () => { order(); ventes = [{ product_id: [1, "Fictif"], pml_order_ref: "AUTRE", create_date: "2020-01-01 00:00:00" }, { product_id: [1, "Fictif"], state: "cancel" }]; assert.equal((await run()).envoyees.length, 1); });
await test("panne Odoo garde ou stock : pas d'envoi ni avis", async () => { const o = order(); for (const model of ["sale.order.line", "product.product", "stock.quant", "res.partner"]) { panne = model; const r = await run(); assert.equal(r.envoyees.length, 0); assert.ok(motif(r, "odoo")); assert.equal(await K.kvGet(`pmlr:avis:${o.id}`), null); } });
await test("pause et agent muet", async () => { order(); await K.kvSet("pmlr:pause", { at: new Date().toISOString() }); assert.equal((await run()).motif, "pause"); await K.kvDel("pmlr:pause"); await K.kvSet("pmlr:agent", { vuA: new Date(clock - 16 * 60e3).toISOString() }); assert.equal((await run()).motif, "agent"); });
await test("verrou actif, simulation sans écriture, reprise du verrou périmé", async () => { order(); await K.kvSet("pmlr:retour:verrou", { jusqua: clock + 120000 }); ecritures.length = 0; assert.equal((await run()).motif, "verrou"); assert.equal((await run({ simuler: true })).motif, "verrou"); assert.equal(ecritures.length, 0); await K.kvSet("pmlr:retour:verrou", { jusqua: clock - 1 }); assert.equal((await run()).envoyees.length, 1); });
await test("deux passages concurrents : une seule tâche", async () => { order(); const rs = await Promise.all([run(), run()]); assert.equal(rs.reduce((n, r) => n + r.envoyees.length, 0), 1); });
await test("finAvant dépassé ou atteint pendant Odoo", async () => { order(); assert.equal((await run({ finAvant: clock })).envoyees.length, 0); hook = () => { clock += 23000; }; assert.equal((await run()).envoyees.length, 0); assert.equal(tables.kv_store.filter(r => r.key.startsWith("pmlr:tache:")).length, 0); });
await test("File vide, six commandes au plus et suivantes restantes", async () => { stock[0].quantity = 100; for (let i = 0; i < 12; i++) order(); const r = await run(); assert.equal(r.enFile, 0); assert.equal(r.envoyees.length, 6); assert.equal(r.restantes, 6); assert.equal(r.motif, "file"); });
await test("ligne réservée : jamais reprise", async () => { const o = order(); await K.kvSet(`pmlr:ligne:${o.id}:0`, { ref: "AUTRE", at: new Date().toISOString() }); const r = await run(); assert.ok(motif(r, "deja")); assert.equal(r.envoyees.length, 0); });
for (const referencePourvue of [true, false]) await test(`fiches jumelles : stock ${referencePourvue ? "référence : part" : "code-barres : attend"}`, async () => {
  order(); stock = [{ id: 2, default_code: cip, sale_ok: true, quantity: referencePourvue ? 5 : 0 }, { id: 1, barcode: cip, sale_ok: true, quantity: referencePourvue ? 0 : 5 }];
  const simple = await R.stockLibre([cip, cip2]); assert.equal(simple.get(cip), referencePourvue ? 5 : 0); assert.equal(simple.get(cip2), 0);
  assert.equal(lectures.filter(x => x.model === "product.product").length, 1);
  assert.equal(lectures.filter(x => x.model === "stock.quant").length, 1);
  assert.equal((await run()).envoyees.length, referencePourvue ? 1 : 0);
});
await test("emplacement do_not_export : aucun envoi", async () => { order(); stock[0].do_not_export = true; assert.equal((await R.stockLibre([cip])).get(cip), 0); assert.equal((await run()).totaux.stock, 1); });
await test("recommandé sur jumelle non vendable non désignée", async () => {
  order(); stock = [{ id: 2, default_code: cip, quantity: 5, sale_ok: true }, { id: 1, barcode: cip, quantity: 0, sale_ok: false }];
  ventes = [{ product_id: [1, "Fictif"], pml_order_ref: "AUTRE" }]; const r = await run(); assert.equal(r.envoyees.length, 0); assert.ok(motif(r, "recommande"));
  assert.deepEqual(lectures.find(x => x.model === "sale.order.line").args[0].find(x => x[0] === "product_id")[2], [2, 1]);
});
await test("stock moins réservé et en vol identique au panier", async () => {
  const o = order(); stock[0].quantity = 8; stock[0].reserved_quantity = 2;
  await K.kvSet("pmlr:tache:AUTRE", { etat: "a_envoyer", creeA: new Date().toISOString(), corps: [{ lignes: [{ CIP: cip, quantiteCommandee: 4 }] }] });
  assert.equal((await R.stockLibre([cip])).get(cip), 2);
  const { controleStock } = await import("../netlify/functions/_stock-limite.js");
  assert.equal((await controleStock({ items: o.items, source: "catalogue" })).over[0].max, 2);
  assert.equal((await run()).totaux.stock, 1);
});
await test("envoiAuto : fiches jumelles, la ligne part", async () => {
  await R.ecrireConfig({ autoSite: true }, "test"); const o = order(0);
  stock = [{ id: 1, barcode: cip, quantity: 0 }, { id: 2, default_code: cip, quantity: 5 }];
  const { controleStock } = await import("../netlify/functions/_stock-limite.js");
  assert.deepEqual((await controleStock({ items: o.items, source: "catalogue" })).over, []);
  const r = await R.envoiAuto({ orderId: o.id, user: { cip: o.pharmacy_cip } }); assert.equal(r.ok, true); assert.deepEqual((await R.lireTache(o.id)).idx, [0]);
});
await test("réglages validés, autoSite et depuis préservés", async () => { const c = await R.ecrireConfig({ autoSite: true }, "test"); const n = await R.ecrireConfig({ autoRetour: true, retourJours: 90 }, "test"); assert.equal(n.depuis, c.depuis); assert.equal(n.autoSite, true); for (const retourJours of [0, 91, 1.5, "15"]) await assert.rejects(() => R.ecrireConfig({ retourJours }, "test")); await assert.rejects(() => R.ecrireConfig({ autoRetour: "oui" }, "test")); });
await test("aperçu admin, refus sans jeton", async () => { order(); const event = { httpMethod: "POST", headers: { authorization: "Bearer test" }, body: JSON.stringify({ action: "retour_apercu" }) }; const r = await handler(event); assert.equal(r.statusCode, 200); assert.equal(JSON.parse(r.body).envoyees.length, 1); assert.equal(ecritures.length, 0); assert.notEqual((await handler({ ...event, headers: {} })).statusCode, 200); });
await test("nettoyage avis recommandé, jamais double", async () => { const o = order(); await K.kvSet(`pmlr:avis:${o.id}`, { code: "recommande" }); await retirerAvisRetour(o.id); assert.equal(await K.kvGet(`pmlr:avis:${o.id}`), null); await K.kvSet(`pmlr:avis:${o.id}`, { code: "double" }); await retirerAvisRetour(o.id); assert.equal((await K.kvGet(`pmlr:avis:${o.id}`)).code, "double"); });
await test("refus de référence : le passage poursuit la commande suivante", async () => {
  const o = order(2 * 864e5); refusId = o.id; const suivant = order(); suivant.pharmacy_cip = "9900002"; const r = await run();
  assert.ok(motif(r, "reference")); assert.deepEqual(r.envoyees.map(x => x.orderId), [suivant.id]);
});
await test("même date : id puis ordre des lignes, sans partager le même stock", async () => {
  const a = order(); a.items.push({ cip, qty: 3 }); const b = order(); tables.elixir_orders.reverse();
  const r = await run(); assert.deepEqual(r.envoyees.map(x => [x.orderId, x.lignes]), [[a.id, 1]]);
  assert.deepEqual((await R.lireTache(a.id)).idx, [0]); assert.equal(r.totaux.stock, 2);
});
await test("avis double apparu pendant la lecture : jamais écrasé", async () => {
  const o = order(); ventes = [{ product_id: [1, "Fictif"], pml_order_ref: "AUTRE" }];
  hook = () => K.kvSet(`pmlr:avis:${o.id}`, { code: "double" });
  assert.equal((await run()).envoyees.length, 0); assert.equal((await K.kvGet(`pmlr:avis:${o.id}`)).code, "double");
});
await test("pause apparue pendant les lectures : aucun envoi", async () => {
  order(); hook = () => K.kvSet("pmlr:pause", { at: new Date().toISOString() }); assert.equal((await run()).envoyees.length, 0);
});
await test("le moteur historique est inchangé hors réglages, stock et lot portail du 13/12/2026", async () => {
  const normaliser = s => s
    // Les alertes et le contrôle officine du lot sont couverts par test-relais-portail.
    .replace(/export async function surveiller\([\s\S]*?\nconst incertainPortail/, "const incertainPortail")
    .replace(/function motifOfficine\([\s\S]*?\nexport async function envoyerDirect/, "export async function envoyerDirect")
    .replace(/    if \(!o.trouvee\) motif =[\s\S]*?    if \(motif\) motif \+=/, "    if (motif) motif +=")
    .replace('    motif = motifOfficine(cip, o);\n', "")
    .replace(/  if \(motif && fin.etat === "non_envoyee"\) await kvSet[^\n]*\n/, "")
    .replace(/export const CONFIG_DEFAUT = .*;\n/, "")
    .replace(/export async function ecrireConfig\(c, par\) \{[\s\S]*?\nexport async function ecrireVoie/, "export async function ecrireVoie")
    .replace('import { stockVendableLots } from "./_stock-vendable.js";\n', "")
    // Débit de la file (28/12/2026) : la réserve de 17 s d'envoyerDirect est nommée, valeur inchangée.
    .replace(/const RESERVE_ENVOI = 17000;[^\n]*\n/, "").replaceAll("< RESERVE_ENVOI)", "< 17000)")
    .replace(/(?:export )?async function stockLibre\(cips\) \{[\s\S]*?\n\}/, "STOCK_COMMUN");
  const avant = execFileSync("git", ["show", "origin/master:elixir-commande/netlify/functions/_relais.js"], { encoding: "utf8" });
  assert.equal(normaliser(readFileSync(new URL("../netlify/functions/_relais.js", import.meta.url), "utf8")), normaliser(avant));
});
await test("voie portail : aperçu possible sans agent, résumé sans pharmacie", async () => {
  order(); await K.kvDel("pmlr:agent"); await K.kvSet("pmlr:config", { autoRetour: true, voie: "portail", retourJours: 15 });
  ecritures.length = 0; const r = await run({ simuler: true }); assert.equal(r.envoyees.length, 1); assert.equal(ecritures.length, 0);
  await K.kvSet("pmlr:pause", { at: new Date().toISOString() }); await run();
  const dernier = await K.kvGet("pmlr:retour:dernier"); assert.equal(dernier.motif, "pause"); assert.ok(!JSON.stringify(dernier).includes("Pharmacie"));
});
await test("charge : stock groupé avant contrôles, commandes filtrées, pas de balayage des tâches", async () => {
  for (let i = 0; i < 600; i++) order(864e5, 6);
  const prete = order(864e5, 2);
  for (let i = 0; i < 1200; i++) await K.kvSet(`pmlr:tache:autre-${i}`, { etat: "envoyee" });
  await run({ simuler: true });
  const selection = requetes.find(u => u.searchParams.get("processed") === "eq.false");
  assert.equal(selection.searchParams.get("or"), "(source.eq.catalogue,source.is.null)");
  assert.equal(selection.searchParams.get("date"), `gte.${new Date(clock - 120 * 864e5).toISOString()}`);
  assert.ok(!requetes.some(u => u.searchParams.has("offset")));
  const globales = requetes.filter(u => u.searchParams.get("key") === "like.pmlr:tache:*");
  // Seule exception nécessaire : enVolRelais(), inchangé, lit les 400 tâches récentes comme envoiAuto.
  assert.equal(globales.length, 1); assert.equal(globales[0].searchParams.get("limit"), "400");
  const locales = requetes.filter(u => u.searchParams.get("key")?.startsWith("like.pmlr:tache:") && !globales.includes(u));
  assert.ok(locales.length > 0); assert.ok(locales.every(u => u.searchParams.get("key") === `like.pmlr:tache:${prete.id}*`));
  assert.equal(requetes.filter(u => u.searchParams.get("key") === "like.pmlr:avis:*").length, 1);
  assert.equal(lectures.filter(x => x.model === "product.product").length, 1);
  assert.equal(lectures.filter(x => x.model === "res.partner").length, 1);
});
for (const etat of ["expiree", "refusee", "annulee", "non_envoyee", "envoyee"]) await test(`réservation ${etat} : règle de réessai`, async () => {
  const o = order(); await R.envoyerCommande({ orderId: o.id, par: "test" });
  const t = await R.lireTache(o.id); await K.kvSet(`pmlr:tache:${o.id}`, { ...t, etat });
  const before = JSON.stringify(tables); const sim = await run({ simuler: true }); assert.equal(JSON.stringify(tables), before);
  const r = await run();
  if (etat === "expiree") { assert.equal(sim.envoyees.length, 1); assert.equal(r.envoyees[0].ref, `${o.id}P2`); }
  else { assert.equal(r.envoyees.length, 0); assert.ok(motif(r, etat === "envoyee" ? "deja" : "manuel")); }
});
await test("cinq tâches : reprise manuelle, même si toutes sont expirées", async () => {
  const o = order();
  for (let i = 1; i <= 5; i++) await K.kvSet(`pmlr:tache:${o.id}${i === 1 ? "" : `P${i}`}`, { orderId: o.id, etat: "expiree" });
  const r = await run(); assert.equal(r.envoyees.length, 0); assert.ok(motif(r, "manuel"));
});
await test("site : la commande la plus récente part, l'ancienne reçoit un avis", async () => {
  const ancienne = order(2 * 864e5), recente = order();
  const r = await run(); assert.deepEqual(r.envoyees.map(x => x.orderId), [recente.id]);
  assert.ok(r.ecartees.some(x => x.orderId === ancienne.id && x.motif === "recommande"));
  assert.equal((await K.kvGet(`pmlr:avis:${ancienne.id}`)).code, "recommande");
  const q = requetes.find(u => u.searchParams.get("pharmacy_cip") === "eq.9900001");
  assert.equal(q.searchParams.get("date"), `gt.${ancienne.date}`); assert.equal(q.searchParams.get("select"), "id,items");
  assert.equal(q.searchParams.get("processed"), null);
});
for (const marque of ["synced_at", "handled_at", null]) await test(`site postérieur : ligne ${marque || "retenue"} bloque même si commande traitée`, async () => {
  order(2 * 864e5); const recente = order(); recente.processed = true; if (marque) recente.items[0][marque] = new Date().toISOString();
  const r = await run(); assert.equal(r.envoyees.length, 0); assert.ok(motif(r, "recommande"));
});
await test("site postérieur : quarantaine exclue, pharmacie et produit distincts ignorés", async () => {
  const a = order(2 * 864e5); order().source = "a_verifier";
  order().pharmacy_cip = "9900002"; order().items[0].cip = cip2;
  assert.ok((await run()).envoyees.some(x => x.orderId === a.id));
});
await test("identité : avant le 21 octobre exclue, frontière exacte admise", async () => {
  const date = Date.parse("2026-10-21T00:00:00+02:00");
  const avant = order(clock - date + 1), apres = order(clock - date);
  avant.pharmacy_cip = "9900002"; await K.kvSet("pmlr:config", { autoRetour: true, retourJours: 90 });
  const r = await run({ simuler: true }); assert.ok(r.ecartees.some(x => x.orderId === avant.id && x.motif === "ancienne"));
  assert.ok(r.envoyees.some(x => x.orderId === apres.id));
});
await test("journal compact et aperçu sans détails stock/âge", async () => {
  order(864e5, 6); order(16 * 864e5); const r = await run();
  assert.deepEqual(r.totaux, { stock: 1, age: 1 }); assert.deepEqual(r.ecartees, []);
  const dernier = await K.kvGet("pmlr:retour:dernier"); assert.deepEqual(dernier.ecartees, { stock: 1, age: 1 });
  const sim = await run({ simuler: true }); assert.deepEqual(sim.commandes, []);
});
await test("aperçu : 50 commandes prêtes au plus, réel : 6", async () => {
  stock[0].quantity = 1000; for (let i = 0; i < 55; i++) order();
  const sim = await run({ simuler: true }); assert.equal(sim.envoyees.length, 50); assert.equal(sim.restantes, 5); assert.equal(ecritures.length, 0);
  const r = await run(); assert.equal(r.envoyees.length, 6); assert.equal(r.restantes, 49);
});
const memo = (cip = "9900001") => K.kvSet(`pmlr:officine-refus:${cip}`, { at: new Date().toISOString(), motif: "officine fictive refusée", ref: "9900000" });
const configPortail = () => K.kvSet("pmlr:config", { autoRetour: true, voie: "portail", retourJours: 15 });
for (const statut of ["bloquee", "absente", "panne"]) await test(`Mémo portail ${statut} : trois passages sans nouvelle tâche`, async () => {
  const o = order(); await configPortail(); await memo(); portail = statut;
  for (let i = 0; i < 3; i++) {
    const r = await run(); assert.ok(motif(r, "client")); assert.equal(r.envoyees.length, 0);
    assert.equal(await R.lireTache(o.id), null); assert.ok(await K.kvGet("pmlr:officine-refus:9900001")); avance(600000);
  }
  assert.equal(controles.length, 3);
});
await test("Refus initial puis trois passages : une seule tâche non envoyée, reprise autonome", async () => {
  const o = order(); await configPortail(); await R.envoyerCommande({ orderId: o.id, par: "test" });
  assert.equal((await R.lireTache(o.id)).etat, "non_envoyee");
  for (let i = 0; i < 3; i++) { assert.ok(motif(await run(), "client")); avance(600000); }
  assert.equal((await K.kvList(`pmlr:tache:${o.id}`, 20)).length, 1);
  portail = "active"; const r = await run(); assert.equal(r.envoyees[0].ref, `${o.id}P2`);
  assert.equal(await K.kvGet("pmlr:officine-refus:9900001"), null);
});
await test("Mémo levé : tâche créée", async () => {
  const o = order(); await configPortail(); await memo(); portail = "active";
  assert.equal((await run()).envoyees[0].ref, o.id); assert.ok(await R.lireTache(o.id));
  assert.equal(await K.kvGet("pmlr:officine-refus:9900001"), null);
});
await test("Voie agent : mémo ignoré", async () => {
  order(); await memo(); assert.equal((await run()).envoyees.length, 1);
  assert.equal(controles.length, 0); assert.ok(await K.kvGet("pmlr:officine-refus:9900001"));
  assert.ok(!requetes.some(u => u.searchParams.get("key") === "like.pmlr:officine-refus:*"));
});
for (const statut of ["active", "bloquee", "panne"]) await test(`Simulation avec mémo ${statut} : aucune écriture`, async () => {
  order(); await configPortail(); await memo(); portail = statut;
  ecritures.length = 0; const avant = JSON.stringify(tables); const r = await run({ simuler: true });
  assert.equal(r.envoyees.length, statut === "active" ? 1 : 0);
  assert.equal(JSON.stringify(tables), avant); assert.equal(ecritures.length, 0); assert.equal(controles.length, 1);
});
await test("Quota de trois CIP, cache par passage et une seule lecture des mémos", async () => {
  await configPortail(); stock[0].quantity = 100;
  for (const cip of ["9900001", "9900001", "9900002", "9900003", "9900004"]) { order().pharmacy_cip = cip; await memo(cip); }
  const r = await run(); assert.equal(r.ecartees.filter(x => x.motif === "client").length, 5); assert.equal(r.envoyees.length, 0);
  assert.deepEqual(controles, ["9900001", "9900002", "9900003"]);
  assert.equal(requetes.filter(u => u.searchParams.get("key") === "like.pmlr:officine-refus:*").length, 1);
});
await test("Budget épuisé pendant la revérification : aucune mise en file", async () => {
  order(); await configPortail(); await memo(); portail = "active"; delaiControle = 22000;
  const r = await run(); assert.equal(r.motif, "budget"); assert.equal(r.envoyees.length, 0);
  assert.ok(await K.kvGet("pmlr:officine-refus:9900001"));
});
const curseur = "pmlr:retour:curseur";
const position = o => ({ date: o.date, id: o.id, at: new Date().toISOString() });
async function viderFile() {
  for (const { key, value } of await K.kvList("pmlr:file:")) {
    const t = await R.lireTache(value.ref);
    await K.kvSet(`pmlr:tache:${value.ref}`, { ...t, etat: "prise" });
    await K.kvDel(key);
  }
}
await test("Budget court et reprise sans famine", async () => {
  stock[0].quantity = 100;
  const ids = Array.from({ length: 7 }, () => order().id);
  delaiVentes = 8000;
  const parties = [];
  for (let i = 0; i < ids.length; i += 2) {
    const r = await run();
    assert.equal(r.reprise, i ? ids[i] : undefined);
    parties.push(...r.envoyees.map(x => x.orderId));
    const c = await K.kvGet(curseur);
    if (i < 6) {
      assert.equal(r.motif, "budget");
      assert.equal(r.restantes, 5);
      assert.deepEqual(c, position(tables.elixir_orders[i + 1]));
      await viderFile();
    } else {
      assert.equal(r.restantes, 0);
      assert.equal(c, null);
    }
  }
  assert.deepEqual(parties, ids);
  assert.equal((await K.kvList("pmlr:tache:")).length, ids.length);
});
await test("Lecture en panne permanente en tête", async () => {
  const a = order(), b = order(864e5, 1), c = order(864e5, 1);
  avantLecture = q => { if (q.get("key") === `like.pmlr:tache:${a.id}*`) throw new Error("panne fictive"); };
  const premier = await run();
  assert.equal(premier.motif, "lecture");
  assert.equal(premier.restantes, 2);
  assert.deepEqual(await K.kvGet(curseur), position(a));
  const second = await run();
  assert.equal(second.reprise, b.id);
  assert.deepEqual(second.envoyees.map(x => x.orderId), [b.id, c.id]);
  assert.equal(second.motif, "lecture");
  assert.equal(second.restantes, 0);
  assert.equal(await K.kvGet(curseur), null);
});
await test("Erreur budget sur la garde du site", async () => {
  const a = order(864e5, 1), b = order();
  b.pharmacy_cip = "9900002";
  avantLecture = q => { if (q.get("pharmacy_cip") === "eq.9900002") throw new Error("budget"); };
  const r = await run();
  assert.equal(r.motif, "budget");
  assert.equal(r.restantes, 1);
  assert.deepEqual(r.ecartees, []);
  assert.deepEqual(await K.kvGet(curseur), position(a));
  avantLecture = null;
  assert.equal((await run()).reprise, b.id);
});
await test("Six envois et reprise au septième après vidage de la file", async () => {
  stock[0].quantity = 100;
  const commandes = Array.from({ length: 14 }, () => order());
  const parties = [];
  for (const debut of [0, 6, 12]) {
    const r = await run();
    assert.equal(r.reprise, debut ? commandes[debut].id : undefined);
    parties.push(...r.envoyees.map(x => x.orderId));
    assert.equal((await K.kvList("pmlr:file:")).length, Math.min(6, commandes.length - debut));
    if (debut < 12) {
      assert.equal(r.motif, "file");
      assert.deepEqual(await K.kvGet(curseur), position(commandes[debut + 5]));
      await viderFile();
    } else {
      assert.equal(r.restantes, 0);
      assert.equal(await K.kvGet(curseur), null);
    }
  }
  assert.deepEqual(parties, commandes.map(o => o.id));
});
async function remplirFile(n) {
  for (let i = 0; i < n; i++) {
    const ref = `fictif-${i}`;
    await K.kvSet(`pmlr:file:${ref}`, { ref, creeA: new Date().toISOString() });
  }
}
const panneFile = q => { if (q.get("key") === "like.pmlr:file:*") throw new Error("panne fictive"); };
for (const pleine of [true, false]) await test(pleine ? "File pleine avant le stock" : "File illisible avant le stock", async () => {
  const a = order(); order();
  await K.kvSet(curseur, position(a));
  if (pleine) await remplirFile(6);
  else avantLecture = panneFile;
  ecritures.length = 0;
  const r = await run();
  assert.equal(r.motif, pleine ? "file" : "lecture");
  assert.equal(r.enFile, pleine ? 6 : undefined);
  assert.equal(r.restantes, 2);
  assert.deepEqual(r.envoyees, []);
  assert.deepEqual(lectures, []);
  assert.deepEqual(requetes.filter(u => u.searchParams.get("key") === "like.pmlr:file:*").map(u => u.searchParams.get("limit")), ["50"]);
  assert.ok(!ecritures.some(x => x.key === curseur));
  assert.deepEqual(await K.kvGet(curseur), position(a));
});
await test("Budget épuisé à la lecture de la file", async () => {
  order();
  avantLecture = q => { if (q.get("key") === "like.pmlr:file:*") throw new Error("budget"); };
  const r = await run();
  assert.equal(r.motif, "budget");
  assert.equal(r.restantes, 1);
  assert.deepEqual(r.envoyees, []);
  assert.deepEqual(lectures, []);
});
await test("Quatre tâches en file, deux places", async () => {
  await remplirFile(4);
  const a = order(864e5, 1), b = order(864e5, 1); order();
  ecritures.length = 0;
  const sim = await run({ simuler: true });
  assert.equal(sim.place, 2);
  assert.equal(sim.envoyees.length, 3);
  assert.equal(ecritures.length, 0);
  const r = await run();
  assert.equal(r.enFile, 4);
  assert.equal(r.motif, "file");
  assert.equal(r.restantes, 1);
  assert.deepEqual(r.envoyees.map(x => x.orderId), [a.id, b.id]);
  assert.equal((await K.kvList("pmlr:file:")).length, 6);
  assert.deepEqual(await K.kvGet(curseur), position(b));
});
await test("Dernière place et tour complet", async () => {
  await remplirFile(5);
  const a = order();
  await K.kvSet(curseur, position(a));
  const r = await run();
  assert.equal(r.envoyees.length, 1);
  assert.equal(r.restantes, 0);
  assert.equal(r.motif, undefined);
  assert.equal(await K.kvGet(curseur), null);
});
for (const pleine of [true, false]) await test(pleine ? "Aperçu avec file pleine" : "Aperçu avec file illisible", async () => {
  const a = order();
  if (pleine) await remplirFile(6);
  else avantLecture = panneFile;
  ecritures.length = 0;
  const r = await run({ simuler: true });
  assert.deepEqual(r.envoyees.map(x => x.orderId), [a.id]);
  assert.equal(r.enFile, pleine ? 6 : undefined);
  assert.equal(r.place, pleine ? 0 : undefined);
  assert.equal(r.motif, undefined);
  assert.equal(ecritures.length, 0);
});
await test("Échec du curseur sous verrou", async () => {
  order(864e5, 1); order(864e5, 1);
  delaiVentes = 12000;
  panneEcriture = curseur;
  const r = await run();
  assert.equal(r.envoyees.length, 1);
  assert.equal(r.motif, "budget");
  const tentative = ecritures.findIndex(x => x.key === curseur);
  assert.ok(tentative >= 0 && tentative < ecritures.findIndex(x => x.suppression));
  assert.deepEqual((await K.kvGet("pmlr:retour:dernier")).envoyees, r.envoyees);
  assert.equal(await K.kvGet("pmlr:retour:verrou"), null);
});
await test("Avis complet sans lecture individuelle", async () => {
  const o = order(), cle = `pmlr:avis:${o.id}`;
  o.items.push({ cip: cip2, qty: 1 });
  const avis = { code: "recommande", lignes: [0, 1] };
  await K.kvSet(cle, avis);
  ecritures.length = 0;
  const r = await run();
  assert.deepEqual(r.ecartees, [0, 1].map(i => ({ orderId: o.id, i, motif: "recommande" })));
  assert.ok(!lectures.some(x => ["sale.order.line", "res.partner"].includes(x.model)));
  assert.ok(!requetes.some(u => u.searchParams.has("pharmacy_cip") || u.searchParams.has("id") || u.searchParams.get("key")?.includes(o.id)));
  assert.ok(!ecritures.some(x => x.key === cle));
  assert.deepEqual(await K.kvGet(cle), avis);
});
await test("Avis partiel et envoi de la seconde ligne", async () => {
  const o = order();
  o.items.push({ cip: cip2, qty: 1 });
  await K.kvSet(`pmlr:avis:${o.id}`, { code: "recommande", lignes: [0] });
  const r = await run();
  assert.deepEqual(r.ecartees, [{ orderId: o.id, i: 0, motif: "recommande" }]);
  assert.deepEqual((await R.lireTache(r.envoyees[0].ref)).idx, [1]);
});
await test("Fiche partagée par CIP, même absente", async () => {
  order(864e5, 1); order(864e5, 1);
  absent = true;
  avantLecture = q => { if (q.has("pharmacy_cip")) throw new Error("site indisponible"); };
  assert.deepEqual((await run()).ecartees.map(x => x.motif), ["client", "client"]);
  assert.equal(lectures.filter(x => x.model === "res.partner").length, 1);
  absent = false; avantLecture = null; lectures = [];
  assert.equal((await run()).envoyees.length, 2);
  assert.equal(lectures.filter(x => x.model === "res.partner").length, 1);
});
await test("Simulation tournante sans écriture", async () => {
  const a = order(864e5, 1), b = order(864e5, 1), c = order(864e5, 1);
  await K.kvSet(curseur, position(a));
  ecritures.length = 0;
  const r = await run({ simuler: true });
  assert.equal(r.reprise, b.id);
  assert.deepEqual(r.envoyees.map(x => x.orderId), [b.id, c.id, a.id]);
  assert.equal(ecritures.length, 0);
  assert.deepEqual(await K.kvGet(curseur), position(a));
});
await test("Curseur disparu, invalide ou hors plage", async () => {
  const recente = order(), ancienne = order(3 * 864e5);
  ancienne.pharmacy_cip = "9900002";
  const entre = { ...position(ancienne), date: new Date(clock - 2 * 864e5).toISOString() };
  await K.kvSet(curseur, entre);
  assert.equal((await run({ simuler: true })).reprise, recente.id);
  for (const date of ["illisible", new Date().toISOString()]) {
    await K.kvSet(curseur, { ...entre, date });
    const r = await run({ simuler: true });
    assert.ok(!("reprise" in r));
    assert.equal(r.envoyees[0].orderId, ancienne.id);
  }
  tables.elixir_orders = [];
  await run();
  assert.equal(await K.kvGet(curseur), null);
});
await test("Réservation refusée et séparation de 12 et 123", async () => {
  const o = order(); o.id = "12";
  o.items.push({ cip: cip2, qty: 1 });
  await K.kvSet("pmlr:tache:12", { etat: "refusee" });
  await K.kvSet("pmlr:ligne:12:0", { ref: "12" });
  await K.kvSet("pmlr:ligne:123:1", { ref: "123" });
  const r = await run({ simuler: true });
  assert.deepEqual(r.ecartees, [{ orderId: "12", i: 0, motif: "manuel" }]);
  assert.equal(r.envoyees[0].lignes, 1);
  const reservations = requetes.filter(u => u.searchParams.get("key")?.includes("pmlr:ligne:"));
  assert.deepEqual(reservations.map(u => u.searchParams.get("key")), ["like.pmlr:ligne:12:*"]);
  assert.equal(reservations[0].searchParams.get("limit"), "200");
});
console.log(`${count} scénarios retour en stock réussis (hors ligne).`);
