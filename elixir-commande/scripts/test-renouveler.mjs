// Hors ligne, Node seul : données inventées, Odoo et Supabase simulés.
import assert from "node:assert/strict";
process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_KEY = "cle-fictive";
let ok = 0, ko = 0;
async function test(nom, fn) {
  try { await fn(); ok++; console.log(`OK ${nom}`); }
  catch (e) { ko++; console.error(`KO ${nom}`, e); }
}
const J = 86400000, T = new Date("2026-12-01T12:00:00Z");
const ligne = (date, qty = 2, code = "1234567") => ({ product_id: [42, `[${code}] Produit fictif`], product_uom_qty: qty, create_date: date });
let admin = true, appels = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url); appels.push(u);
  assert.equal(u.origin, "https://supabase.test", "aucun réseau réel");
  assert.equal(opts.method || "GET", "GET", "aucune écriture");
  let body;
  if (u.pathname === "/auth/v1/user") body = { id: "compte-fictif", email: "pharmacie@exemple.test", app_metadata: { role: admin ? "admin" : "pharmacie" } };
  else if (u.pathname === "/rest/v1/elixir_pharmacies") body = [{ cip: "2000001" }];
  else if (u.pathname === "/rest/v1/pharmacy_patterns") body = [{ cip: "7654321", confidence: 1, avg_qty: 2, avg_interval_days: 10, last_order_date: new Date(Date.now() - 10 * J).toISOString() }];
  else if (u.pathname === "/rest/v1/elixir_products") body = [{ cip: "7654321", name: "Produit site" }];
  else throw new Error(`Lecture inattendue : ${url}`);
  return new Response(JSON.stringify(body), { status: 200 });
};
const { habitudesDepuisLignes, habitudesOdoo, suggestionsDe, viderCache } = await import("../netlify/functions/_renouveler.js");
const { COMPANY_ID } = await import("../netlify/functions/_odoo-rpc.js");
const { traiter } = await import("../netlify/functions/ml-recommend.js");
await test("même jour additionné, nom extrait, moyenne par jour et dernier instant", () => {
  const lignes = [ligne("2026-11-11 12:00:00", 6), ligne("2026-11-01 10:00:00", 2), ligne("2026-11-01 12:00:00", 4)];
  const copie = structuredClone(lignes);
  assert.deepEqual(habitudesDepuisLignes(lignes, T), [{ cip: "1234567", name: "Produit fictif", avg_qty: 6, avg_interval_days: 10,
    confidence: 0.5, last_order_date: "2026-11-11T12:00:00.000Z", order_count: 2 }]);
  assert.deepEqual(lignes, copie);
});
await test("un seul jour et codes non CIP ignorés", () => {
  assert.deepEqual(habitudesDepuisLignes([ligne("2026-11-01 10:00:00"), ligne("2026-11-01 12:00:00"),
    ...["1234567890123456", "123456", "ABC1234"].flatMap(c => [ligne("2026-11-01 10:00:00", 2, c), ligne("2026-11-11 10:00:00", 2, c)])], T), []);
});
await test("23 h 30 UTC compte le lendemain à Paris", () => {
  assert.deepEqual(habitudesDepuisLignes([ligne("2026-11-01 23:30:00"), ligne("2026-11-02 10:00:00")], T), []);
  const [p] = habitudesDepuisLignes([ligne("2026-11-01 23:30:00"), ligne("2026-11-12 10:00:00")], T);
  assert.equal(p.avg_interval_days, 10);
});
await test("jours calendaires à Paris même au changement d'heure", () => {
  const [p] = habitudesDepuisLignes([ligne("2026-10-24 22:30:00"), ligne("2026-10-25 23:30:00"), ligne("2026-10-26 23:30:00")], T);
  assert.equal(p.order_count, 3); assert.equal(p.avg_interval_days, 1); assert.equal(p.confidence, 1);
});
await test("écarts réguliers ou variables, quantité minimale 1", () => {
  const lignes = [1, 11, 21].map(j => ligne(`2026-11-${String(j).padStart(2, "0")} 12:00:00`, 0.1));
  const [p] = habitudesDepuisLignes(lignes, T); assert.equal(p.confidence, 1); assert.equal(p.avg_qty, 1);
  lignes[2] = ligne("2026-11-30 12:00:00");
  const [q] = habitudesDepuisLignes(lignes, T); assert.equal(q.avg_interval_days, 15); assert.equal(q.confidence, 0.69);
});
const habitude = (cip, extra = {}) => ({ cip, name: "Produit fictif", avg_qty: 2, avg_interval_days: 10, confidence: 0.5, order_count: 2, last_order_date: new Date(+T - 10 * J).toISOString(), ...extra });
await test("suggestions : dues puis confiance, nombre de jours, quantité ; coupe après tri", () => {
  const habitudes = [habitude("recent", { confidence: 1, last_order_date: T.toISOString() }), habitude("faible", { confidence: 0.3 }),
    habitude("base"), habitude("frequent", { order_count: 4 }), habitude("quantite", { order_count: 4, avg_qty: 5 }), habitude("confiant", { confidence: 0.9 })];
  const suggestions = suggestionsDe(habitudes, 3, +T);
  assert.deepEqual(suggestions.map(p => p.cip), ["confiant", "quantite", "frequent"]);
  assert.deepEqual(suggestions[0], { cip: "confiant", name: "Produit fictif", suggested_qty: 2, avg_interval_days: 10, days_since_last: 10, should_reorder: true, confidence: 0.9, order_count: 2 });
  assert.equal(suggestionsDe(habitudes, 20, +T).length, 5);
});
const requete = { event: { headers: {} }, pharmacyCip: "2000001" };
let lectures, identifications, heure;
function depsDe(ctx = { mode: "complet", cip: "2000001", odooId: 321 }, rows = []) {
  viderCache(); lectures = []; identifications = []; heure = +T;
  return { maintenant: () => new Date(heure), identifier: async (...args) => { identifications.push(args); return ctx; },
    odoo: async (...args) => { lectures.push(args); return typeof rows === "function" ? rows(...args) : rows; } };
}
await test("Odoo : domaine, champs, pagination et délai", async () => {
  const deps = depsDe(undefined, (model, method, args, kw) => Array.from({ length: kw.offset === 0 ? 5000 : 1 }, () => ligne(kw.offset ? "2026-11-11 10:00:00" : "2026-11-01 10:00:00")));
  const result = await habitudesOdoo(requete, deps); assert.equal(result.length, 1); assert.equal(lectures.length, 2);
  assert.deepEqual(lectures[0], ["sale.order.line", "search_read", [[["company_id", "=", COMPANY_ID], ["order_partner_id", "child_of", 321],
    ["state", "in", ["sale", "done"]], ["display_type", "=", false], ["product_uom_qty", ">", 0], ["create_date", ">=", new Date(+T - 180 * J).toISOString().slice(0, 19).replace("T", " ")]]],
  { fields: ["product_id", "product_uom_qty", "create_date"], order: "id", limit: 5000, offset: 0, context: { allowed_company_ids: [COMPANY_ID] } }, { timeoutMs: 6000 }]);
  assert.equal(lectures[1][3].offset, 5000); assert.deepEqual(identifications[0][1], {});
});
await test("conseiller seul et admin d'une autre fiche : aucune lecture", async () => {
  let deps = depsDe({ mode: "conseiller_seul", cip: "2000001", odooId: 321 });
  assert.equal(await habitudesOdoo(requete, deps), null); assert.equal(lectures.length, 0);
  deps = depsDe({ mode: "complet", cip: "2000002", odooId: 322 });
  assert.equal(await habitudesOdoo({ ...requete, admin: true, pourOdooId: "322" }, deps), null);
  assert.deepEqual(identifications[0][1], { pour_odoo_id: "322" }); assert.equal(lectures.length, 0);
});
await test("cache : réutilisation, expiration à 30 min, vidage et séparation par CIP", async () => {
  const deps = depsDe(); await habitudesOdoo(requete, deps); await habitudesOdoo(requete, deps);
  assert.equal(lectures.length, 1); assert.equal(identifications.length, 1);
  heure += 30 * 60000; await habitudesOdoo(requete, deps); assert.equal(lectures.length, 2);
  viderCache(); await habitudesOdoo(requete, deps); assert.equal(lectures.length, 3);
  await habitudesOdoo({ ...requete, pharmacyCip: "2000002" }, deps);
  await habitudesOdoo({ ...requete, pharmacyCip: "2000002" }, deps); assert.equal(lectures.length, 5);
});
await test("cache limité à 200 entrées", async () => {
  const deps = depsDe(); let cip;
  deps.identifier = async () => ({ mode: "complet", cip, odooId: 321 });
  for (let i = 0; i < 201; i++) { cip = String(2000000 + i); await habitudesOdoo({ ...requete, pharmacyCip: cip }, deps); }
  cip = "2000000"; await habitudesOdoo({ ...requete, pharmacyCip: cip }, deps); assert.equal(lectures.length, 202);
});
await test("plafond de 20 000 lignes et 400 habitudes les plus fréquentes", async () => {
  const rows = Array.from({ length: 401 }, (_, i) => [ligne("2026-11-01 10:00:00", 2, String(1000000 + i)), ligne("2026-11-11 10:00:00", 2, String(1000000 + i))]).flat();
  rows.push(ligne("2026-11-21 10:00:00", 2, "1000400"));
  const deps = depsDe(undefined, rows); const result = await habitudesOdoo(requete, deps);
  assert.equal(result.length, 400); assert.equal(result[0].cip, "1000400");
  viderCache(); deps.odoo = async (...args) => { lectures.push(args); return Array(5000).fill(ligne("2026-11-01 10:00:00")); };
  lectures = []; await habitudesOdoo(requete, deps); assert.deepEqual(lectures.map(a => a[3].offset), [0, 5000, 10000, 15000]);
});
await test("erreur Odoo remontée et non cachée", async () => {
  const deps = depsDe(); deps.odoo = async () => { throw new Error("panne fictive"); };
  await assert.rejects(habitudesOdoo(requete, deps), /panne fictive/);
  deps.odoo = async () => []; assert.deepEqual(await habitudesOdoo(requete, deps), []);
});
const event = { httpMethod: "GET", headers: { authorization: "Bearer fictif" }, queryStringParameters: { mode: "reorder", pharmacy_cip: "2000001", pour_odoo_id: "321", limit: "10" } };
await test("reorder Odoo et tableau vide : source odoo sans lecture du site", async () => {
  for (const habitudes of [[habitude("1234567")], []]) {
    appels = []; const res = await traiter(event, { habitudesOdoo: async arg => { assert.equal(arg.admin, true); assert.equal(arg.pourOdooId, "321"); return habitudes; } });
    assert.equal(res.statusCode, 200); assert.equal(JSON.parse(res.body).source, "odoo");
    assert(!appels.some(u => u.pathname.includes("pharmacy_patterns")));
  }
});
await test("erreur ou null Odoo : repli site 200", async () => {
  for (const lire of [async () => { throw new Error("panne"); }, async () => null]) {
    const res = await traiter(event, { habitudesOdoo: lire });
    assert.equal(res.statusCode, 200); const body = JSON.parse(res.body); assert.equal(body.source, "site"); assert.equal(body.suggestions[0].cip, "7654321");
  }
});
await test("admin sans identifiant Odoo valide : site sans tentative Odoo", async () => {
  for (const pour_odoo_id of [undefined, "abc", "1234567890"]) {
    let tente = false;
    const res = await traiter({ ...event, queryStringParameters: { ...event.queryStringParameters, pour_odoo_id } }, { habitudesOdoo: async () => { tente = true; return []; } });
    assert.equal(JSON.parse(res.body).source, "site"); assert.equal(tente, false);
  }
});
await test("pharmacie : CIP du jeton et tentative sans identifiant admin", async () => {
  admin = false;
  const res = await traiter({ ...event, queryStringParameters: { mode: "reorder", pharmacy_cip: "autre" } }, { habitudesOdoo: async arg => {
    assert.equal(arg.pharmacyCip, "2000001"); assert.equal(arg.admin, false); return [];
  } });
  assert.equal(JSON.parse(res.body).source, "odoo"); admin = true;
});
await test("délai global de sept secondes : repli site 200", async () => {
  const debut = Date.now(); const res = await traiter(event, { habitudesOdoo: () => new Promise(() => {}) });
  assert.equal(res.statusCode, 200); assert.equal(JSON.parse(res.body).source, "site"); const duree = Date.now() - debut; assert(duree >= 6900 && duree < 8000);
});
console.log(`${ok} OK, ${ko} échec(s)`);
process.exitCode = ko ? 1 : 0;
