// Données fictives uniquement ; tous les appels externes sont simulés.
import assert from "node:assert/strict";
import { giftEquivalent, giftEquivalentPercent, giftBasis, giftGroupBasis, giftFor, allocateGifts, allocateFree, priceOrder, objectiveProgress, firstBilledSlot } from "../src/gp-pricing.js";
process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_KEY = "test";
process.env.ODOO_URL = "https://odoo.test";
process.env.CRON_SECRET = "test-cron";
const { summarize, pharmacyKey } = await import("../netlify/functions/_gp.js");
const { cleanGifts, publicGifts } = await import("../netlify/functions/_gp-gifts.js");
const { view, participantList } = await import("../netlify/functions/_gp-view.js");
const { confirmationEmail } = await import("../netlify/functions/_gp-mail.js");
const { handler: admin, saveOperation } = await import("../netlify/functions/gp-admin.js");
const { handler: trigger } = await import("../netlify/functions/gp-trigger-background.js");
const id = "00000000-0000-4000-8000-000000000001";
const gift = { id: "internal-gift-a", cip: "0000000000001", name: "Coffret fictif", value: 12, pvp_ttc: 15, vat_rate: 20, odoo_product_id: 501, image_url: "" };
const second = { ...gift, id: "internal-gift-b", cip: "0000000000002", odoo_product_id: 502 };
const gifts = { min_refs: 0, repeat: false, products: [gift, second], tiers: [
  { min_qty: 50, gift_id: gift.id, qty: 1 }, { min_qty: 100, gift_id: second.id, qty: 2 },
  { min_qty: 200, gift_id: gift.id, qty: 3 }, { min_qty: 400, gift_id: gift.id, qty: 5 }] };
const op = { id, name: "Opération fictive", status: "cloturee", end_date: "2027-01-01", tier_mode: "collectif", gifts,
  supplier_odoo_id: 800, fee_pct: 0, rfa_pct: 0, coop_mode: "aucune", updated_at: "2027-01-01",
  delivery_slots: [{ id: "suite", date: "2027-02-01" }] };
const lines = [{ id: "00000000-0000-4000-8000-000000000002", cip: "0000000000003", name: "Produit fictif", price_gross: 10, vat_rate: 20, odoo_product_id: 503 },
  { id: "excluded", name: "Produit fictif exclu", counts_total: false, price_gross: 5, weight: 0 }];
const lid = lines[0].id;
// L'équivalent se rapporte à la marchandise reçue, jamais au seul montant payé.
assert.equal(giftEquivalent(12, 3, 324), 10);
assert.equal(giftEquivalentPercent(12, 3, 325), 9);
assert.equal(giftEquivalentPercent(1, 1, 1000), null);
for (const bad of [0, -1, null, undefined, "", "inconnu", NaN, Infinity]) {
  assert.equal(giftEquivalent(bad, 3, 324), null);
  assert.equal(giftEquivalent(12, bad, 324), null);
  assert.equal(giftEquivalent(12, 3, bad), null);
}
const billed = { [lid]: 100, excluded: 2000 };
const basis = giftBasis(op, lines, priceOrder(op, lines, billed, billed).rows, billed);
assert.equal(basis.amount, 1000);
assert.equal(basis.units, 100);
assert.equal(basis.average, 10);
assert.equal(basis.noDiscount, true);
assert.equal(giftBasis(op, lines, [], {}).average, 10);
assert.equal(giftBasis(op, [...lines, { id: "b", price_gross: 20 }], [], {}).average, 15);
assert.equal(giftBasis(op, [...lines, { id: "unknown" }], [], {}).average, null);
assert.equal(giftBasis(op, [], [], {}).average, null);
assert.equal(giftBasis(op, lines, priceOrder(op, [{ ...lines[0], price_gross: null }], billed, billed).rows).amount, null);
assert.equal(giftBasis({ ...op, total_tiers: [{ min_qty: 50, pct: 10 }] }, lines, [], {}).noDiscount, false);
// Commande entière pour la part ; produits éligibles pour le groupe et les seuils.
const fullLines = [{ ...lines[0], price_gross: 10 }, { ...lines[1], price_gross: 20 }];
const fullQty = { [lid]: 60, excluded: 300 };
const fullRows = priceOrder(op, fullLines, fullQty, fullQty).rows;
const fullBasis = giftBasis(op, fullLines, fullRows, fullQty);
assert.equal(fullBasis.orderAmount, 6600);
assert.equal(fullBasis.amount, 600);
assert.equal(giftEquivalentPercent(12, 8, fullBasis.orderAmount), 1);
assert.equal(giftEquivalentPercent(12, 8, fullBasis.amount), 13);
// UG valorisées exactement comme le moteur, y compris sur les produits exclus.
const ugRows = priceOrder(op, fullLines, fullQty, fullQty, { free: { [lid]: 6, excluded: 30 } }).rows;
const ugBasis = giftBasis(op, fullLines, ugRows, fullQty);
assert.equal(ugBasis.orderAmount, 7260);
assert.equal(ugBasis.amount, 660);
assert.equal(ugBasis.average, 11);
for (const coop_mode of ["total", "par_pharmacie"]) {
  const blocked = giftBasis({ ...op, coop_mode, coop_amount: 1 }, fullLines, fullRows, fullQty);
  assert.equal(blocked.amount, null);
  assert.equal(blocked.orderAmount, null);
  assert.equal(blocked.average, null);
  assert.equal(blocked.noDiscount, false);
}
// La note dépend de la configuration, pas du palier actuellement atteint.
for (const patch of [
  { discount_mode: "unitaire", discount_pct: 10 },
  { discount_mode: "paliers", discount_tiers: [{ min_qty: 400, pct: 10 }] },
  { extra_discounts: [{ mode: "paliers", tiers: [{ min_qty: 400, pct: 10 }] }] },
  { extra_discounts: [{ mode: "unitaire", pct: 5 }] },
]) assert.equal(giftBasis(op, [fullLines[0], { ...fullLines[1], ...patch }], fullRows, fullQty).noDiscount, false);
assert.equal(giftBasis({ ...op, rfa_pct: 1 }, fullLines, fullRows, fullQty).noDiscount, false);
assert.equal(giftEquivalentPercent(19, 10, 100 * 17.10), 10);
assert.equal(giftEquivalentPercent(1, 1, 100 / (1 - 5e-10) - 1), 1);
assert.equal(giftEquivalentPercent(1, 1, 100 / (1 - 2e-9) - 1), null);
const calc = (q, operation = op, qs = {}) => giftFor(operation, lines, { [lid]: q, ...qs });
for (const [i, t] of gifts.tiers.entries()) {
  assert.equal(calc(t.min_qty - 1).qty, i ? gifts.tiers[i - 1].qty : 0);
  assert.equal(calc(t.min_qty).qty, t.qty);
  assert.equal(calc(t.min_qty).gift.id, t.gift_id);
}
assert.equal(calc(100).qty, 2, "palier remplace, aucun cumul");
assert.equal(calc(100).gift.id, second.id);
assert.equal(calc(49).missing, 1);
assert.equal(calc(400).next, null);
assert.equal(calc(1000).qty, 5);
const repeat = { ...op, gifts: { ...gifts, repeat: true } };
assert.equal(calc(850, repeat).qty, 11);
assert.equal(calc(900, repeat).qty, 11, "plus haut palier du même article dans le reste");
assert.deepEqual(calc(900, repeat).next, { min_qty: 1000, gift_id: gift.id, qty: 13 });
assert.equal(calc(1000, repeat).qty, 13);
const packs = { ...op, gifts: { ...gifts, repeat: true, tiers: [
  { min_qty: 50, gift_id: second.id, qty: 6 }, { min_qty: 100, gift_id: gift.id, qty: 6 },
  { min_qty: 200, gift_id: second.id, qty: 12 }, { min_qty: 400, gift_id: gift.id, qty: 48 }] } };
assert.deepEqual(calc(400, packs).next, { min_qty: 500, gift_id: gift.id, qty: 54 });
assert.equal(calc(499, packs).missing, 1);
assert.equal(calc(500, packs).qty, 54);
assert.equal(calc(600, packs).qty, 54);
assert.deepEqual(calc(600, packs).next, { min_qty: 800, gift_id: gift.id, qty: 96 });
assert.equal(calc(800, packs).qty, 96);

const refs = calc(100, { ...op, gifts: { ...gifts, min_refs: 2 } }, { excluded: 1000 });
assert.deepEqual([refs.units, refs.refs, refs.qty, refs.missingRefs, refs.tier.min_qty], [100, 1, 0, 1, 100]);
assert.equal(calc(49, op, { excluded: 1000 }).qty, 0);
const withRefs = [...lines, { id: "another" }];
assert.equal(giftFor({ ...op, gifts: { ...gifts, min_refs: 2 } }, withRefs, { [lid]: 49, another: 1 }).qty, 1);
assert.deepEqual(priceOrder(op, lines, { [lid]: 50 }, { [lid]: 50 }), priceOrder({ ...op, gifts: undefined }, lines, { [lid]: 50 }, { [lid]: 50 }));
assert.equal(objectiveProgress({ ...op, objective_type: "unites", objective_value: 100 }, lines, { [lid]: 49, excluded: 51 }).value, 100);
const tiny = allocateGifts(op, lines, { z: { [lid]: 49 }, a: { [lid]: 1 }, zero: {} });
assert.equal(tiny.byPharmacy.a.qty, 0);
assert.equal(tiny.byPharmacy.zero.qty, 0);
assert.equal(tiny.byPharmacy.z.qty, 1);
const individual = allocateGifts({ ...op, tier_mode: "individuel" }, lines, { a: { [lid]: 100 }, b: { [lid]: 50 } });
assert.equal(individual.group, null);
assert.deepEqual(Object.values(individual.byPharmacy).map(p => [p.gift.id, p.qty]), [[second.id, 2], [gift.id, 1]]);
let seed = 109;
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
for (let i = 0; i < 300; i++) {
  const per = Object.fromEntries(Array.from({ length: 1 + Math.floor(random() * 20) }, (_, n) => [`p${n}`, { [lid]: Math.floor(random() * 800), excluded: 9999 }]));
  const a = allocateGifts(i % 2 ? op : repeat, lines, per);
  assert.equal(Object.values(a.byPharmacy).reduce((s, p) => s + p.qty, 0), a.group.qty);
  assert.deepEqual(allocateGifts(i % 2 ? op : repeat, lines, Object.fromEntries(Object.entries(per).reverse())), a);
}
for (const change of [ { min_refs: -1 }, { min_refs: 1.5 }, { repeat: "false" }, { tiers: [{ min_qty: 0, gift_id: gift.id, qty: 1 }] },
  { tiers: [{ min_qty: 50.5, gift_id: gift.id, qty: 1 }] }, { tiers: [gifts.tiers[1], gifts.tiers[0]] },
  { tiers: [gifts.tiers[0], gifts.tiers[0]] }, { tiers: [{ ...gifts.tiers[0], qty: 0 }] },
  { tiers: [{ ...gifts.tiers[0], qty: 1.5 }] }, { tiers: [{ ...gifts.tiers[0], gift_id: "missing" }] },
  ...[{ value: -1 }, { pvp_ttc: -1 }, { value: "abc" }, { image_url: "http://example.test/a" }].map(p => ({ products: [{ ...gift, ...p }, second] })) ])
  assert.throws(() => cleanGifts({ ...gifts, ...change }), /Cadeaux/);
assert.deepEqual(cleanGifts(gifts), gifts);
assert.equal(cleanGifts({ ...gifts, products: [{ ...gift, label: "coffret", label_plural: "coffrets" }, second] }).products[0].label_plural, "coffrets");
assert.deepEqual(cleanGifts({}), {});
assert.deepEqual(cleanGifts({ min_refs: 0, repeat: false, products: [], tiers: [] }), {});
assert.equal(allocateGifts({ ...op, tier_mode: "individuel", gifts: { ...gifts, min_refs: 2 } }, lines, { a: { [lid]: 100, excluded: 999 } }).byPharmacy.a.qty, 0);
assert.equal(allocateGifts({ ...op, gifts: { ...gifts, min_refs: 2 } }, lines, { a: { [lid]: 100 }, b: { [lid]: 100 } }).group.qty, 0, "référence commune comptée une seule fois");
assert.equal(firstBilledSlot({ delivery_slots: [{ id: "late", date: "2027-03-01" }, { id: "early", date: "2027-02-01" }] }, { a: { late: 1, early: 1 } }), "early");
const publicConfig = publicGifts(gifts);
assert.equal(JSON.stringify(publicConfig).includes("internal-gift"), false);
assert.equal(JSON.stringify(publicConfig).includes("odoo_product_id"), false);

const data = { op: structuredClone(op), lines: [{ ...lines[0], operation_id: id }],
  participants: ["9100", "9200", "elixir"].map(pharmacy_id => ({ operation_id: id, pharmacy_id, pharmacy_name: "Participante fictive" })),
  orders: ["9100", "9200", "elixir"].map(pharmacy_id => ({ operation_id: id, pharmacy_id, status: "confirmee" })),
  qty: [ ["9100", "immediat", 25], ["9100", "suite", 25], ["9200", "suite", 50], ["elixir", "immediat", 100] ]
    .map(([pharmacy_id, slot_id, qty]) => ({ operation_id: id, pharmacy_id, line_id: lid, slot_id, qty })) };
let tables, saleOrders, purchaseOrders, writes, missingColumn, fixes, failTriggerPatch, resolves;
const reset = () => {
  tables = { gp_operations: [structuredClone(data.op)], gp_lines: structuredClone(data.lines), gp_participants: structuredClone(data.participants),
    gp_orders: structuredClone(data.orders), gp_order_lines: structuredClone(data.qty), gp_triggers: [], kv_store: [], odoo_catalog: [] };
  saleOrders = []; purchaseOrders = []; writes = []; missingColumn = null; fixes = []; failTriggerPatch = false; resolves = 0;
};
reset();
const response = value => new Response(JSON.stringify(value));
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, options = {}) => {
  const u = new URL(input), method = options.method || "GET";
  if (u.pathname === "/auth/v1/user") return response({ id: "test", email: "admin@test.invalid", app_metadata: { role: "admin" } });
  if (u.hostname === "odoo.test" && u.pathname === "/jsonrpc") {
    const { params } = JSON.parse(options.body);
    if (params.service === "common") return response({ result: 1 });
    const [, , , model, action, args] = params.args;
    let result;
    if (model === "product.product" && action === "search_read") { resolves++; result = [{ id: 501, default_code: gift.cip, name: gift.name, taxes_id: [1] }]; }
    else if (model === "account.tax") result = [{ id: 1, amount: 20, amount_type: "percent", type_tax_use: "sale", company_id: [2, "Société fictive"] }];
    else if (model === "product.product" && action === "read") result = args[0].map(id => ({ id, uom_id: [1, "Unité"] }));
    else if (["sale.order", "purchase.order"].includes(model)) {
      const orders = model === "sale.order" ? saleOrders : purchaseOrders;
      if (action === "create") { const order = { ...structuredClone(args[0]), id: orders.length + 100, name: "Document fictif", amount_untaxed: 0 }; orders.push(order); result = order.id; }
      if (action === "read") result = orders.filter(o => args[0].includes(o.id));
      if (action === "search_read") result = orders.filter(o => args[0].every(([k, operator, v]) => operator === "=" ? o[k] === v : operator === "ilike" ? o[k]?.includes(v) : true));
      if (action === "write") { fixes.push(args[1]); result = true; }
    } else if (model === "sale.order.line") {
      const order = saleOrders.find(o => o.id === args[0][0][2]);
      // Simule Odoo qui écrase les prix : le garde-fou doit aussi corriger le cadeau.
      result = order.order_line.map(([, , l], i) => ({ id: i + 1, price_unit: l.price_unit + 1, discount: 0 }));
    }
    assert.notEqual(result, undefined, `RPC inattendu : ${model}.${action}`);
    return response({ result });
  }
  assert.equal(u.hostname, "supabase.test", "aucun réseau réel");
  const table = u.pathname.split("/").at(-1);
  assert.ok(table in tables, `table inattendue : ${table}`);
  const body = options.body ? JSON.parse(options.body) : null;
  if (method === "GET" && missingColumn && u.searchParams.get("select")?.split(",").includes(missingColumn))
    return new Response(JSON.stringify({ message: `column ${missingColumn} missing from schema cache` }), { status: 400 });
  let selected = tables[table].filter(r => [...u.searchParams].every(([k, v]) => {
    if (v.startsWith("eq.")) return String(r[k]) === v.slice(3);
    if (v === "is.null") return r[k] == null;
    if (v === "gt.0") return r[k] > 0;
    if (v.startsWith("in.(")) return v.slice(4, -1).split(",").includes(String(r[k]));
    return true;
  }));
  if (method !== "GET") writes.push({ table, method, body: structuredClone(body) });
  if (method === "PATCH") {
    if (table === "gp_triggers" && failTriggerPatch) { failTriggerPatch = false; return new Response("simulated interruption", { status: 500 }); }
    selected.forEach(r => Object.assign(r, body));
  }
  if (method === "DELETE") tables[table] = tables[table].filter(r => !selected.includes(r));
  if (method === "POST") {
    const keys = (u.searchParams.get("on_conflict") || "id").split(",");
    selected = [];
    for (const row of Array.isArray(body) ? body : [body]) {
      const old = tables[table].find(r => keys.every(k => r[k] === row[k]));
      if (old && options.headers.Prefer?.includes("ignore-duplicates")) continue;
      if (old) { Object.assign(old, row); selected.push(old); }
      else { tables[table].push(row); selected.push(row); }
    }
  }
  const select = u.searchParams.get("select");
  if (select) selected = selected.map(r => Object.fromEntries(select.split(",").filter(k => k in r).map(k => [k, r[k]])));
  return response(selected);
};
const callAdmin = body => admin({ httpMethod: "POST", headers: { authorization: "Bearer test-admin" }, body: JSON.stringify(body) });
const runTrigger = async slot_id => {
  await trigger({ headers: { "x-cron-secret": "test-cron" }, body: JSON.stringify({ id, slot_id }) });
  return JSON.parse(tables.kv_store.find(r => r.key === `gp_trigger:${id}:${slot_id}`).value);
};
try {
  const summary = summarize(data);
  assert.equal(summary.gifts.total_qty, 3);
  assert.equal(summary.gifts.group.tier.min_qty, 200);
  assert.equal(summary.pharmacies.find(p => p.id === "elixir").gift.qty, 1);
  for (const p of data.participants) {
    const v = await view(data, { id: p.pharmacy_id });
    const mine = summary.perPharmacyTotal[p.pharmacy_id];
    const live = allocateGifts(v.operation, v.lines, { ...v.gift_others, [v.my_key]: mine });
    assert.deepEqual(v.my_gift, live.byPharmacy[v.my_key]);
    assert.equal(v.my_gift.qty, summary.pharmacies.find(x => x.id === p.pharmacy_id).gift.qty);
    assert.equal(v.my_key, pharmacyKey(id, p.pharmacy_id));
    assert.equal(JSON.stringify(v.gift_others).includes("pharmacy"), false);
    assert.equal(JSON.stringify([v.operation.gifts, v.my_gift, v.gift_group]).includes("odoo_product_id"), false);
  }
  // Même net et même équivalent côté serveur et à la saisie, coopération comprise.
  for (const tier_mode of ["collectif", "individuel"]) for (const coop_mode of ["aucune", "total", "par_pharmacie"]) {
    const fixture = { ...data, op: { ...op, tier_mode, coop_mode, coop_amount: 750, rfa_pct: 5, fee_pct: 9,
      total_tiers: [{ min_qty: 200, pct: 10 }] }, lines: lines.map(l => ({ ...l, ug_tiers: [{ min_qty: 50, free_qty: 5 }] })),
      qty: [...data.qty, { operation_id: id, pharmacy_id: "9100", line_id: "excluded", slot_id: "immediat", qty: 100 }] };
    const server = summarize(fixture);
    for (const p of fixture.participants) {
      const v = await view(fixture, { id: p.pharmacy_id });
      const mine = server.perPharmacyTotal[p.pharmacy_id];
      const group = Object.fromEntries(lines.map(l => [l.id, (v.group_others[l.id] || 0) + (mine[l.id] || 0)]));
      const noCoop = q => priceOrder({ ...v.operation, coop_mode: "aucune" }, v.lines, q, group).totals.net;
      const groupNet = tier_mode === "collectif" ? lines.reduce((s, l) => s + noCoop({ [l.id]: Math.max(0, (group[l.id] || 0) - (v.coop_excluded[l.id] || 0)) }), 0) : (v.others_net || 0) + noCoop(mine);
      const free = Object.fromEntries(v.lines.map(l => [l.id, allocateFree(v.operation, l, { ...v.ug_others[l.id], [v.my_key]: mine[l.id] || 0 })[v.my_key]]));
      const liveRows = priceOrder(v.operation, v.lines, mine, group, { free, groupNetAfterRfa: groupNet }).rows;
      const own = giftBasis(v.operation, v.lines, liveRows, group);
      const saved = server.pharmacies.find(x => x.id === p.pharmacy_id);
      assert.deepEqual(Object.keys(v).filter(k => k.startsWith("gift_")), ["gift_others", "gift_group"]);
      if (coop_mode !== "aucune") {
        assert.equal(own.orderAmount, null);
        assert.equal(saved.gift_equivalent, null);
      } else assert.equal(own.orderAmount, saved.gift_basis.orderAmount);
      assert.equal(giftEquivalentPercent(v.my_gift.gift?.value, v.my_gift.qty, own.orderAmount), saved.gift_equivalent);
      if (tier_mode === "collectif") {
        const live = giftGroupBasis(v.operation, v.lines, group);
        assert.equal(live.amount, server.gifts.basis.amount);
        assert.equal(live.average, server.gifts.basis.average);
      }
    }
  }
  const fullFixture = { ...data, op: { ...op, gifts: { ...gifts, tiers: [{ min_qty: 50, gift_id: gift.id, qty: 8 }] } },
    lines: fullLines, participants: data.participants.slice(0, 1), orders: data.orders.slice(0, 1),
    qty: Object.entries(fullQty).map(([line_id, qty]) => ({ pharmacy_id: "9100", line_id, slot_id: "immediat", qty })) };
  const fullServer = summarize(fullFixture);
  assert.equal(fullServer.pharmacies[0].gift_equivalent, 1);
  const fullView = await view(fullFixture, { id: "9100" });
  assert.equal(giftEquivalentPercent(fullView.my_gift.gift.value, fullView.my_gift.qty,
    giftBasis(fullView.operation, fullView.lines, fullView.my_summary.rows, fullQty).orderAmount), 1);
  const ownData = { ...data, op: { ...op, tier_mode: "individuel" } };
  const ownSummary = summarize(ownData);
  for (const p of ownData.participants) {
    const v = await view(ownData, { id: p.pharmacy_id });
    assert.equal(v.my_gift.qty, ownSummary.pharmacies.find(x => x.id === p.pharmacy_id).gift.qty);
    assert.deepEqual(v.gift_others, {});
  }
  const tied = { ...data, qty: data.qty.map(r => ({ ...r, qty: 25 })) };
  const ts = summarize(tied);
  for (const p of tied.participants) assert.equal((await view(tied, { id: p.pharmacy_id })).my_gift.qty, ts.pharmacies.find(x => x.id === p.pharmacy_id).gift.qty);
  const unconfirmed = { ...data, orders: data.orders.filter(o => o.pharmacy_id !== "elixir") };
  assert.equal(summarize(unconfirmed).gifts.total_qty, 2);
  assert.equal((await participantList("9100")).operations[0].gifts_earned, 3);
  const mailArgs = { op, summary: priceOrder(op, data.lines, { [lid]: 25 }, { [lid]: 200 }), bySlot: {}, stockByLine: {}, giftShare: { gift: { ...gift, name: "Coffret <fictif> &" }, qty: 1 } };
  assert.match(confirmationEmail(mailArgs).html, /À ce stade, votre part : 1 × Coffret &lt;fictif&gt; &amp; offert\(s\)/);
  assert.match(confirmationEmail(mailArgs).html, /soit l’équivalent d’environ 4 % de remise/);
  assert.doesNotMatch(confirmationEmail({ ...mailArgs, giftShare: { gift: { ...gift, value: 0 }, qty: 1 } }).html, /équivalent/);
  assert.match(confirmationEmail(mailArgs).html, /Cette part peut encore évoluer jusqu'à la commande au laboratoire/);
  assert.doesNotMatch(confirmationEmail(mailArgs).html, /Part provisoire jusqu'à la clôture/);
  assert.doesNotMatch(confirmationEmail({ ...mailArgs, giftShare: { gift, qty: 0 } }).html, /votre part/);
  const fullMail = { ...mailArgs, summary: { rows: fullRows, totals: priceOrder(op, fullLines, fullQty, fullQty).totals }, giftShare: { gift, qty: 8 } };
  assert.match(confirmationEmail(fullMail).html, /environ 1 % de remise/);
  for (const coop_mode of ["total", "par_pharmacie"]) assert.doesNotMatch(confirmationEmail({ ...fullMail, op: { ...op, coop_mode, coop_amount: 1 } }).html, /équivalent/);
  assert.equal(firstBilledSlot(op, { [lid]: { suite: 50 } }), "suite");
  // Bon : inclut la part d'Elixir, gratuit, première livraison.
  const po = await callAdmin({ action: "po_create", id });
  assert.equal(po.statusCode, 200, po.body);
  const poGift = purchaseOrders[0].order_line.at(-1)[2];
  assert.deepEqual([poGift.product_qty, poGift.price_unit, poGift.discount, poGift.date_planned], [3, 12, 100, "2027-01-01 08:00:00"]);
  assert.match(poGift.name, /\(offert\)$/);
  await callAdmin({ action: "po_create", id });
  assert.equal(purchaseOrders.length, 1);
  // Devis : rejouer le premier, puis servir la participante absente à la deuxième date.
  assert.equal((await runTrigger("immediat")).errors.length, 0);
  assert.equal(saleOrders.length, 1);
  assert.equal(saleOrders[0].partner_id, 9100);
  assert.deepEqual(saleOrders[0].order_line.at(-1)[2], { product_id: 501, name: "[0000000000001] Coffret fictif (offert)", product_uom_qty: 1, price_unit: 12, discount: 100 });
  assert.deepEqual(fixes[0].order_line.at(-1)[2], { price_unit: 12, discount: 100 });
  await runTrigger("immediat");
  assert.equal(saleOrders.length, 1);
  assert.equal((await runTrigger("suite")).errors.length, 0);
  assert.equal(saleOrders.length, 3);
  assert.equal(saleOrders.filter(o => o.partner_id === 9100).flatMap(o => o.order_line).filter(l => l[2].product_id === 501).length, 1);
  assert.equal(saleOrders.find(o => o.partner_id === 9200).order_line.at(-1)[2].discount, 100);
  await runTrigger("suite"); assert.equal(saleOrders.length, 3);
  reset(); failTriggerPatch = true;
  await runTrigger("immediat"); await runTrigger("immediat");
  assert.equal(saleOrders.length, 1, "récupération du devis Odoo après interruption sans doublon");
  reset(); tables.gp_operations[0].gifts.products[0].odoo_product_id = null;
  const missing = await callAdmin({ action: "po_create", id });
  assert.match(JSON.parse(missing.body).error, /sans fiche Odoo/);
  assert.equal(purchaseOrders.length, 0);
  reset(); tables.gp_operations[0].tier_mode = "individuel";
  assert.equal((await callAdmin({ action: "po_create", id })).statusCode, 200);
  assert.deepEqual(purchaseOrders[0].order_line.filter(l => /\(offert\)$/.test(l[2].name)).map(l => [l[2].product_id, l[2].product_qty, l[2].discount]), [[501, 2, 100], [502, 2, 100]]);
  reset(); tables.gp_operations[0].gifts.products[0].value = 0;
  await runTrigger("immediat");
  assert.equal(saleOrders[0].order_line.at(-1)[2].price_unit, 0);
  for (const field of ["odoo_product_id", "vat_rate"]) {
    reset(); tables.gp_operations[0].status = "brouillon"; tables.gp_operations[0].gifts.products[0][field] = null;
    const opened = await callAdmin({ action: "status", id, status: "ouverte" });
    assert.equal(opened.statusCode, 400);
    assert.match(JSON.parse(opened.body).error, /cadeau/);
  }
  const save = (incoming = {}, incomingLines = data.lines) => saveOperation({ operation: { id, name: op.name, ...incoming }, lines: incomingLines }, {});
  reset();
  await assert.rejects(save({}, [{ ...lines[0], counts_total: "false" }]), /counts_total/);
  assert.equal(writes.length, 0);
  for (const doc of ["po_odoo_id", "po_created_at", "trigger"]) {
    reset();
    if (doc === "trigger") tables.gp_triggers.push({ operation_id: id, slot_id: "immediat" }); else tables.gp_operations[0][doc] = doc === "po_odoo_id" ? 100 : "2027-01-01";
    await assert.rejects(save({ gifts: { ...gifts, repeat: true } }), /Impossible de modifier les cadeaux/);
    await assert.rejects(save({}, [{ ...lines[0], counts_total: false }]), /Impossible de modifier les cadeaux/);
    assert.equal(writes.length, 0);
    for (const payload of [
      { operation: { id, name: op.name, tier_mode: "individuel" }, lines: data.lines },
      { operation: { id, name: op.name }, lines: [{ id: lid, cip: "", name: "" }] },
      { operation: { id, name: op.name }, lines: [], loaded_line_ids: [lid], force: true, confirmed_details: "[]" },
      { operation: { id, name: op.name }, lines: data.lines, participants: [{ id: "9100" }], force: true, confirmed_details: "[]" }
    ]) {
      await assert.rejects(saveOperation(payload, {}), /Répartition des cadeaux figée/);
      assert.equal(writes.length, 0);
    }
    await save({ gifts });
  }
  reset(); tables.gp_operations[0].gifts = {}; tables.gp_triggers.push({ operation_id: id, slot_id: "immediat" });
  await save({ tier_mode: "individuel" });
  assert.equal(tables.gp_operations[0].tier_mode, "individuel", "sans cadeau : mode modifiable comme avant");
  await assert.rejects(saveOperation({ operation: { id, name: op.name }, lines: data.lines, participants: [{ id: "9100" }] }, {}), e => e.extra?.code === "confirm");
  reset(); tables.gp_operations[0].status = "brouillon";
  await save({ gifts: { ...gifts, products: [{ ...gift, odoo_product_id: null, vat_rate: null }, second] } });
  assert.ok(resolves > 0);
  assert.equal(tables.gp_operations[0].gifts.products[0].odoo_product_id, 501);
  assert.equal(tables.gp_operations[0].gifts.products[0].vat_rate, 20);
  for (const col of ["gifts", "counts_total"]) {
    reset(); missingColumn = col; tables.gp_operations[0].gifts = {};
    await assert.rejects(col === "gifts" ? save({ gifts }) : save({}, [{ ...lines[0], counts_total: false }]), /gp-migration-5-cadeaux.sql/);
    assert.equal(writes.length, 0, "migration vérifiée avant toute écriture");
  }
  reset(); missingColumn = "gifts"; delete tables.gp_operations[0].gifts;
  await save({ gifts: {} });
  assert.ok(writes.every(w => !JSON.stringify(w.body).includes('"gifts"') && !JSON.stringify(w.body).includes('"counts_total"')));
  reset(); tables.gp_lines[0].counts_total = false;
  await save(); assert.equal(tables.gp_lines[0].counts_total, false, "ancien écran conserve l'exclusion omise");
  await save({ gifts: {} }, [{ ...lines[0], counts_total: true }]);
  assert.deepEqual(tables.gp_operations[0].gifts, {});
  assert.equal(tables.gp_lines[0].counts_total, true);
  console.log("Tests gp-gifts : moteur (300 tirages), confidentialité, validation, migration, gel, bon, devis et rejeux OK.");
} finally { globalThis.fetch = originalFetch; }
