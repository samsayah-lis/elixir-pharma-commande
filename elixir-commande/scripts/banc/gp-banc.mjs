// Exemple fictif, en mémoire. publicOp et summarize réels ; view/saveOrder n'offrent
// pas d'injection de Supabase/Odoo : le repli utilise le même moteur de prix.
// Aucun fetch, aucun e-mail. Les quantités disparaissent au redémarrage du banc.
import { allocateGifts, priceOrder, sumSlots, totalTierFor, parisToday, packIssues } from "../../src/gp-pricing.js";

const ID = "00000000-0000-4000-8000-000000002027", ME = "999999";
const jour = delta => { const d = new Date(`${parisToday()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + delta); return d.toISOString().slice(0, 10); };
const op = { id: ID, name: "Solaires — opération d'exemple", supplier_name: "Laboratoire d'exemple", status: "ouverte",
  start_date: jour(-1), end_date: jour(15), tier_mode: "collectif", fee_pct: 2, rfa_pct: 0, coop_mode: "aucune", coop_amount: 0,
  objective_type: "unites", objective_value: 1500, centralizer_type: "elixir", conditions_text: "EXEMPLE — quantités fictives, aucune commande réelle. Remise sur toutes les références et toutes les livraisons.",
  total_tiers: [[50, 5], [100, 8], [150, 10], [250, 12], [400, 14], [600, 16], [800, 18], [1000, 20], [1500, 25]].map(([min_qty, pct]) => ({ min_qty, pct })),
  delivery_slots: ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin"].map((label, i) => ({ id: `m${i + 1}`, date: `2027-${String(i + 1).padStart(2, "0")}-15`, label })) };
const defaultTotalTiers = op.total_tiers;
const lines = [["Fluide SPF50+ 50 ml", 10], ["Fluide teinté SPF50+ 50 ml", 11],
  ["Crème SPF50+ 50 ml", 12], ["Gel-crème SPF50+ 50 ml", 13], ["Soin SPF50+ 40 ml", 14],
  ["Spray SPF50+ 200 ml", 15], ["Lait SPF50+ 250 ml", 16], ["Stick SPF50+ 9 g", 8]]
  .map(([name, price_gross], i) => ({ id: `gp-banc-${i + 1}`, cip: `340000002027${i}`, name: `Solaire d'exemple — ${name}`, price_gross, discount_mode: "aucune",
    discount_pct: 0, discount_tiers: [], extra_discounts: [], ug_tiers: [], weight: 1, vat_rate: 20, pack_rule: "aucune" }));
const participants = ["exemple-1", "exemple-2", "exemple-3", "exemple-4", ME, "exemple-6"].map((pharmacy_id, i) => ({ pharmacy_id, pharmacy_name: `Pharmacie d'exemple ${i + 1}` }));
let others = 132;
const commandes = new Map();
const photo = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 180"><rect x="20" y="20" width="260" height="140" rx="12" fill="#8cc4ec"/><path d="M150 20v140M20 70h260" stroke="#0f2d3d" stroke-width="12"/><text x="150" y="125" text-anchor="middle" font-size="16" fill="#14232a">Coffret fictif</text></svg>');
const giftsExample = () => ({ min_refs: 5, repeat: false, products: [
  { id: "stick", cip: "0000000000001", name: "Stick fictif", label: "stick", label_plural: "sticks", value: 2, pvp_ttc: 4, vat_rate: 20, image_url: "" },
  { id: "coffret", cip: "0000000000002", name: "Coffret fictif", label: "coffret", label_plural: "coffrets", value: 12, pvp_ttc: 20, vat_rate: 20, image_url: photo }
], tiers: [[50, "stick", 6], [100, "coffret", 6], [200, "coffret", 12], [300, "coffret", 24], [400, "coffret", 48]].map(([min_qty, gift_id, qty]) => ({ min_qty, gift_id, qty })) });
let giftScenario = "sans";

export function reglerGp(params = new URLSearchParams()) {
  if (params.has("cadeaux")) {
    const scenario = params.get("cadeaux");
    const cases = { sans: [132, 0], ouverture: [0, 0], cours: [220, 44], references: [0, 100], petite: [399, 1], maximum: [350, 50], repeat: [400, 50], individuel: [220, 264], clos: [220, 44], "sans-image": [220, 44], "sans-remise": [220, 44] };
    if (!(scenario in cases)) throw new Error(`cadeaux : ${Object.keys(cases).join(", ")}`);
    giftScenario = scenario;
    op.total_tiers = scenario === "sans-remise" ? [] : defaultTotalTiers;
    op.gifts = scenario === "sans" ? {} : giftsExample();
    op.status = scenario === "clos" ? "cloturee" : "ouverte";
    op.tier_mode = scenario === "individuel" ? "individuel" : "collectif";
    if (scenario === "repeat") op.gifts.repeat = true;
    if (scenario === "sans-image") op.gifts.products.forEach(p => { p.image_url = ""; });
    lines.forEach((l, i) => { l.counts_total = scenario === "sans" || i !== lines.length - 1; });
    const [other, mine] = cases[scenario]; others = other;
    commandes.clear();
    if (mine) {
      const refs = scenario === "references" ? 2 : 5;
      const bySlot = Object.fromEntries(lines.slice(0, refs).map((l, i) => [l.id, { m1: Math.floor(mine / refs) + (i < mine % refs ? 1 : 0) }]));
      for (const key of [ME, "9100", "9101", "9999"]) commandes.set(key, { bySlot: structuredClone(bySlot), order: { status: "confirmee", updated_at: "2027-01-01", confirmed_at: "2027-01-01" } });
    }
  }
  if (params.has("unites")) { const q = Number(params.get("unites")); if (!Number.isInteger(q) || q < 0 || q > 100000) throw new Error("unites : entier de 0 à 100000 requis"); others = q; }
  if (params.has("phase")) { const p = params.get("phase"); if (!["ouverte", "cloturee"].includes(p)) throw new Error("phase : ouverte ou cloturee"); op.status = p; }
  return { exemple: true, unites: others, phase: op.status, cadeaux: giftScenario };
}
function data(bySlot, order) {
  const qty = [], orders = [];
  // Quatre commandes réparties entre références et livraisons, sans dépendance au stock réel.
  for (let i = 0; i < 4; i++) {
    const q = Math.floor(others / 4) + (i < others % 4 ? 1 : 0), pharmacy_id = participants[i].pharmacy_id;
    if (q) orders.push({ pharmacy_id, status: "confirmee" });
    const split = Math.floor(q / 2);
    for (const [j, amount] of [split, q - split].entries()) if (amount) qty.push({ pharmacy_id, line_id: lines[(i * 2 + j) % (op.gifts?.tiers?.length ? lines.length - 1 : lines.length)].id, slot_id: `m${i + 1}`, qty: amount });
  }
  if (order) orders.push({ pharmacy_id: ME, ...order });
  for (const [line_id, slots] of Object.entries(bySlot)) for (const [slot_id, qtyValue] of Object.entries(slots)) qty.push({ pharmacy_id: ME, line_id, slot_id, qty: qtyValue });
  return { op, lines, participants, orders, qty };
}
export async function repondreGp({ fn, methode, corps = {} }) {
  if (!["gp-pharmacy", "gp-admin"].includes(fn)) return null;
  const reply = (statut, corps) => ({ statut, corps, source: "commandes groupées EXEMPLE — mémoire" });
  let b = typeof corps === "string" ? JSON.parse(corps || "{}") : corps || {};
  const admin = fn === "gp-admin";
  if (admin && !["participant_list", "participant_view", "participant_save", "banc_detail"].includes(b.action)) return null;
  if (methode !== "POST") return reply(405, { error: "POST requis" });
  const [{ publicOp }, { summarize, pharmacyKey }] = await Promise.all([import("../../netlify/functions/_gp-view.js"), import("../../netlify/functions/_gp.js")]);
  if (admin && b.action === "banc_detail") {
    const stored = commandes.get(ME) || {};
    const d = data(stored.bySlot || {}, stored.order || null);
    return reply(200, { ...d, summary: summarize(d), products: {}, triggers: [] });
  }
  if (admin && (!/^[1-9]\d*$/.test(String(b.pharmacy_id)) || !Number.isSafeInteger(Number(b.pharmacy_id)))) return reply(400, { error: "Identifiant de fiche pharmacie invalide" });
  const identite = admin ? String(b.pharmacy_id) : ME;
  if (admin) {
    b = { ...b, action: { participant_list: "list", participant_view: "get", participant_save: "save" }[b.action] };
    if (!["9100", "9101", "9999"].includes(identite)) return b.action === "list" ? reply(200, { operations: [] }) : reply(400, { error: "Cette participante ne fait pas partie de l'opération" });
  }
  let { bySlot = {}, order = null } = commandes.get(identite) || {};
  if (b.action === "access") return reply(200, { allowed: true, open_count: op.status === "ouverte" ? 1 : 0 });
  if (b.action === "list") return reply(200, { operations: [{ ...publicOp(op), ...(op.gifts?.tiers?.length ? { gifts_earned: summarize(data(bySlot, order)).gifts.total_qty } : {}), products_count: lines.length,
    ...(op.status === "ouverte" ? { group_units: others + (order?.status === "confirmee" ? Object.values(sumSlots(bySlot)).reduce((a, q) => a + q, 0) : 0) } : {}),
    my_order: order ? { ...order, units: Object.values(sumSlots(bySlot)).reduce((a, q) => a + q, 0) } : null }] });
  if (b.id !== ID) return reply(404, { error: "Opération d'exemple introuvable" });
  let saved = {};
  if (b.action === "save") {
    if (!(admin ? ["ouverte", "cloturee"] : ["ouverte"]).includes(op.status)) return reply(400, { error: "L'opération n'est plus ouverte aux commandes" });
    if ("loaded_updated_at" in b && (b.loaded_updated_at || null) !== (order?.updated_at || null)) return reply(409, { error: "Commande modifiée : rechargez la page.", code: "stale" });
    const next = {}, slots = new Set(["immediat", ...op.delivery_slots.map(s => s.id)]);
    for (const e of b.entries || []) {
      if (!lines.some(l => l.id === e.line_id) || !slots.has(e.slot_id)) return reply(409, { error: "Produit ou livraison retiré : rechargez.", code: "stale" });
      const q = Math.min(100000, Math.max(0, Math.floor(Number(e.qty) || 0)));
      if (q) (next[e.line_id] ||= {})[e.slot_id] = q;
    }
    if (packIssues(lines, next).length) return reply(400, { error: "Colisage non respecté" });
    const total = Object.values(sumSlots(next)).reduce((a, q) => a + q, 0), changed = JSON.stringify(next) !== JSON.stringify(bySlot), now = new Date().toISOString();
    saved = { ok: true, total, changed, cancelled: order?.status === "confirmee" && !total, mail: { sent: false, reason: "Banc d'essai : aucun e-mail envoyé" } };
    order = { status: total ? "confirmee" : "brouillon", updated_at: now, confirmed_at: total ? (changed ? now : order?.confirmed_at || now) : null };
    bySlot = next;
    commandes.set(identite, { bySlot, order });
  } else if (b.action !== "get") return reply(400, { error: "Action inconnue" });
  const d = data(bySlot, order), summary = summarize(d), mine = sumSlots(bySlot);
  const groupOthers = {};
  for (const r of d.qty) if (r.pharmacy_id !== ME) groupOthers[r.line_id] = (groupOthers[r.line_id] || 0) + r.qty;
  const group = Object.fromEntries(lines.map(l => [l.id, (groupOthers[l.id] || 0) + (mine[l.id] || 0)]));
  const giftOthers = {}, myKey = pharmacyKey(op.id, ME);
  for (const r of d.qty) if (r.pharmacy_id !== ME && lines.find(l => l.id === r.line_id)?.counts_total !== false)
    (giftOthers[pharmacyKey(op.id, r.pharmacy_id)] ||= {})[r.line_id] = ((giftOthers[pharmacyKey(op.id, r.pharmacy_id)] || {})[r.line_id] || 0) + r.qty;
  const publicOperation = publicOp(op);
  const giftAllocation = allocateGifts(publicOperation, lines, { ...(op.tier_mode === "individuel" ? {} : giftOthers), [myKey]: mine });
  return reply(200, { ...saved, gift_others: op.tier_mode === "individuel" ? {} : giftOthers, gift_group: giftAllocation.group, my_gift: giftAllocation.byPharmacy[myKey], operation: publicOp(op), lines, products: Object.fromEntries(lines.map(l => [l.cip, { in_stock: true }])),
    participants_count: 6,
    group_others: groupOthers, ug_others: {}, my_key: myKey, others_net: null, coop_excluded: {}, objective_others: others,
    fee_pct: 2, my_order: { ...order, bySlot, freeBySlot: {} }, my_summary: priceOrder(op, lines, mine, group),
    pharmacy: { name: admin ? `Pharmacie d’exemple ${identite}` : "PHARMACIE DU BANC D'ESSAI", email: admin ? null : "pharmacie@banc.local" }, total_tier: totalTierFor(op, others + Object.values(mine).reduce((a, q) => a + q, 0)) });
}
