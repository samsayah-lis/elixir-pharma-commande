// Node seul et hors ligne : requêtes interceptées, données fictives.
import assert from "node:assert/strict";
process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_KEY = "cle-fictive";
process.env.ADMIN_EMAIL = "admin@exemple.test";
let ok = 0, ko = 0;
async function test(nom, fn) {
  try { await fn(); ok++; console.log(`OK ${nom}`); }
  catch (e) { ko++; console.error(`KO ${nom}`, e); }
}
const J = 86400000, T = Date.parse("2026-12-01T12:00:00Z"), iso = t => new Date(t).toISOString();
const reponse = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
let appels, commandes, habitudes, total, panne, actifs, pic, plafond, ajout;
function reset(n = 2350) {
  appels = []; total = true; panne = null; habitudes = []; actifs = 0; pic = 0; plafond = 1000; ajout = false;
  commandes = Array.from({ length: n }, (_, i) => ({ pharmacy_cip: "2000001", pharmacy_name: "Officine fictive", total_ht: 12,
    items: [{ cip: "PROD-A", qty: 2 }], date: iso(T - (n - i) * J) }));
}
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url), methode = opts.method || "GET";
  assert.equal(u.origin, "https://supabase.test", "aucun réseau réel");
  appels.push({ u, methode, opts });
  if (u.pathname === "/auth/v1/user") return reponse({ id: "admin-fictif", email: "admin@exemple.test", app_metadata: { role: "admin" } });
  if (u.pathname === "/rest/v1/elixir_orders") {
    assert.equal(u.searchParams.get("select"), "pharmacy_cip,pharmacy_name,total_ht,items,date");
    assert.equal(u.searchParams.get("order"), "date.asc,id.asc");
    const [a, b] = opts.headers.Range.split("-").map(Number);
    assert.equal(b - a, a === 0 ? 999 : plafond - 1);
    assert.equal(opts.headers.Prefer, a === 0 ? "count=exact" : undefined);
    actifs++; pic = Math.max(pic, actifs);
    await new Promise(r => setTimeout(r, a === 1000 ? 5 : 0));
    actifs--;
    if (panne && a === panne.page * 1000) {
      if (panne.reseau) throw new Error("panne simulée");
      return reponse(panne.body ?? [], panne.status ?? 200);
    }
    const nombreAnnonce = commandes.length;
    if (ajout && a === 0) commandes.push({ ...commandes.at(-1), date: iso(T) });
    const rows = commandes.slice(a, Math.min(b + 1, a + plafond));
    return reponse(rows, 206, { "Content-Range": `${a}-${a + rows.length - 1}/${total === true ? nombreAnnonce : total}` });
  }
  if (["POST", "DELETE"].includes(methode)) return reponse({});
  if (u.pathname === "/rest/v1/pharmacy_patterns") {
    assert.equal(u.searchParams.get("confidence"), "gte.0.4");
    return reponse(habitudes.slice(0, Number(u.searchParams.get("limit"))));
  }
  if (["/rest/v1/elixir_products", "/rest/v1/odoo_catalog"].includes(u.pathname)) return reponse([]);
  if (u.pathname === "/rest/v1/product_associations") return reponse([
    { cip_a: "A", cip_b: 'mauvais),x', lift: 2, confidence: 1 }, { cip_a: "A", cip_b: "PROD-B._", lift: 2, confidence: 1 }]);
  throw new Error(`Requête non simulée : ${url}`);
};
const { lireCommandes, calculerHabitudes, aRenouveler, handler, traiter } = await import("../netlify/functions/ml-recommend.js");
const event = { httpMethod: "POST", headers: { authorization: "Bearer jeton-admin" }, body: JSON.stringify({ action: "compute" }) };
const lectures = () => appels.filter(a => a.u.pathname.endsWith("/elixir_orders"));
await test("2 350 commandes : trois pages, total exact et ordre conservé", async () => {
  reset(); assert.deepEqual(await lireCommandes("&date=gte.2000-01-01"), commandes);
  assert.deepEqual(lectures().map(a => a.opts.headers.Range), ["0-999", "1000-1999", "2000-2999"]);
  assert(lectures().every(a => a.u.searchParams.get("date") === "gte.2000-01-01")); assert.equal(pic, 2);
});
await test("plafond serveur de 400 lignes : taille adaptée après la première page", async () => {
  reset(); plafond = 400; assert.deepEqual(await lireCommandes(), commandes);
  assert.deepEqual(lectures().map(a => a.opts.headers.Range), ["0-999", "400-799", "800-1199", "1200-1599", "1600-1999", "2000-2399"]);
});
await test("commande arrivée pendant la lecture : page plus longue que le total annoncé acceptée", async () => {
  reset(2350); ajout = true; const rows = await lireCommandes(); assert.deepEqual(rows, commandes); assert.equal(rows.length, 2351);
  reset(350); ajout = true; assert.deepEqual(await lireCommandes(), commandes);
});
await test("pages parallèles limitées à six", async () => {
  reset(8350); assert.deepEqual(await lireCommandes(), commandes); assert.equal(pic, 6);
});
for (const n of [2350, 2000]) await test(`total illisible, ${n} lignes : arrêt à la page incomplète`, async () => {
  reset(n); total = "*"; assert.deepEqual(await lireCommandes(), commandes); assert.equal(lectures().length, 3); assert.equal(pic, 1);
});
for (const cas of [{ status: 500 }, { body: { error: "pas un tableau" } }, { reseau: true }, { body: [] }]) {
  await test(`page en échec ou incomplète : ${JSON.stringify(cas)}`, async () => {
    reset(); panne = { page: 1, ...cas }; await assert.rejects(lireCommandes());
  });
}
await test("garde-fou de 200 pages", async () => {
  reset(1); total = "200001"; await assert.rejects(lireCommandes()); assert.equal(lectures().length, 1);
});
await test("aucune commande", async () => { reset(0); assert.deepEqual(await lireCommandes(), []); });
const commande = (jour, cip = "2000001") => ({ pharmacy_cip: cip, date: iso(T + jour * J), items: [{ cip: "PROD-A", qty: 4 }] });
await test("une commande : aucune habitude", () => { assert.deepEqual(calculerHabitudes([commande(0)], new Date(T)), []); });
await test("deux commandes : intervalle et confiance 0,5", () => {
  assert.deepEqual(calculerHabitudes([commande(0), commande(20)], new Date(T)), [{ pharmacy_cip: "2000001", cip: "PROD-A", avg_qty: 4,
    avg_interval_days: 20, last_order_date: iso(T + 20 * J), confidence: 0.5, order_count: 2, updated_at: iso(T) }]);
});
await test("trois commandes régulières : confiance élevée et dernière commande prise en compte", () => {
  const [p] = calculerHabitudes([commande(0), commande(20), commande(40)], new Date(T));
  assert.equal(p.confidence, 1); assert.equal(p.order_count, 3); assert.equal(p.last_order_date, iso(T + 40 * J));
});
await test("pharmacies absentes ou CIP 0 ignorés", () => {
  assert.deepEqual(calculerHabitudes([commande(0, "0"), commande(20, "0"), commande(0, null), commande(20, "")]), []);
});
for (const [intervalle, days, due] of [[10, 7, false], [10, 8, true], [10, 45, true], [10, 46, false], [20, 60, true], [20, 61, false],
  [100, 180, true], [100, 181, false], [0, 10, false], [undefined, 10, false]]) {
  await test(`renouvellement : intervalle ${intervalle}, âge ${days}`, () => {
    assert.deepEqual(aRenouveler({ avg_interval_days: intervalle, last_order_date: iso(T - days * J) }, T), { days, due });
  });
}
await test("date absente et jours entiers", () => {
  assert.deepEqual(aRenouveler({ avg_interval_days: 10 }, T), { days: null, due: false });
  assert.deepEqual(aRenouveler({ avg_interval_days: 10, last_order_date: iso(T - 7.9 * J) }, T), { days: 7, due: false });
});
for (const page of [0, 1]) await test(`compute : échec page ${page}, 502 sans aucune écriture`, async () => {
  reset(); panne = { page, status: 503 }; const res = await handler(event);
  assert.equal(res.statusCode, 502);
  assert.deepEqual(JSON.parse(res.body), { error: "Lecture des commandes impossible : rien n'a été recalculé." });
  assert(!appels.some(a => ["POST", "DELETE"].includes(a.methode)));
});
await test("compute : lecture complète unique et métadonnées", async () => {
  reset(); const res = await handler(event), body = JSON.parse(res.body);
  assert.equal(res.statusCode, 200); assert.equal(body.commandes_lues, 2350); assert.equal(body.derniere_commande, commandes.at(-1).date);
  assert.equal(lectures().length, 3);
  assert.deepEqual(Object.keys(body).sort(), ["success", "commandes_lues", "derniere_commande", "associations", "patterns", "ruptures", "segments"].sort());
  const patterns = appels.filter(a => a.u.pathname.endsWith("/pharmacy_patterns") && a.methode === "POST").flatMap(a => JSON.parse(a.opts.body));
  assert.equal(patterns[0].order_count, 2350); assert.equal(patterns[0].last_order_date, commandes.at(-1).date);
});
await test("compute vide : dernière commande null", async () => {
  reset(0); const body = JSON.parse((await handler(event)).body); assert.equal(body.commandes_lues, 0); assert.equal(body.derniere_commande, null);
});
await test("reorder : produit dû après dix habitudes plus confiantes, seuls CIP retenus recherchés", async () => {
  reset(); habitudes = Array.from({ length: 10 }, (_, i) => ({ cip: `PROD-${i}`, confidence: 1, avg_qty: 10 - i, avg_interval_days: 30, last_order_date: iso(Date.now()) }));
  habitudes.push({ cip: "PROD-DU", confidence: 0.5, avg_qty: 2, avg_interval_days: 30, last_order_date: iso(Date.now() - 30 * J) });
  const res = await handler({ ...event, httpMethod: "GET", queryStringParameters: { mode: "reorder", pharmacy_cip: "2000001", limit: "10" } });
  assert.equal(res.statusCode, 200); const { suggestions } = JSON.parse(res.body);
  assert.equal(suggestions.length, 10); assert.equal(suggestions[0].cip, "PROD-DU"); assert.equal(suggestions[0].should_reorder, true);
  assert.deepEqual(suggestions.slice(1).map(s => s.cip), Array.from({ length: 9 }, (_, i) => `PROD-${i}`));
  const produits = appels.find(a => a.u.pathname.endsWith("/elixir_products"));
  assert.equal(produits.u.searchParams.get("cip"), `in.(${suggestions.map(p => `"${p.cip}"`).join(",")})`);
});
await test("filtres CIP protégés dans reorder, recommandations et ruptures", async () => {
  reset(2); habitudes = [{ cip: 'invalide),x', avg_interval_days: 10 }, { cip: "PROD-B._", avg_interval_days: 10 }];
  await handler({ ...event, httpMethod: "GET", queryStringParameters: { mode: "reorder", pharmacy_cip: "2000001" } });
  await handler({ ...event, httpMethod: "GET", queryStringParameters: { cip: "A" } });
  commandes = [1, 0].map(i => ({ ...commande(i), date: iso(Date.now() - i * J), items: [{ cip: 'invalide),x', qty: 2 }, { cip: "PROD-B._", qty: 2 }] }));
  await handler(event);
  const filtres = appels.filter(a => a.u.searchParams.has("cip")).map(a => a.u.searchParams.get("cip"));
  assert.equal(filtres.length, 3); assert(filtres.every(f => f === 'in.("PROD-B._")'));
});
await test("compute : lancement réussi, 202 sans lecture ni écriture de calcul", async () => {
  reset(); const res = await traiter(event, { lancerCalcul: async () => true });
  assert.equal(res.statusCode, 202); const body = JSON.parse(res.body);
  assert.equal(body.lance, true); assert(Number.isFinite(Date.parse(body.depuis)));
  assert.equal(lectures().length, 0); assert(!appels.some(a => a.methode === "POST"));
});
await test("compute : lancement impossible, repli sous verrou partagé", async () => {
  reset(0); let verrou = false;
  const res = await traiter(event, { lancerCalcul: async () => false, avecVerrou: async (fn, duree, cle) => {
    verrou = true; assert.equal(duree, 14 * 60000); assert.equal(cle, "ml:lock"); return { resultat: await fn() };
  } });
  assert.equal(res.statusCode, 200); assert.equal(JSON.parse(res.body).success, true); assert(verrou);
});
await test("compute : verrou occupé, 409", async () => {
  reset(0); const res = await traiter(event, { lancerCalcul: async () => false, avecVerrou: async () => ({ occupe: true }) });
  assert.equal(res.statusCode, 409); assert.deepEqual(JSON.parse(res.body), { error: "Un calcul est déjà en cours." });
});
await test("mode calcul : admin et no-store ; lecture impossible devient null", async () => {
  reset(); const evt = { ...event, httpMethod: "GET", queryStringParameters: { mode: "calcul" } };
  for (const panne of [false, true]) {
    const res = await traiter(evt, { kvGet: async cle => { assert.equal(cle, "ml:calcul"); if (panne) throw new Error("panne"); return { etat: "en_cours" }; } });
    assert.equal(res.statusCode, 200); assert.equal(res.headers["Cache-Control"], "no-store");
    assert.deepEqual(JSON.parse(res.body), { calcul: panne ? null : { etat: "en_cours" } });
  }
  const sansJeton = await traiter({ ...evt, headers: {} }, { kvGet: async () => { throw new Error("ne doit pas être lu"); } });
  assert.equal(sansJeton.statusCode, 403);
  const ancienFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => reponse({ id: "compte-fictif", app_metadata: {} });
    assert.equal((await traiter(evt)).statusCode, 403);
  } finally { globalThis.fetch = ancienFetch; }
});
console.log(`${ok} OK, ${ko} échec(s)`);
process.exitCode = ko ? 1 : 0;
