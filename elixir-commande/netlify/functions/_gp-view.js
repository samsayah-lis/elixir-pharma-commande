import { publicGifts } from "./_gp-gifts.js";
import { operationPhase } from "../../src/gp-display.js";
// ── Commandes groupées : ce qu'une participante voit de l'opération ─────
// Partagé par gp-pharmacy (la pharmacie connectée) et gp-admin (saisie par Elixir pour une
// participante, dont Elixir elle-même pour son stock). Aucune donnée nominative des autres.
import { productInfo, countedQty, aggregate, today, pharmacyKey, slotIds, sbAll, eq, loadOperation } from "./_gp.js";
import { giftEquivalentDisabled, allocateGifts, priceOrder, objectiveContribution, objectiveIsAdditive, objectiveFrom, ugFor, allocateFree, freeBySlot, slotOrder, isElixir, ELIXIR_ID } from "../../src/gp-pricing.js";

export const isOpenNow = (op) => { const t = today(); return op.status === "ouverte" && (!op.start_date || t >= op.start_date) && (!op.end_date || t <= op.end_date); };
// Statut vu par la pharmacie : une opération ouverte dont la date est passée est présentée comme clôturée
export const phase = operationPhase;


// Ce que la pharmacie voit de l'opération (aucune donnée nominative des autres pharmacies)
export const publicOp = (op) => ({ id: op.id, name: op.name, supplier_name: op.supplier_name, status: op.status, phase: phase(op), start_date: op.start_date, end_date: op.end_date,
  gifts: publicGifts(op.gifts), tier_mode: op.tier_mode, total_tiers: op.total_tiers || [], fee_pct: op.fee_pct, objective_type: op.objective_type, objective_value: op.objective_value, delivery_slots: op.delivery_slots,
  rfa_pct: op.rfa_pct, coop_mode: op.coop_mode, coop_amount: op.coop_amount, coop_label: op.coop_label, conditions_text: op.conditions_text,
  centralizer_type: op.centralizer_type, centralizer_name: op.centralizer_name });

export async function view(data, ph) {
  const { op, lines } = data;
  const me = data.participants.find(p => p.pharmacy_id === ph.id);
  const order = data.orders.find(o => o.pharmacy_id === ph.id) || null;
  const bySlot = {};
  const lineIds = new Set(lines.map(l => l.id)), slots = slotIds(op);
  for (const r of data.qty) if (r.pharmacy_id === ph.id && lineIds.has(r.line_id) && slots.has(r.slot_id)) (bySlot[r.line_id] ||= {})[r.slot_id] = r.qty;
  const mine = Object.fromEntries(Object.entries(bySlot).map(([k, sl]) => [k, Object.values(sl).reduce((a, q) => a + q, 0)]));
  // Autres pharmacies (quantités confirmées comptées), sans moi
  const { counted } = countedQty(data);
  const others = aggregate(counted.filter(r => r.pharmacy_id !== ph.id));
  const collectif = op.tier_mode !== "individuel";
  // Elixir (commande pour son stock) : ni frais ni coopération ; ses quantités comptent pour le groupe
  const meElixir = isElixir(ph.id);
  const opMe = meElixir ? { ...op, coop_mode: "aucune" } : op;
  const feePct = meElixir ? 0 : (me?.fee_pct ?? op.fee_pct);
  // Coopération « montant global » réservée aux pharmacies : la base du prorata exclut Elixir
  // (transmis à l'écran uniquement en collectif + coopération « montant global », seul cas où le calcul en direct en a besoin)
  const elixirQty = meElixir ? {} : (others.perPharmacyTotal[ELIXIR_ID] || {});
  const coopExcluded = collectif && op.coop_mode === "total" && Number(op.coop_amount) > 0 ? elixirQty : {};
  // Coopération « montant global » : en collectif l'écran recalcule exactement la base (même prix
  // unitaire pour tous) ; en individuel, le net des autres ne dépend pas de ma saisie.
  let othersNet = null;
  if (!collectif && op.coop_mode === "total") {
    othersNet = 0;
    for (const [pid, qs] of Object.entries(others.perPharmacyTotal)) if (!isElixir(pid)) othersNet += priceOrder({ ...op, coop_mode: "aucune" }, lines, qs, qs).totals.net;
  }
  // Objectif : part des autres quand elle s'additionne ; sinon l'écran calcule sur le total du groupe
  let objectiveOthers = null;
  if (objectiveIsAdditive(op) && objectiveFrom(op, 0)) {
    objectiveOthers = 0;
    for (const qs of Object.values(others.perPharmacyTotal)) objectiveOthers += objectiveContribution(op, lines, qs);
  }
  const group = Object.fromEntries(lines.map(l => [l.id, (others.group[l.id] || 0) + (mine[l.id] || 0)]));
  const noCoop = priceOrder({ ...op, coop_mode: "aucune" }, lines, mine, group, { feePct });
  const groupNet = collectif ? lines.reduce((sum, l) => sum + priceOrder({ ...op, coop_mode: "aucune" }, lines, { [l.id]: Math.max(0, (group[l.id] || 0) - (elixirQty[l.id] || 0)) }, group).totals.net, 0)
    : (othersNet || 0) + noCoop.totals.net;
  // Unités gratuites de la pharmacie (répartition exacte avec les autres, clés anonymes) ;
  // l'écran refait le même calcul en direct à partir de ug_others et my_key.
  const myKey = pharmacyKey(op.id, ph.id), ugOthers = {}, myFree = {};
  for (const l of lines) {
    if (!(l.ug_tiers || []).length) continue;
    const q = mine[l.id] || 0;
    if (!collectif) { myFree[l.id] = ugFor(l, q).free; continue; }
    const byKey = {};
    for (const [pid, qs] of Object.entries(others.perPharmacyTotal)) if ((qs[l.id] || 0) > 0) byKey[pharmacyKey(op.id, pid)] = qs[l.id];
    ugOthers[l.id] = byKey;
    myFree[l.id] = q > 0 ? (allocateFree(op, l, { ...byKey, [myKey]: q })[myKey] || 0) : 0;
  }
  const giftOp = publicOp(opMe);
  if (op.gifts?.tiers?.length && meElixir && giftEquivalentDisabled(op)) giftOp.gift_equivalent_disabled = true;
  const giftOthers = collectif && op.gifts?.tiers?.length ? Object.fromEntries(Object.entries(others.perPharmacyTotal).map(([pid, qs]) =>
    [pharmacyKey(op.id, pid), Object.fromEntries(lines.filter(l => l.counts_total !== false && qs[l.id] > 0).map(l => [l.id, qs[l.id]]))])) : {};
  const gifts = allocateGifts(giftOp, lines, { ...giftOthers, [myKey]: mine });
  const myFreeSlots = Object.fromEntries(Object.entries(myFree).filter(([, f]) => f > 0).map(([lid, f]) => [lid, freeBySlot(f, bySlot[lid] || {}, slotOrder(op))]));
  const summary = priceOrder(opMe, lines, mine, group, { free: myFree, groupNetAfterRfa: groupNet, feePct });
  const products = await productInfo(lines.map(l => l.cip)).catch(() => ({}));
  return {
    operation: giftOp,
    lines: lines.map(l => ({ id: l.id, cip: l.cip, name: l.name, price_gross: l.price_gross, discount_mode: l.discount_mode, discount_pct: l.discount_pct,
      discount_tiers: l.discount_tiers, extra_discounts: l.extra_discounts || [], ug_tiers: l.ug_tiers, counts_total: l.counts_total !== false, weight: l.weight, vat_rate: l.vat_rate, notes: l.notes, pack_size: l.pack_size ?? null, pack_rule: l.pack_rule || "aucune" })),
    products: Object.fromEntries(Object.entries(products).map(([cip, p]) => [cip, { in_stock: !!p.in_stock }])),
    group_others: collectif ? others.group : {},
    ug_others: ugOthers,
    gift_others: giftOthers,
    gift_group: gifts.group,
    my_gift: gifts.byPharmacy[myKey],
    my_key: myKey,
    others_net: othersNet,
    coop_excluded: coopExcluded,   // quantités d'Elixir : hors base de la coopération « montant global »
    objective_others: objectiveOthers,
    participants_count: data.participants.filter(p => !isElixir(p.pharmacy_id)).length,
    fee_pct: feePct,
    my_order: { status: order?.status || null, confirmed_at: order?.confirmed_at || null, email_sent_at: order?.email_sent_at || null, updated_at: order?.updated_at || null, bySlot, freeBySlot: myFreeSlots },
    my_summary: summary,
    pharmacy: { name: ph.name, email: ph.email },
  };
}

const VISIBLE = ["ouverte", "cloturee", "commandee", "terminee"];
export async function myOperations(pharmacyId, statuses) {
  const parts = await sbAll(`gp_participants?pharmacy_id=${eq(pharmacyId)}&select=operation_id`);
  const ids = parts.map(p => p.operation_id).filter(x => /^[0-9a-f-]{36}$/i.test(x));
  if (!ids.length) return [];
  return sbAll(`gp_operations?id=in.(${ids.join(",")})&status=in.(${statuses.join(",")})&order=end_date.asc.nullslast`);
}

export async function participantList(pharmacyId) {
  const ops = await myOperations(pharmacyId, VISIBLE);
  const inOps = `operation_id=in.(${ops.map(o => o.id).join(",")})`;
  const [orders, qty, lines] = ops.length ? await Promise.all([
    sbAll(`gp_orders?pharmacy_id=${eq(pharmacyId)}&${inOps}&select=operation_id,status,confirmed_at`),
    sbAll(`gp_order_lines?pharmacy_id=${eq(pharmacyId)}&${inOps}&qty=gt.0&select=operation_id,line_id,slot_id,qty&order=operation_id.asc,line_id.asc,slot_id.asc`),
    sbAll(`gp_lines?${inOps}&select=id,operation_id&order=id.asc`),
  ]) : [[], [], []];
  const byOp = Object.fromEntries(orders.map(o => [o.operation_id, o]));
  // Liste : unités commandées (produits et dates encore présents) et nombre de produits par opération
  const lineOp = Object.fromEntries(lines.map(l => [l.id, l.operation_id]));
  const slotsOf = Object.fromEntries(ops.map(op => [op.id, slotIds(op)]));
  const units = {}, nProducts = {};
  for (const l of lines) nProducts[l.operation_id] = (nProducts[l.operation_id] || 0) + 1;
  for (const r of qty) if (lineOp[r.line_id] === r.operation_id && slotsOf[r.operation_id]?.has(r.slot_id)) units[r.operation_id] = (units[r.operation_id] || 0) + r.qty;
  const groupUnits = {}, giftTotals = {};
  await Promise.all(ops.filter(op => op.gifts?.tiers?.length || (isOpenNow(op) && op.tier_mode !== "individuel" && op.total_tiers?.length)).map(async op => {
    try {
      const data = await loadOperation(op.id);
      if (!data) throw new Error("Opération introuvable");
      const counted = countedQty(data).counted;
      if (isOpenNow(op) && op.tier_mode !== "individuel" && op.total_tiers?.length) groupUnits[op.id] = counted.reduce((a, r) => a + r.qty, 0);
      if (op.gifts?.tiers?.length) {
        const allocation = allocateGifts(publicOp(op), data.lines, aggregate(counted).perPharmacyTotal);
        giftTotals[op.id] = Object.values(allocation.byPharmacy).reduce((s, p) => s + p.qty, 0);
      }
    } catch (e) { console.error("gp-pharmacy group_units", op.id, e.message); }
  }));
  return { operations: ops.map(op => ({ ...publicOp(op), ...(op.id in giftTotals ? { gifts_earned: giftTotals[op.id] } : {}), ...(op.id in groupUnits ? { group_units: groupUnits[op.id] } : {}), products_count: nProducts[op.id] || 0,
    my_order: byOp[op.id] ? { ...byOp[op.id], units: units[op.id] || 0 } : null })) };
}
