// Hors ligne : données fictives, aucune requête réelle.
import assert from "node:assert/strict";
process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_KEY = "cle-fictive";
let ok = 0, ko = 0;
async function test(nom, fn) { try { await fn(); ok++; console.log(`OK ${nom}`); } catch (e) { ko++; console.error(`KO ${nom}`, e); } }
const J = 86400000, T = new Date("2026-12-01T12:00:00Z"), iso = t => new Date(t).toISOString();
const odate = t => iso(t).slice(0, 19).replace("T", " ");
const { lireActivite, segmentsDepuisActivite, lireVentes, rupturesDepuisVentes } = await import("../netlify/functions/_activite-odoo.js");
const { COMPANY_ID } = await import("../netlify/functions/_odoo-rpc.js");
const { traiter } = await import("../netlify/functions/ml-recommend.js");
const contexte = { allowed_company_ids: [COMPANY_ID] };
const base = [["company_id", "=", COMPANY_ID], ["state", "in", ["sale", "done"]]];
await test("activité : domaines, champs, lectures parallèles, contacts réunis et fiches sans CIP ignorées", async () => {
  const appels = []; let actifs = 0, pic = 0;
  const deps = { maintenant: () => T, odoo: async (...args) => {
    appels.push(args); const [model, method, , kw, opts] = args;
    assert.deepEqual(kw.context, contexte); assert.deepEqual(opts, { timeoutMs: 5000 });
    if (method === "read_group") {
      actifs++; pic = Math.max(pic, actifs); await new Promise(r => setTimeout(r, 1)); actifs--;
      if (model === "sale.order") return [
        { partner_id: [11, "Contact A"], __count: 2, amount_untaxed: 100, premiere: "2026-01-01 10:00:00", date_order: "2026-02-01 10:00:00" },
        { partner_id: [12, "Contact B"], __count: 3, amount_untaxed: 250, premiere: "2026-01-15 10:00:00", date_order: "2026-11-01 10:00:00" },
        { partner_id: [13, "Sans CIP"], __count: 1, amount_untaxed: 10, premiere: "2026-01-01 10:00:00", date_order: "2026-01-01 10:00:00" },
      ];
      return [{ order_partner_id: [11, "Contact A"], product_id: 4 }, { order_partner_id: [12, "Contact B"], product_id: 5 }, { order_partner_id: [14, "Contact C"], product_id: 2 }];
    }
    if (kw.fields[0] === "commercial_partner_id") return [11, 12, 13, 14].map(id => ({ id, commercial_partner_id: [id === 13 ? 102 : 101, "Fiche"] }));
    return [{ id: 101, cip: " 2000001 ", name: "Officine fictive" }, { id: 102, cip: false, name: "Sans CIP" }];
  } };
  const result = await lireActivite(deps);
  assert.equal(pic, 2);
  assert.deepEqual(appels[0].slice(0, 4), ["sale.order", "read_group", [[...base, ["date_order", ">=", odate(+T - 365 * J)]]], {
    fields: ["partner_id", "amount_untaxed:sum", "date_order:max", "premiere:min(date_order)"], groupby: ["partner_id"], lazy: false, context: contexte }]);
  assert.deepEqual(appels[1].slice(0, 4), ["sale.order.line", "read_group", [[...base, ["display_type", "=", false], ["product_uom_qty", ">", 0], ["create_date", ">=", odate(+T - 365 * J)]]], {
    fields: ["order_partner_id", "product_id:count_distinct"], groupby: ["order_partner_id"], lazy: false, context: contexte }]);
  assert.deepEqual(appels[2].slice(0, 4), ["res.partner", "read", [[11, 12, 13, 14]], { fields: ["commercial_partner_id"], context: contexte }]);
  assert.deepEqual(appels[3].slice(0, 4), ["res.partner", "read", [[101, 102]], { fields: ["name", "cip"], context: contexte }]);
  assert.deepEqual(result, [{ pharmacy_cip: "2000001", pharmacy_name: "Officine fictive", total_orders: 5, total_ca: 350,
    premiere: new Date("2026-01-01T10:00:00Z"), derniere: new Date("2026-11-01T10:00:00Z"), product_diversity: 11 }]);
});
const activite = extra => ({ pharmacy_cip: "2000001", pharmacy_name: "Officine fictive", total_orders: 10, total_ca: 1000,
  premiere: new Date(+T - 20 * J), derniere: new Date(+T - 10 * J), product_diversity: 4, ...extra });
await test("segments : rythme minimal, jours entiers, arrondis et schéma exact", () => {
  const [s] = segmentsDepuisActivite([activite({ premiere: new Date(+T - 10.9 * J), derniere: new Date(+T - 10.8 * J), total_ca: 1000.123 })], T);
  assert.deepEqual(s, { pharmacy_cip: "2000001", pharmacy_name: "Officine fictive", segment: "regulier", score: 55,
    total_orders: 10, total_ca: 1000.12, avg_basket: 100.01, product_diversity: 4, days_since_last: 10, avg_interval_days: 1, updated_at: T.toISOString() });
  const [unique] = segmentsDepuisActivite([activite({ total_orders: 1, derniere: new Date(+T - 60 * J) })], T);
  assert.equal(unique.segment, "nouveau"); assert.equal(unique.avg_interval_days, null);
});
for (const [extra, segment] of [
  [{ total_ca: 5000, product_diversity: 20, derniere: new Date(+T - 31 * J) }, "dormant"],
  [{ total_ca: 3001, product_diversity: 11, derniere: new Date(+T - 30 * J) }, "gros_generaliste"],
  [{ total_ca: 3000, product_diversity: 11 }, "parapharmacie"],
  [{ total_ca: 3001, product_diversity: 10 }, "parapharmacie"],
  [{ total_ca: 5001, product_diversity: 8 }, "specialiste_cher"],
  [{ total_ca: 5000, product_diversity: 8 }, "regulier"],
  [{ product_diversity: 9 }, "parapharmacie"],
  [{ product_diversity: 8 }, "regulier"],
]) await test(`segment ${segment} ${JSON.stringify(extra)}`, () => { assert.equal(segmentsDepuisActivite([activite(extra)], T)[0].segment, segment); });
await test("ventes : domaine officines, champs et CIP extraits, doublons réunis", async () => {
  const v = await lireVentes({ maintenant: () => T, odoo: async (...args) => {
    assert.deepEqual(args, ["sale.order.line", "read_group", [[...base, ["display_type", "=", false], ["product_uom_qty", ">", 0],
      ["create_date", ">=", odate(+T - 90 * J)], ["order_partner_id.commercial_partner_id.cip", "!=", false]]], {
      fields: ["product_id", "product_uom_qty:sum", "create_date:min", "derniere:max(create_date)"], groupby: ["product_id"], lazy: false, context: contexte }, { timeoutMs: 6000 }]);
    return ["1234567", "1234567890123456", "ABC1234", "1234567"].map((cip, i) => ({ product_id: [i, `[${cip}] Produit fictif`], __count: 3,
      product_uom_qty: 10, create_date: "2026-11-01 12:00:00", derniere: "2026-11-21 12:00:00" }));
  } });
  assert.deepEqual(v, [{ cip: "1234567", total_qty: 20, order_count: 6, premiere: new Date("2026-11-01T12:00:00Z"), derniere: new Date("2026-11-21T12:00:00Z") }]);
});
const vente = (cip, extra = {}) => ({ cip, total_qty: 70, order_count: 3, premiere: new Date(+T - J), derniere: new Date(+T - J), ...extra });
await test("ruptures : catalogue, trois lignes, plancher de sept jours, niveaux et schéma", () => {
  const ventes = [vente("absent"), vente("rare", { order_count: 2 }), vente("zero", { total_qty: 0 }), vente("rupture"), vente("critical"), vente("warning"), vente("ok")];
  const stock = Object.fromEntries(["rare", "zero", "rupture", "critical", "warning", "ok"].map((c, i) => [c, { name: `Produit ${c}`, available: [0, 0, "illisible", 70, 140, 150][i], list_price: 2 }]));
  const p = rupturesDepuisVentes(ventes, stock, T);
  assert.deepEqual(p.map(x => [x.cip, x.level, x.days_before_rupture]), [["rupture", "rupture", 0], ["critical", "critical", 7], ["warning", "warning", 14]]);
  assert.deepEqual(p[0], { cip: "rupture", name: "Produit rupture", stock: 0, velocity: 10, days_before_rupture: 0,
    level: "rupture", order_count: 3, list_price: 2, updated_at: T.toISOString() });
  assert.equal(rupturesDepuisVentes([vente("rupture", { premiere: new Date(+T - 70 * J) })], stock, T)[0].velocity, 1);
});
await test("ruptures : 150 déjà et 150 à venir, ordre indépendant de chaque groupe", () => {
  const ventes = Array.from({ length: 305 }, (_, i) => vente(String(i), { total_qty: 7 * (i + 1) }));
  const avenir = Array.from({ length: 305 }, (_, i) => vente(`avenir${i}`, { total_qty: 7 * (i + 1) }));
  const stock = Object.fromEntries([...ventes.map(v => [v.cip, { available: 0 }]),
    ...avenir.map((v, i) => [v.cip, { available: (i + 1) * (1 + i % 14) }])]);
  const p = rupturesDepuisVentes([...ventes, ...avenir], stock, T);
  assert.equal(p.length, 300);
  assert.equal(p.slice(0, 150).every(x => x.level === "rupture"), true);
  assert.equal(p[0].cip, "304"); assert.equal(p[149].cip, "155");
  const attendus = avenir.map((v, i) => ({ cip: v.cip, jours: 1 + i % 14, vitesse: i + 1 }))
    .sort((a, b) => a.jours - b.jours || b.vitesse - a.vitesse).slice(0, 150);
  assert.deepEqual(p.slice(150).map(x => x.cip), attendus.map(x => x.cip));
  assert(p.slice(150).every(x => x.days_before_rupture >= 1 && x.days_before_rupture <= 14));
  assert.equal(rupturesDepuisVentes(ventes, stock, T).length, 150);
  assert.equal(rupturesDepuisVentes(avenir, stock, T).length, 150);
});

let appels, commandes, stockActifs, stockPic, panneSite, groupesRuptures, panneGroupe, lecturesActives, lecturesPic;
function reset() {
  appels = []; commandes = []; stockActifs = 0; stockPic = 0; panneSite = false; groupesRuptures = {}; panneGroupe = null; lecturesActives = 0; lecturesPic = 0;
}
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url), method = opts.method || "GET";
  assert.equal(u.origin, "https://supabase.test", "aucun réseau réel");
  appels.push({ u, method, opts });
  const reponse = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers });
  if (u.pathname === "/auth/v1/user") return reponse({ id: "fictif", app_metadata: { role: "admin" } });
  if (u.pathname.endsWith("/elixir_orders")) {
    if (panneSite) return reponse({}, 503);
    const [a, b] = opts.headers.Range.split("-").map(Number);
    return reponse(commandes.slice(a, b + 1), 206, { "Content-Range": `${a}-${b}/${commandes.length}` });
  }
  if (u.pathname.endsWith("/odoo_catalog")) {
    stockActifs++; stockPic = Math.max(stockPic, stockActifs);
    await new Promise(r => setTimeout(r, 1)); stockActifs--;
    const cips = JSON.parse(`[${u.searchParams.get("cip").slice(4, -1)}]`);
    assert(cips.length <= 200);
    return reponse(cips.map(cip => ({ cip, name: "Produit fictif", available: 0, list_price: 2,
      ...(u.searchParams.get("select") === "cip,odoo_tmpl_id" ? { odoo_tmpl_id: 123 } : {}) })));
  }
  if (["POST", "DELETE"].includes(method)) return reponse({});
  if (u.pathname === "/rest/v1/ec_rupture_predictions") {
    const groupe = u.searchParams.get("level");
    lecturesActives++; lecturesPic = Math.max(lecturesPic, lecturesActives);
    await new Promise(r => setTimeout(r, groupe === "neq.rupture" ? 5 : 1)); lecturesActives--;
    if (panneGroupe?.groupe === groupe) {
      if (panneGroupe.type === "reseau") throw new Error("panne fictive");
      if (panneGroupe.type === "json") return new Response("illisible", { status: 200 });
      return reponse({}, panneGroupe.type === "statut" ? 503 : 200);
    }
    return reponse(groupesRuptures[groupe] || []);
  }
  if (u.pathname === "/rest/v1/ec_pharmacy_segments") return reponse([]);
  throw new Error(`Lecture non simulée ${url}`);
};
const event = { httpMethod: "POST", headers: { authorization: "Bearer fictif" }, body: JSON.stringify({ action: "compute" }) };
const ecritures = table => appels.filter(a => a.u.pathname.endsWith(`/${table}`) && a.method === "POST");
await test("compute : Odoo, quatre tables en lots de 500, stock par groupes de huit", async () => {
  reset();
  for (let i = 0; i < 501; i++) for (const jour of [20, 10]) commandes.push({ pharmacy_cip: String(2000000 + i), date: iso(+T - jour * J),
    pharmacy_name: "Officine site fictive", total_ht: 10, items: [{ cip: `A${i}`, qty: 1 }, { cip: `B${i}`, qty: 1 }] });
  commandes.sort((a, b) => a.date.localeCompare(b.date));
  const act = Array.from({ length: 501 }, (_, i) => activite({ pharmacy_cip: String(3000000 + i) }));
  const ventes = Array.from({ length: 1801 }, (_, i) => vente(String(1000000 + i)));
  const res = await traiter(event, { maintenant: () => T, lireActivite: async () => act, lireVentes: async () => ventes });
  assert.equal(res.statusCode, 200); const body = JSON.parse(res.body);
  assert.equal(body.segments.source, "odoo"); assert.equal(body.ruptures.source, "odoo");
  assert.equal(body.segments.computed, 501); assert.equal(body.ruptures.computed, 150); assert.equal(stockPic, 8);
  assert.deepEqual(ecritures("ec_pharmacy_segments").map(a => JSON.parse(a.opts.body).length), [500, 1]);
  assert.deepEqual(ecritures("pharmacy_patterns").map(a => JSON.parse(a.opts.body).length), [500, 500, 2]);
  assert.deepEqual(ecritures("product_associations").map(a => JSON.parse(a.opts.body).length), [500, 1]);
  assert.deepEqual(JSON.parse(ecritures("ec_pharmacy_segments")[0].opts.body)[0], segmentsDepuisActivite(act, T)[0]);
  assert.deepEqual(JSON.parse(ecritures("ec_rupture_predictions")[0].opts.body)[0], rupturesDepuisVentes([ventes[0]], { [ventes[0].cip]: { name: "Produit fictif", available: 0, list_price: 2 } }, T)[0]);
  for (const table of ["ec_pharmacy_segments", "ec_rupture_predictions", "product_associations"]) {
    const operations = appels.filter(a => a.u.pathname.endsWith(`/${table}`)); assert.equal(operations[0].method, "DELETE");
    assert(operations.slice(1).every(a => a.method === "POST"));
  }
  for (const a of appels.filter(a => a.method === "POST")) assert.equal(a.opts.headers.Prefer,
    /pharmacy_patterns|product_associations/.test(a.u.pathname) ? "resolution=merge-duplicates" : "return=minimal");
});
for (const vide of [false, true]) await test(`compute : Odoo ${vide ? "vide" : "en erreur"}, repli site 200`, async () => {
  reset(); commandes = Array.from({ length: 5 }, (_, i) => ({ pharmacy_cip: "2000001", pharmacy_name: "Officine fictive", total_ht: 10,
    date: iso(Date.now() - (10 - i) * J), items: [{ cip: "1234567", qty: 2 }] }));
  const lire = async () => { if (!vide) throw new Error("panne fictive"); return []; };
  const res = await traiter(event, { lireActivite: lire, lireVentes: lire });
  assert.equal(res.statusCode, 200); const body = JSON.parse(res.body);
  assert.equal(body.segments.source, "site"); assert.equal(body.ruptures.source, "site");
  assert.equal(body.segments.computed, 1); assert.equal(body.ruptures.computed, 1);
});
await test("compute : panne site, 502 et aucune écriture malgré Odoo disponible", async () => {
  reset(); panneSite = true;
  const res = await traiter(event, { lireActivite: async () => [activite()], lireVentes: async () => [vente("1234567")] });
  assert.equal(res.statusCode, 502); assert(!appels.some(a => ["POST", "DELETE"].includes(a.method)));
});
await test("compute : injection odoo et repli indépendant des deux sources", async () => {
  reset();
  const res = await traiter(event, { maintenant: () => T, lireActivite: async () => [activite()], odoo: async () => { throw new Error("ventes indisponibles"); } });
  assert.equal(res.statusCode, 200); const body = JSON.parse(res.body);
  assert.equal(body.segments.source, "odoo"); assert.equal(body.ruptures.source, "site");
});
await test("modes admin : 1000 segments, deux lectures de ruptures parallèles, ordre et jointure complète", async () => {
  reset(); groupesRuptures = { "neq.rupture": [{ cip: "1234567", level: "critical", days_before_rupture: 2 }],
    "eq.rupture": [{ cip: "7654321", level: "rupture", days_before_rupture: 0 }] };
  await traiter({ ...event, httpMethod: "GET", queryStringParameters: { mode: "segments" } });
  const res = await traiter({ ...event, httpMethod: "GET", queryStringParameters: { mode: "ruptures" } });
  assert.equal(res.statusCode, 200); assert.equal(lecturesPic, 2);
  assert.deepEqual(JSON.parse(res.body).predictions.map(p => [p.cip, p.odoo_tmpl_id]), [["1234567", 123], ["7654321", 123]]);
  const seg = appels.find(a => a.u.pathname.endsWith("/ec_pharmacy_segments")); assert.equal(seg.u.searchParams.get("limit"), "1000");
  const rupt = appels.filter(a => a.u.pathname.endsWith("/ec_rupture_predictions"));
  assert.deepEqual(rupt.map(a => [a.u.searchParams.get("level"), a.u.searchParams.get("order"), a.u.searchParams.get("limit")]),
    [["neq.rupture", "days_before_rupture.asc,velocity.desc", "50"], ["eq.rupture", "velocity.desc", "50"]]);
  const jointure = appels.find(a => a.u.pathname.endsWith("/odoo_catalog"));
  assert.equal(jointure.u.searchParams.get("cip"), 'in.("1234567","7654321")');
});
for (const groupe of ["eq.rupture", "neq.rupture"]) for (const type of ["statut", "reseau", "json", "corps"]) {
  await test(`ruptures : échec ${type} de ${groupe}, autre groupe conservé`, async () => {
    reset(); groupesRuptures = { "neq.rupture": [{ cip: "1234567" }], "eq.rupture": [{ cip: "7654321" }] }; panneGroupe = { groupe, type };
    const res = await traiter({ ...event, httpMethod: "GET", queryStringParameters: { mode: "ruptures" } });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(JSON.parse(res.body).predictions.map(p => p.cip), [groupe === "eq.rupture" ? "1234567" : "7654321"]);
  });
}
await test("Odoo sans réponse : attente bornée et repli site 200", async () => {
  reset(); const debut = Date.now();
  const sansReponse = () => new Promise(() => {});
  const res = await traiter(event, { lireActivite: sansReponse, lireVentes: sansReponse });
  assert.equal(res.statusCode, 200); const body = JSON.parse(res.body);
  assert.equal(body.segments.source, "site"); assert.equal(body.ruptures.source, "site");
  const duree = Date.now() - debut; assert(duree >= 6400 && duree < 8000);
});
console.log(`${ok} OK, ${ko} échec(s)`);
process.exitCode = ko ? 1 : 0;
