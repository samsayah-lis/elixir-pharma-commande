// Identités et listes participantes : uniquement des données fictives, aucun réseau.
import assert from "node:assert/strict";
process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_KEY = "test";
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const statuses = ["ouverte", "cloturee", "commandee", "terminee", "brouillon", "annulee"];
const ops = statuses.map((status, i) => ({ id: id(i), name: "Opération fictive", status, tier_mode: "collectif", total_tiers: i ? [] : [{ min_qty: 10, pct: 5 }] }));
const tables = {
  gp_operations: ops,
  gp_participants: ops.map(o => ({ operation_id: o.id, pharmacy_id: "9100", pharmacy_name: "Pharmacie fictive", email: null })),
  gp_lines: ops.map(o => ({ operation_id: o.id, id: `ligne-${o.id}`, name: "Produit fictif", price_gross: 10 })),
  gp_orders: [{ operation_id: id(0), pharmacy_id: "9100", status: "confirmee", confirmed_at: "2027-01-01" }],
  gp_order_lines: [{ operation_id: id(0), pharmacy_id: "9100", line_id: `ligne-${id(0)}`, slot_id: "immediat", qty: 12 }],
  gp_triggers: [],
  gp_access: [{ pharmacy_id: "9100" }],
  elixir_pharmacies: [{ email: "exemple@test.invalid", odoo_id: 9100, name: "Pharmacie fictive" }],
};
let calls = [];
const original = globalThis.fetch;
globalThis.fetch = async (input, options = {}) => {
  const u = new URL(input), method = options.method || "GET";
  calls.push({ path: u.pathname, method });
  assert.equal(method, "GET", "la liste ne doit effectuer aucune écriture");
  if (u.pathname === "/auth/v1/user") return new Response(JSON.stringify({ id: "test", email: "exemple@test.invalid", app_metadata: { role: options.headers.Authorization === "Bearer admin-test" ? "admin" : "pharmacy" } }));
  const table = u.pathname.split("/").at(-1);
  assert.ok(table in tables, `lecture inattendue : ${table}`);
  let rows = tables[table];
  for (const [k, v] of u.searchParams) {
    if (v.startsWith("eq.")) rows = rows.filter(r => String(r[k]) === v.slice(3));
    if (v.startsWith("in.(")) rows = rows.filter(r => v.slice(4, -1).split(",").includes(String(r[k])));
  }
  const select = u.searchParams.get("select");
  if (select && select !== "*") rows = rows.map(r => Object.fromEntries(select.split(",").filter(k => k in r).map(k => [k, r[k]])));
  return new Response(JSON.stringify(rows));
};
try {
  const { handler: admin } = await import("../netlify/functions/gp-admin.js");
  const { handler: pharmacy } = await import("../netlify/functions/gp-pharmacy.js");
  const { publicOp } = await import("../netlify/functions/_gp-view.js");
  const event = (body, token = "admin-test") => ({ httpMethod: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) });
  const list = pharmacy_id => admin(event({ action: "participant_list", pharmacy_id }));
  const result = await list(9100);
  assert.equal(result.statusCode, 200);
  const expected = { operations: ops.slice(0, 4).map((o, i) => ({ ...publicOp(o), ...(i ? {} : { group_units: 12 }), products_count: 1,
    my_order: i ? null : { operation_id: id(0), status: "confirmee", confirmed_at: "2027-01-01", units: 12 } })) };
  assert.deepEqual(JSON.parse(result.body), JSON.parse(JSON.stringify(expected)));
  assert.ok(!calls.some(c => /gp_access|elixir_pharmacies/.test(c.path)), "aucun compte ou accès requis pour la saisie admin");
  assert.deepEqual(JSON.parse((await list(9200)).body), { operations: [] });
  for (const pharmacy_id of [0, -1, 1.5, "elixir", "9100x", null, "", "1e3", Number.MAX_SAFE_INTEGER + 1]) {
    calls = [];
    assert.equal((await list(pharmacy_id)).statusCode, 400);
    assert.ok(!calls.some(c => c.path.includes("/rest/")));
  }
  calls = [];
  assert.equal((await admin(event({ action: "participant_list", pharmacy_id: 9100 }, null))).statusCode, 403);
  assert.equal(calls.length, 0);
  assert.equal((await admin(event({ action: "participant_list", pharmacy_id: 9100 }, "pharmacy-test"))).statusCode, 403);
  const normal = await pharmacy(event({ action: "list", email: "autre@test.invalid", pharmacy_id: 9200 }, "pharmacy-test"));
  assert.equal(normal.statusCode, 200);
  assert.deepEqual(JSON.parse(normal.body), JSON.parse(result.body), "réponse pharmacie inchangée, identité du jeton");
  const detail = await admin(event({ action: "participant_view", id: id(0), pharmacy_id: 9100 }));
  assert.equal(detail.statusCode, 200);
  const detailBody = JSON.parse(detail.body);
  assert.equal(detailBody.ordered_count, 1);
  assert.equal(detailBody.my_summary.totals.units, 12);
  assert.equal(detailBody.pharmacy.email, null);
  assert.ok(detailBody.group_others && detailBody.operation.total_tiers.length);
  const conflict = await admin(event({ action: "participant_save", id: id(0), pharmacy_id: 9100, loaded_updated_at: "ancienne-version", entries: [] }));
  assert.equal(conflict.statusCode, 409);
  assert.equal(JSON.parse(conflict.body).code, "stale");
  assert.equal((await admin(event({ action: "participant_view", id: id(0), pharmacy_id: 9200 }))).statusCode, 400);
  const { repondreGp, reglerGp } = await import("./banc/gp-banc.mjs");
  const banc = async (action, pharmacy_id, rest = {}) => repondreGp({ fn: "gp-admin", methode: "POST", corps: { action, pharmacy_id, ...rest } });
  assert.equal(await repondreGp({ fn: "gp-admin", methode: "GET", corps: {} }), null);
  const b = await banc("participant_list", 9100), op = b.corps.operations[0];
  const v = await banc("participant_view", 9100, { id: op.id });
  assert.ok(v.corps.lines.length && v.corps.ordered_count);
  const saved = await banc("participant_save", 9100, { id: op.id, loaded_updated_at: null, entries: [{ line_id: v.corps.lines[0].id, slot_id: "immediat", qty: 12 }] });
  assert.equal(saved.corps.total, 12);
  assert.equal((await banc("participant_save", 9100, { id: op.id, loaded_updated_at: null, entries: [] })).statut, 409);
  assert.deepEqual((await banc("participant_view", 9101, { id: op.id })).corps.my_order.bySlot, {});
  assert.deepEqual((await banc("participant_list", 9200)).corps.operations, []);
  reglerGp(new URLSearchParams("phase=cloturee"));
  assert.equal((await banc("participant_save", 9101, { id: op.id, entries: [] })).statut, 200);
  const { build } = await import("esbuild");
  const { createRequire } = await import("node:module");
  const { pathToFileURL } = await import("node:url");
  const require = createRequire(import.meta.url);
  const bundled = await build({ entryPoints: [new URL("../src/components/GroupOrders.jsx", import.meta.url).pathname],
    bundle: true, write: false, platform: "node", format: "esm", jsx: "automatic", loader: { ".css": "empty" },
    plugins: [{ name: "react-local", setup(b) { b.onResolve({ filter: /^react(\/.*)?$/ }, a => ({ path: pathToFileURL(require.resolve(a.path)).href, external: true })); } }] });
  const { participantRequest } = await import("data:text/javascript;base64," + Buffer.from(bundled.outputFiles[0].text).toString("base64"));
  for (const [action, expected] of [["list", "participant_list"], ["get", "participant_view"], ["save", "participant_save"]]) {
    const body = { action, id: "selection", entries: [], loaded_updated_at: "version" };
    assert.deepEqual(participantRequest(body, undefined, 9100), { ...body, action: expected, pharmacy_id: 9100 });
    assert.equal(participantRequest(body, "admin-operation", "elixir").id, "admin-operation");
  }
  console.log("Tests gp-participant : listes, identité, lecture seule et banc OK.");
} finally { globalThis.fetch = original; }

process.exit(0);
