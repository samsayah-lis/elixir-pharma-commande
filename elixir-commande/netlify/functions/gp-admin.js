// ── Commandes groupées : administration ─────────────────────────────────
// GET  ?action=list | get&id= | access | pharmacies&q= | suppliers&q= | trigger_status&id=&slot_id=
// POST { action: save | delete | status | access_add | access_remove | lookup | participant_list | participant_view | participant_save | order_save | po_create | trigger }
import crypto from "node:crypto";
import { cleanGifts, usedGiftProducts } from "./_gp-gifts.js";
import { verifyAdmin } from "./auth.js";
import { getCors } from "./cors.js";
import { json, sb, sbAll, inList, eq, odoo, productInfo, loadOperation, summarize, saveOrder, refreshOrderStatus, today, fail, COMPANY_ID } from "./_gp.js";
import { firstBilledSlot, priceLine, odooLine, packIssues, PACK_RULES, isElixir, ELIXIR_ID, ELIXIR_NAME, IMMEDIATE_SLOT } from "../../src/gp-pricing.js";
import { view as participantView, participantList } from "./_gp-view.js";
import { sendMail, confirmationEmail, cancellationEmail, ADMIN_MAIL } from "./_gp-mail.js";
import { kvGet, kvSet } from "./_kv.js";
import { medipimProduct } from "./_medipim.js";

// Le statut ne change que par l'action « status » (ou la création du bon labo), jamais par « save »
const OP_FIELDS = ["gifts", "total_tiers", "name", "supplier_name", "supplier_odoo_id", "start_date", "end_date", "tier_mode", "fee_pct",
  "centralizer_type", "centralizer_id", "centralizer_name", "objective_type", "objective_value", "delivery_slots",
  "rfa_pct", "coop_mode", "coop_amount", "coop_label", "conditions_text", "notes"];
const TRANSITIONS = { brouillon: ["ouverte"], ouverte: ["cloturee", "annulee"], cloturee: ["ouverte", "annulee"], commandee: ["terminee", "annulee"], terminee: [], annulee: [] };
const LOCKED = ["commandee", "terminee", "annulee"];
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k] === "" ? null : o[k]]));
const num = (v, def = 0) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : def; };
const slotOf = (op, slotId) => (op.delivery_slots || []).find(s => s.id === slotId);
const slotLabel = (op, slotId) => slotId === IMMEDIATE_SLOT ? ((op.delivery_slots || []).length ? "livraison immédiate" : "livraison à réception") : (slotOf(op, slotId)?.label || `livraison du ${slotOf(op, slotId)?.date || ""}`);
const lineLabel = (l) => l.cip ? `[${l.cip}] ${l.name}` : l.name;
const newSlotId = () => crypto.randomUUID().slice(0, 8);
// Ligne gp_lines avec toujours les mêmes colonnes (PostgREST refuse un envoi groupé aux clés différentes)
const lineRow = (l, opId, position) => ({
  id: l.id, operation_id: opId, position, cip: l.cip, name: l.name,
  odoo_product_id: l.odoo_product_id || null, price_gross: num(l.price_gross, 0),
  discount_mode: ["aucune", "unitaire", "paliers"].includes(l.discount_mode) ? l.discount_mode : "aucune",
  discount_pct: num(l.discount_pct, 0),
  discount_tiers: (Array.isArray(l.discount_tiers) ? l.discount_tiers : []).map(t => ({ min_qty: num(t.min_qty), pct: num(t.pct) })).filter(t => t.min_qty > 0 && t.pct > 0),
  ug_tiers: (Array.isArray(l.ug_tiers) ? l.ug_tiers : []).map(t => ({ min_qty: num(t.min_qty), free_qty: num(t.free_qty) })).filter(t => t.min_qty > 0 && t.free_qty > 0),
  // remises 2 et 3 : taux fixe ou paliers, en cascade ou additionnelle
  extra_discounts: (Array.isArray(l.extra_discounts) ? l.extra_discounts : []).slice(0, 2).map(d => ({
    mode: ["aucune", "unitaire", "paliers"].includes(d?.mode) ? d.mode : "aucune", pct: num(d?.pct),
    tiers: (Array.isArray(d?.tiers) ? d.tiers : []).map(t => ({ min_qty: num(t.min_qty), pct: num(t.pct) })).filter(t => t.min_qty > 0 && t.pct > 0),
    combine: d?.combine === "additionnelle" ? "additionnelle" : "cascade" })),
  counts_total: l.counts_total !== false,
  weight: num(l.weight, 1) || 1, vat_rate: l.vat_rate == null || l.vat_rate === "" ? null : num(l.vat_rate, null), notes: l.notes || null,
  // colisage : unités par colis (entier ≥ 1) et règle appliquée à chaque livraison
  pack_size: Math.floor(num(l.pack_size, 0)) >= 1 ? Math.floor(num(l.pack_size, 0)) : null,
  pack_rule: PACK_RULES.includes(l.pack_rule) ? l.pack_rule : "aucune",
});

export const handler = async (event) => {
  const cors = getCors(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cors, body: "" };
  const auth = await verifyAdmin(event);
  if (auth.error) return auth.error;
  try {
    if (event.httpMethod === "GET") return json(cors, 200, await get(event.queryStringParameters || {}));
    if (event.httpMethod === "POST") return json(cors, 200, await post(JSON.parse(event.body || "{}"), event));
    return json(cors, 405, { error: "Méthode non autorisée" });
  } catch (e) {
    if (!e.status) console.error("gp-admin", e);
    return json(cors, e.status || 500, { error: e.message || String(e), ...(e.extra || {}) });
  }
};

// ── Livraisons restant à déclencher (pharmacies avec quantités − devis créés) ──
function slotProgress(op, qtyRows, confirmedIds, triggers) {
  const out = {};
  const need = {};
  for (const r of qtyRows) if (r.operation_id === op.id && confirmedIds.has(r.pharmacy_id) && !isElixir(r.pharmacy_id)) (need[r.slot_id] ||= new Set()).add(r.pharmacy_id);   // Elixir : pas de devis
  const done = {};
  for (const t of triggers) if (t.operation_id === op.id && t.odoo_sale_order_id) (done[t.slot_id] ||= new Set()).add(t.pharmacy_id);
  for (const [slot, set] of Object.entries(need)) out[slot] = { pharmacies: set.size, done: [...set].filter(id => done[slot]?.has(id)).length };
  return out;
}

async function get(q) {
  switch (q.action) {
    case "list": {
      const ops = await sbAll("gp_operations?order=created_at.desc");
      const [parts, orders] = await Promise.all([sbAll("gp_participants?select=operation_id,pharmacy_id"), sbAll("gp_orders?status=eq.confirmee&select=operation_id,pharmacy_id")]);
      const active = ops.filter(o => ["cloturee", "commandee"].includes(o.status)).map(o => o.id);
      const [qty, trig] = active.length ? await Promise.all([
        sbAll(`gp_order_lines?operation_id=in.${encodeURIComponent(inList(active))}&qty=gt.0&select=operation_id,pharmacy_id,slot_id`),
        sbAll(`gp_triggers?operation_id=in.${encodeURIComponent(inList(active))}&select=operation_id,slot_id,pharmacy_id,odoo_sale_order_id`),
      ]) : [[], []];
      const limit = new Date(Date.now() + 2 * 86400e3).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
      return { operations: ops.map(op => {
        const pIds = new Set(parts.filter(p => p.operation_id === op.id).map(p => p.pharmacy_id));
        const conf = new Set(orders.filter(o => o.operation_id === op.id && pIds.has(o.pharmacy_id)).map(o => o.pharmacy_id));
        const prog = active.includes(op.id) ? slotProgress(op, qty, conf, trig) : {};
        const pending = (op.delivery_slots || []).filter(s => s.date && s.date <= limit && prog[s.id] && prog[s.id].done < prog[s.id].pharmacies).map(s => s.id);
        if (prog[IMMEDIATE_SLOT] && prog[IMMEDIATE_SLOT].done < prog[IMMEDIATE_SLOT].pharmacies) pending.push(IMMEDIATE_SLOT);
        return { ...op, participants_count: pIds.size, orders_count: conf.size, pending_slots: pending };
      }) };
    }
    case "get": {
      const data = await loadOperation(q.id);
      if (!data) throw fail("Opération introuvable", 404);
      const [products, triggers] = await Promise.all([
        productInfo(data.lines.map(l => l.cip)).catch(e => ({ _error: e.message })),
        sbAll(`gp_triggers?operation_id=eq.${data.op.id}`),
      ]);
      return { ...data, products, triggers, summary: summarize(data) };
    }
    case "access":
      return { access: await sbAll("gp_access?order=pharmacy_name.asc") };
    case "pharmacies": {
      // Comptes pharmacies du site = clients Elixir uniquement (voir pharmacy-sync-now), regroupés par fiche Odoo
      const s = String(q.q || "").trim().replace(/[*,()"\\:]/g, " ").trim();
      if (s.length < 2) return { pharmacies: [] };
      const v = encodeURIComponent(`*${s}*`);
      const rows = await sb(`elixir_pharmacies?or=(name.ilike.${v},ville.ilike.${v},email.ilike.${v},cip.ilike.${v})&odoo_id=not.is.null&select=cip,name,email,ville,odoo_id&order=name.asc&limit=80`);
      const by = new Map();
      for (const r of rows || []) {
        const k = String(r.odoo_id);
        if (!by.has(k)) by.set(k, { id: k, name: r.name, ville: r.ville, cip: r.cip && r.cip !== "0" ? r.cip : "", email: r.email, emails: [] });
        by.get(k).emails.push(r.email);
      }
      return { pharmacies: [...by.values()].slice(0, 30) };
    }
    case "suppliers": {
      const s = String(q.q || "").trim();
      if (s.length < 2) return { suppliers: [] };
      const rows = await odoo("res.partner", "search_read", [[["supplier_rank", ">", 0], ["name", "ilike", s], ["company_id", "in", [false, COMPANY_ID]]]],
        { fields: ["id", "name"], limit: 20, order: "supplier_rank desc" });
      return { suppliers: rows };
    }
    case "products_status": {
      const v = await kvGet(`gp_products:${q.id}`);
      if (!v || typeof v !== "object") return { status: "aucun" };
      if (v.status === "en_cours" && Date.now() - Date.parse(v.heartbeat || v.started_at) > 3 * 60e3) return { ...v, status: "erreur", error: "Création interrompue : réenregistrez l'opération pour reprendre (aucun doublon)" };
      return v;
    }
    case "trigger_status": {
      const v = await kvGet(`gp_trigger:${q.id}:${q.slot_id}`);
      if (!v || typeof v !== "object") return { status: "aucun" };
      // fonction d'arrière-plan tuée ou jamais démarrée : on rend la main (la relance ne crée pas de doublon)
      if (v.status === "en_cours" && Date.now() - Date.parse(v.started_at) > 16 * 60e3) return { ...v, status: "erreur", error: "Création interrompue : relancez (les devis déjà créés ne seront pas dupliqués)" };
      return v;
    }
    default:
      throw fail("Action inconnue");
  }
}

async function post(b, event) {
  switch (b.action) {
    case "save": return saveOperation(b, event);
    case "delete": {
      const [op] = await sb(`gp_operations?id=${eq(b.id)}&select=status`);
      if (!op) throw fail("Opération introuvable", 404);
      if (op.status !== "brouillon") throw fail("Seule une opération en brouillon peut être supprimée ; sinon, annulez-la.");
      await sb(`gp_operations?id=${eq(b.id)}`, { method: "DELETE" });
      return { ok: true };
    }
    case "status": return changeStatus(b.id, b.status);
    case "add_elixir": {
      // « ＋ Elixir commande pour son stock » : inscrite tout de suite (sans toucher au reste de la fiche)
      // pour pouvoir saisir sa commande sans enregistrer d'abord l'opération
      const [op] = await sb(`gp_operations?id=eq.${b.id}&select=id,status&limit=1`);
      if (!op) throw fail("Enregistrez d'abord l'opération", 404);
      if (LOCKED.includes(op.status)) throw fail("Opération commandée, terminée ou annulée : participantes non modifiables");
      await sb("gp_participants?on_conflict=operation_id,pharmacy_id", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal",
        body: { operation_id: op.id, pharmacy_id: ELIXIR_ID, pharmacy_name: ELIXIR_NAME, email: null, pharmacy_cip: null, fee_pct: 0 } });
      return { ok: true };
    }
    case "access_add": {
      const rows = (b.pharmacies || []).filter(p => p.id).map(p => ({ pharmacy_id: String(p.id), pharmacy_name: p.name || null, email: p.email || null, pharmacy_cip: p.cip || null }));
      if (rows.length) await sb("gp_access?on_conflict=pharmacy_id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: rows });
      return { access: await sbAll("gp_access?order=pharmacy_name.asc") };
    }
    case "access_remove":
      await sb(`gp_access?pharmacy_id=${eq(b.id)}`, { method: "DELETE" });
      return { access: await sbAll("gp_access?order=pharmacy_name.asc") };
    case "lookup": {
      // Odoo d'abord ; pour un produit absent d'Odoo, fiche Medipim (nom, TVA, prix, CIP7)
      const products = await productInfo(b.cips || []);
      const missing = [...new Set((b.cips || []).map(x => String(x || "").replace(/\D/g, "")).filter(c => c && !products[c]?.odoo_product_id))].slice(0, 60);
      await Promise.all(missing.map(async c => { const m = await medipimProduct(c).catch(() => null); if (m) products[c] = { ...(products[c] || {}), medipim: m }; }));
      return { products };
    }
    case "participant_list": {
      const id = String(b.pharmacy_id ?? "");
      if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || isElixir(id))
        throw fail("Identifiant de fiche pharmacie invalide : un entier positif hors Elixir est requis.");
      return participantList(id);
    }
    case "participant_view":
    case "participant_save": {
      // Saisie par Elixir pour une participante : Elixir elle-même (stock) ou une pharmacie (téléphone, mail…).
      // Même écran et mêmes contrôles (colisage, verrou de version) que la pharmacie. E-mail de confirmation :
      // à Elixir pour son stock ; à la pharmacie (copie à Elixir) pour une commande saisie à sa place.
      const data = await loadOperation(b.id);
      if (!data) throw fail("Opération introuvable", 404);
      const part = data.participants.find(p => p.pharmacy_id === String(b.pharmacy_id));
      if (!part) throw fail("Cette participante ne fait pas partie de l'opération");
      const ph = { id: part.pharmacy_id, name: part.pharmacy_name, email: part.email };
      if (b.action === "participant_view") return participantView(data, ph);
      if (!["brouillon", "ouverte", "cloturee"].includes(data.op.status) || data.op.po_odoo_id || data.op.po_created_at)
        throw fail("Les commandes ne sont plus modifiables : le bon de commande au laboratoire est créé ou l'opération est terminée");
      // des devis existent : une quantité de plus changerait les paliers et les prix déjà devisés
      if ((await sb(`gp_triggers?operation_id=eq.${data.op.id}&select=slot_id&limit=1`)).length)
        throw fail("Les commandes ne sont plus modifiables : des devis ont déjà été créés dans Odoo");
      const r = await saveOrder({ data, pharmacy: ph, entries: b.entries, source: "formulaire", loadedUpdatedAt: "loaded_updated_at" in b ? b.loaded_updated_at : undefined });
      const fresh = await loadOperation(data.op.id);
      const v = await participantView(fresh, ph);
      const stock = isElixir(ph.id);
      let mail = { sent: false, reason: "aucune modification" };
      if (r.total > 0 && r.changed) {
        const stockByLine = Object.fromEntries(fresh.lines.map(l => [l.id, !!v.products[l.cip]?.in_stock]));
        const m = confirmationEmail({ op: fresh.op, totalTier: summarize(fresh).total_tier, summary: v.my_summary, giftShare: v.my_gift, bySlot: v.my_order.bySlot, freeBySlot: v.my_order.freeBySlot, stockByLine, audience: stock ? "elixir" : "saisie" });
        if (stock) mail = { ...(await sendMail({ to: ADMIN_MAIL, subject: m.subject, html: m.html })), to: ADMIN_MAIL };
        else {
          mail = ph.email ? { ...(await sendMail({ to: ph.email, subject: m.subject, html: m.html })), to: ph.email } : { sent: false, reason: "pas d'adresse e-mail pour cette pharmacie" };
          if (mail.sent) await sb(`gp_orders?operation_id=eq.${data.op.id}&pharmacy_id=${eq(ph.id)}`, { method: "PATCH", body: { email_sent_at: new Date().toISOString() } }).catch(() => {});
          await sendMail({ to: ADMIN_MAIL, subject: `[Commande groupée] ${ph.name} — ${fresh.op.name} (saisie par Elixir)`, html: m.html }).catch(() => {});
        }
      } else if (r.wasConfirmed && r.total === 0) {
        const m = cancellationEmail({ op: fresh.op });
        if (stock) mail = { ...(await sendMail({ to: ADMIN_MAIL, subject: `[Commande groupée] Commande Elixir (stock) annulée — ${fresh.op.name}`, html: `<p>La commande d'Elixir pour son stock dans l'opération <b>${fresh.op.name.replace(/[<>&]/g, "")}</b> est annulée (toutes les quantités retirées).</p>` })), to: ADMIN_MAIL };
        else {
          mail = ph.email ? { ...(await sendMail({ to: ph.email, subject: m.subject, html: m.html })), to: ph.email } : { sent: false, reason: "pas d'adresse e-mail pour cette pharmacie" };
          await sendMail({ to: ADMIN_MAIL, subject: `[Commande groupée] ${ph.name} : commande annulée par Elixir — ${fresh.op.name}`, html: m.html }).catch(() => {});
        }
      }
      return { ok: true, total: r.total, changed: r.changed, cancelled: r.wasConfirmed && r.total === 0, mail, ...v };
    }
    case "order_save": {
      // saisie par Elixir pour le compte d'une pharmacie (commande reçue par téléphone, mail…)
      const data = await loadOperation(b.id);
      if (!data) throw fail("Opération introuvable", 404);
      if (!["ouverte", "cloturee"].includes(data.op.status)) throw fail("Les commandes ne sont plus modifiables à ce stade");
      const part = data.participants.find(p => p.pharmacy_id === String(b.pharmacy_id));
      if (!part) throw fail("Cette pharmacie ne participe pas à l'opération");
      if ((await sb(`gp_triggers?operation_id=eq.${data.op.id}&select=slot_id&limit=1`)).length)
        throw fail("Les commandes ne sont plus modifiables : des devis ont déjà été créés dans Odoo");
      const r = await saveOrder({ data, pharmacy: { id: part.pharmacy_id, name: part.pharmacy_name, email: part.email }, entries: b.entries, source: "formulaire" });
      return { ok: true, ...r };
    }
    case "po_create": return createPurchaseOrder(b.id);
    case "trigger": return startTrigger(b.id, b.slot_id, event);
    default:
      throw fail("Action inconnue");
  }
}

// ── Changement de statut ────────────────────────────────────────────────
async function changeStatus(id, status) {
  const data = await loadOperation(id);
  if (!data) throw fail("Opération introuvable", 404);
  const { op, lines, participants } = data;
  if (!(TRANSITIONS[op.status] || []).includes(status)) throw fail(`Passage de « ${op.status} » à « ${status} » impossible`);
  if (status === "ouverte") {
    const problems = [];
    for (const gift of usedGiftProducts(op)) {
      if (!gift.odoo_product_id) problems.push(`cadeau sans fiche Odoo : ${gift.name} (${gift.cip})`);
      if (gift.vat_rate == null) problems.push(`TVA manquante pour le cadeau : ${gift.name}`);
    }
    if (!lines.length) problems.push("aucun produit");
    if (!participants.length) problems.push("aucune pharmacie participante");
    if (!op.end_date) problems.push("date de fin (clôture) manquante");
    const noPrice = lines.filter(l => !(Number(l.price_gross) > 0)).map(l => l.name);
    if (noPrice.length) problems.push(`prix brut manquant : ${noPrice.slice(0, 5).join(", ")}${noPrice.length > 5 ? "…" : ""}`);
    const noOdoo = lines.filter(l => !l.odoo_product_id).map(l => l.cip);
    if (noOdoo.length) problems.push(`produits sans fiche Odoo (création en cours : patientez, ou réenregistrez pour la relancer) : ${noOdoo.slice(0, 5).join(", ")}${noOdoo.length > 5 ? "…" : ""}`);
    if ((op.delivery_slots || []).some(s => !s.date)) problems.push("une date de livraison n'a pas de date");
    if (op.status === "cloturee") {
      const trig = await sb(`gp_triggers?operation_id=eq.${id}&select=slot_id&limit=1`);
      if (op.po_odoo_id || op.po_created_at || trig.length) problems.push("le bon labo ou des devis ont déjà été créés");
    }
    if (problems.length) throw fail(`Impossible d'ouvrir l'opération : ${problems.join(" ; ")}`);
  }
  const [saved] = await sb(`gp_operations?id=eq.${id}&status=${eq(op.status)}`, { method: "PATCH", prefer: "return=representation",
    body: { status, updated_at: new Date().toISOString() } });
  if (!saved) throw fail("Le statut a été modifié entre-temps : rechargez l'opération", 409, { code: "stale" });
  return { operation: saved };
}

// ── Création / mise à jour d'une opération, de ses produits et participants ──
export async function saveOperation(b, event) {
  const opIn = b.operation || {};
  const isNew = !opIn.id;
  const id = opIn.id || crypto.randomUUID();
  const force = !!b.force;
  const now = new Date().toISOString();
  const cur = isNew ? { op: null, lines: [], qty: [], participants: [], orders: [] } : await loadOperation(id);
  if (!cur) throw fail("Opération introuvable", 404);
  if (!isNew && b.loaded_updated_at && cur.op.updated_at !== b.loaded_updated_at)
    throw fail("Cette opération a été modifiée ailleurs (autre onglet ou autre personne) : rechargez-la avant d'enregistrer.", 409, { code: "stale" });
  const status = cur.op?.status || "brouillon";

  const op = { id, ...pick(opIn, OP_FIELDS), updated_at: now };
  if ("total_tiers" in op) {
    if (!Array.isArray(op.total_tiers)) throw fail("Paliers sur le total : une liste est requise.");
    op.total_tiers = op.total_tiers.map(t => ({ min_qty: Number(t?.min_qty), pct: Number(t?.pct) })).sort((a, b) => a.min_qty - b.min_qty);
    for (const [i, t] of op.total_tiers.entries()) {
      if (!Number.isInteger(t.min_qty) || t.min_qty <= 0 || !(t.pct > 0 && t.pct < 100)) throw fail("Paliers sur le total : seuil entier positif et remise strictement entre 0 et 100 % requis.");
      if (i && t.min_qty === op.total_tiers[i - 1].min_qty) throw fail(`Paliers sur le total : seuil ${t.min_qty} en double.`);
      if (i && t.pct < op.total_tiers[i - 1].pct) throw fail("Paliers sur le total : la remise ne peut pas baisser quand le seuil augmente.");
    }
  }
  if ("gifts" in op) op.gifts = cleanGifts(op.gifts);
  for (const l of b.lines || []) if (l.counts_total !== undefined && typeof l.counts_total !== "boolean")
    throw fail("Cadeaux : counts_total doit être un booléen.");
  const triggers = isNew ? [] : await sb(`gp_triggers?operation_id=eq.${id}&select=slot_id`);
  // Les documents émis gardent leurs prix : seuls les changements réels sont refusés.
  const normalize = tiers => (tiers || []).map(t => ({ min_qty: Number(t.min_qty), pct: Number(t.pct) })).sort((a, b) => a.min_qty - b.min_qty);
  if ("total_tiers" in op && JSON.stringify(normalize(op.total_tiers)) !== JSON.stringify(normalize(cur.op?.total_tiers))
    && (triggers.length || cur.op?.po_odoo_id || cur.op?.po_created_at))
    throw fail("Impossible de modifier les paliers de remise sur le total : des devis ou un bon de commande laboratoire existent déjà. Conservez les paliers enregistrés.");

  if (triggers.length || cur.op?.po_odoo_id || cur.op?.po_created_at) {
    const changedGifts = "gifts" in op && JSON.stringify(op.gifts) !== JSON.stringify(cleanGifts(cur.op?.gifts || {}));
    const changedEligibility = (b.lines || []).some(l => l.counts_total !== undefined
      && (l.counts_total !== false) !== (cur.lines.find(x => x.id === l.id)?.counts_total !== false));
    if (cur.op?.gifts?.tiers?.length) {
      const known = new Set(Array.isArray(b.loaded_line_ids) ? b.loaded_line_ids : cur.lines.map(l => l.id));
      const keptLines = new Set((b.lines || []).filter(l => String(l.cip || "").replace(/\s/g, "") || String(l.name || "").trim()).map(l => l.id));
      const removedLines = new Set(cur.lines.filter(l => known.has(l.id) && !keptLines.has(l.id)).map(l => l.id));
      const keptParts = Array.isArray(b.participants) ? new Set(b.participants.map(p => String(p.id))) : null;
      const removedQuantity = cur.qty.some(r => r.qty > 0 && (removedLines.has(r.line_id) || (keptParts && !keptParts.has(r.pharmacy_id))));
      if (removedQuantity || ("tier_mode" in op && op.tier_mode !== cur.op.tier_mode))
        throw fail("Répartition des cadeaux figée : un bon laboratoire ou des devis existent déjà. Impossible de retirer une participante ou un produit ayant des quantités, ou de changer le mode des paliers.");
    }
    if (changedGifts || changedEligibility) throw fail("Impossible de modifier les cadeaux ou leur éligibilité : des devis ou un bon de commande laboratoire existent déjà.");
  }

  // Opération verrouillée : seules les notes et les conditions restent modifiables
  if (LOCKED.includes(status)) {
    const [saved] = await sb(`gp_operations?id=eq.${id}`, { method: "PATCH", prefer: "return=representation",
      body: { notes: opIn.notes ?? cur.op.notes, conditions_text: opIn.conditions_text ?? cur.op.conditions_text, updated_at: now } });
    return { operation: saved, locked: true };
  }

  // ── Opération ──
  if (!String(op.name || "").trim()) throw fail("Nom de l'opération requis");
  for (const [k, def] of [["fee_pct", 2], ["rfa_pct", 0], ["coop_amount", 0]]) if (k in op) op[k] = op[k] == null ? def : num(op[k], def);
  if ("objective_value" in op) op.objective_value = op.objective_value == null ? null : num(op.objective_value, null);
  const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && !isNaN(Date.parse(d + "T00:00:00Z"));
  for (const k of ["start_date", "end_date"]) if (op[k] != null && !isDate(op[k])) throw fail(`Date invalide : ${op[k]}`);
  if (op.start_date && op.end_date && op.end_date < op.start_date) throw fail("La date de fin est avant la date de début");
  let removedSlots = [];
  if (Array.isArray(op.delivery_slots)) {
    op.delivery_slots = op.delivery_slots.map(s => ({ id: s.id || newSlotId(), date: s.date || null, label: s.label || null }));
    if (op.delivery_slots.some(s => !s.date)) throw fail("Chaque livraison doit avoir une date");
    const bad = op.delivery_slots.filter(s => !isDate(s.date));
    if (bad.length) throw fail(`Date de livraison invalide : ${bad.map(s => s.date).join(", ")}`);
    const keepSlots = new Set(op.delivery_slots.map(s => s.id));
    removedSlots = (cur.op?.delivery_slots || []).filter(s => !keepSlots.has(s.id));
    const trig = removedSlots.filter(s => triggers.some(t => t.slot_id === s.id));
    if (trig.length) throw fail(`Livraison déjà déclenchée, impossible de la supprimer : ${trig.map(s => s.label || s.date).join(", ")}`);
  }

  if (op.gifts?.products?.length) {
    const prior = cur.op?.gifts?.products || [];
    op.gifts.products = op.gifts.products.map(p => {
      const old = prior.find(x => x.id === p.id);
      return old && old.cip !== p.cip ? { ...p, odoo_product_id: null, vat_rate: null } : p;
    });
    const unresolved = op.gifts.products.filter(p => !p.odoo_product_id || p.vat_rate == null);
    const info = unresolved.length ? await productInfo(unresolved.map(p => p.cip)) : {};
    op.gifts.products = op.gifts.products.map(p => ({ ...p,
      odoo_product_id: p.odoo_product_id || info[p.cip]?.odoo_product_id || null,
      vat_rate: p.vat_rate ?? info[p.cip]?.vat_rate ?? null }));
    if (status !== "brouillon") for (const p of usedGiftProducts(op)) {
      if (!p.odoo_product_id || p.vat_rate == null) throw fail(`Cadeau ${p.name} (${p.cip}) : fiche Odoo et TVA requises pour une opération ouverte.`);
    }
  }

  // ── Produits ──
  const byIdCur = new Map(cur.lines.map(l => [l.id, l]));
  let lines = (b.lines || []).map(l => ({ ...l, cip: String(l.cip || "").replace(/\s/g, ""), name: String(l.name || "").trim() })).filter(l => l.cip || l.name);
  const noCip = lines.filter(l => !l.cip);
  if (noCip.length) throw fail(`CIP manquant pour : ${noCip.map(l => l.name).join(", ")}`);
  const seen = new Set(), dups = new Set();
  for (const l of lines) { if (seen.has(l.cip)) dups.add(l.cip); seen.add(l.cip); }
  if (dups.size) throw fail(`Produit en double dans l'opération : ${[...dups].join(", ")}`);
  // CIP modifié sur une ligne existante : la fiche Odoo et la TVA de l'ancien produit ne valent plus
  lines = lines.map(l => { const prev = l.id && byIdCur.get(l.id); return prev && prev.cip !== l.cip ? { ...l, odoo_product_id: null, vat_rate: null } : l; });
  const toResolve = lines.filter(l => !l.odoo_product_id || l.vat_rate == null || l.vat_rate === "" || !l.name).map(l => l.cip);
  const info = toResolve.length ? await productInfo(toResolve).catch(() => ({})) : {};
  // produits absents d'Odoo : fiche Medipim (nom, TVA, CIP7, prix public)
  const medipim = {};
  const needMedipim = [...new Set(lines.filter(l => !l.odoo_product_id && !info[l.cip]?.odoo_product_id && (!l.name || l.vat_rate == null || l.vat_rate === "")).map(l => l.cip))].slice(0, 20);
  await Promise.all(needMedipim.map(async c => { medipim[c] = await medipimProduct(c).catch(() => null); }));
  const noName = [];
  lines = lines.map((l, i) => {
    const x = info[l.cip] || {};
    const name = l.name || x.odoo_name || medipim[l.cip]?.name || "";
    if (!name) noName.push(l.cip);
    const price = num(l.price_gross, 0);
    return lineRow({ ...l, counts_total: l.counts_total ?? byIdCur.get(l.id)?.counts_total ?? true, name, price_gross: price,
      id: l.id && /^[0-9a-f-]{36}$/i.test(l.id) ? l.id : crypto.randomUUID(),
      // fiche reliée entre-temps par la création en arrière-plan : on la garde
      odoo_product_id: l.odoo_product_id || x.odoo_product_id || (byIdCur.get(l.id)?.cip === l.cip ? byIdCur.get(l.id).odoo_product_id : null) || null,
      vat_rate: l.vat_rate === "" || l.vat_rate == null ? (x.vat_rate ?? medipim[l.cip]?.vat ?? null) : num(l.vat_rate, null) }, id, i);
  });
  if (noName.length) throw fail(`Désignation manquante (produit introuvable dans Odoo et Medipim) pour : ${noName.join(", ")}`);
  const badPack = lines.filter(l => l.pack_rule !== "aucune" && !(l.pack_size >= 2)).map(l => l.name);
  if (badPack.length) throw fail(`Colisage à renseigner (2 unités ou plus) pour appliquer la règle « minimum » ou « multiple » : ${badPack.join(", ")}`);
  // borne = plafond des quantités d'une commande (saveOrder) ; évite aussi un CIP collé par erreur (hors entier SQL)
  const hugePack = lines.filter(l => l.pack_size > 100000).map(l => l.name);
  if (hugePack.length) throw fail(`Colisage invraisemblable (100 000 unités maximum par colis) pour : ${hugePack.join(", ")}`);
  if (status !== "brouillon") {
    const noPrice = lines.filter(l => !(l.price_gross > 0)).map(l => l.name);
    if (noPrice.length) throw fail(`Prix brut manquant pour : ${noPrice.join(", ")}`);
  }
  // Suppressions : seulement les lignes que l'écran connaissait (un produit ajouté ailleurs n'est pas effacé)
  const known = new Set(Array.isArray(b.loaded_line_ids) ? b.loaded_line_ids : cur.lines.map(l => l.id));
  const keepLines = new Set(lines.map(l => l.id));
  const goneLines = cur.lines.filter(l => known.has(l.id) && !keepLines.has(l.id));
  const extra = cur.lines.filter(l => !known.has(l.id) && !keepLines.has(l.id));
  for (const l of extra) lines.push(lineRow(l, id, lines.length));

  // ── Participants ──
  let wanted = null, goneParts = [];
  if (Array.isArray(b.participants)) {
    // Elixir (commande pour son stock) : participante sans frais, sans e-mail ni CIP
    wanted = b.participants.filter(p => p.id).map(p => isElixir(p.id)
      ? { operation_id: id, pharmacy_id: String(p.id), pharmacy_name: ELIXIR_NAME, email: null, pharmacy_cip: null, fee_pct: 0 }
      : { operation_id: id, pharmacy_id: String(p.id), pharmacy_name: p.name || null, email: p.email || null,
        pharmacy_cip: p.cip || null, fee_pct: p.fee_pct === "" || p.fee_pct == null ? null : num(p.fee_pct, null) });
    const keepP = new Set(wanted.map(w => w.pharmacy_id));
    goneParts = cur.participants.filter(p => !keepP.has(p.pharmacy_id));
  }
  if (op.centralizer_type === "pharmacie" && op.centralizer_id && wanted && !wanted.some(w => w.pharmacy_id === String(op.centralizer_id)))
    throw fail("La pharmacie centralisatrice doit faire partie des participantes");

  // ── Quantités touchées : confirmation explicite requise ──
  const goneLineIds = new Set(goneLines.map(l => l.id)), goneSlotIds = new Set(removedSlots.map(s => s.id)), gonePartIds = new Set(goneParts.map(p => p.pharmacy_id));
  const hit = cur.qty.filter(r => goneLineIds.has(r.line_id) || goneSlotIds.has(r.slot_id) || gonePartIds.has(r.pharmacy_id));
  if (hit.length) {
    const units = (rows) => rows.reduce((s, r) => s + r.qty, 0);
    const phs = (rows) => new Set(rows.map(r => r.pharmacy_id)).size;
    const details = [
      ...goneLines.map(l => { const r = hit.filter(x => x.line_id === l.id); return r.length ? `produit « ${l.name} » : ${units(r)} u. commandées par ${phs(r)} pharmacie(s)` : null; }),
      ...removedSlots.map(s => { const r = hit.filter(x => x.slot_id === s.id); return r.length ? `livraison « ${s.label || s.date} » : ${units(r)} u. commandées par ${phs(r)} pharmacie(s)` : null; }),
      ...goneParts.map(p => { const r = hit.filter(x => x.pharmacy_id === p.pharmacy_id); return r.length ? `pharmacie « ${p.pharmacy_name} » : ${units(r)} u. commandées` : null; }),
    ].filter(Boolean);
    // Suppression forcée seulement si elle porte exactement sur ce qui a été annoncé à l'écran
    if (!force || b.confirmed_details !== JSON.stringify(details))
      throw fail(force ? "Des quantités ont changé depuis votre confirmation" : "Ces modifications effacent des quantités déjà commandées", 409, { code: "confirm", details });
  }

  // Produits absents d'Odoo : les fiches sont créées APRÈS l'enregistrement, en arrière-plan
  // (gp-products-background) : Odoo met ~9 s par fiche partagée, trop long pour cette requête.
  const productWarnings = lines.filter(l => !l.odoo_product_id && (!(l.price_gross > 0) || l.vat_rate == null))
    .map(l => `${l.name} (${l.cip}) : fiche Odoo créée dès que le prix brut et la TVA seront renseignés`);
  if (status !== "brouillon") {
    const noOdoo = lines.filter(l => !l.odoo_product_id).map(l => `${l.name} (${l.cip})`);
    if (noOdoo.length) throw fail(`Produit sans fiche Odoo, impossible une fois l'opération ouverte : ${noOdoo.join(", ")}. Enregistrez d'abord en brouillon : les fiches manquantes sont créées automatiquement dans Odoo.`);
  }
  // Colonnes des migrations SQL 2 (remises 2 et 3) et 3 (colisage) : envoyées seulement si un produit
  // les utilise, à l'écran OU déjà en base — l'opération reste enregistrable tant que la migration
  // n'est pas passée, et retirer la dernière valeur l'efface bien en base. Clés identiques pour tout l'envoi.
  const used = (f) => lines.some(f) || cur.lines.some(f);
  const drop = [...(used(l => l.counts_total === false) ? [] : ["counts_total"]), ...(used(l => (l.extra_discounts || []).length) ? [] : ["extra_discounts"]),
    ...(used(l => l.pack_size != null || (l.pack_rule && l.pack_rule !== "aucune")) ? [] : ["pack_size", "pack_rule"])];
  const rows = drop.length ? lines.map(l => Object.fromEntries(Object.entries(l).filter(([k]) => !drop.includes(k)))) : lines;
  // Migration pas encore passée : refus AVANT toute écriture (sinon opération à moitié enregistrée)
  for (const [col, file, what] of [["counts_total", "gp-migration-5-cadeaux.sql", "cadeaux"], ["extra_discounts", "gp-migration-2-trois-remises.sql", "remises 2 et 3"], ["pack_size", "gp-migration-3-colisage.sql", "colisage"]]) {
    if (drop.includes(col) || !lines.length) continue;
    await sb(`gp_lines?select=${col}&limit=1`).catch(e => {
      if (!/column|schema cache/i.test(e.message)) throw e;   // autre panne : message d'origine
      throw fail(`${what[0].toUpperCase() + what.slice(1)} : la base n'est pas encore à jour. Exécutez sql/${file} dans Supabase, puis réenregistrez.`);
    });
  }
  // Ne pas envoyer la colonne avant migration ; conserver [] pour effacer les anciens paliers.
  if (!op.total_tiers?.length && !cur.op?.total_tiers?.length) delete op.total_tiers;
  if ("total_tiers" in op) await sb("gp_operations?select=total_tiers&limit=1").catch(e => {
    if (!/column|schema cache/i.test(e.message)) throw e;
    throw fail("Remise sur le total : la base n'est pas encore à jour. Exécutez sql/gp-migration-4-remise-total.sql dans Supabase, puis réenregistrez.");
  });
  if (!Object.keys(op.gifts || {}).length && !Object.keys(cur.op?.gifts || {}).length) delete op.gifts;
  if ("gifts" in op) await sb("gp_operations?select=gifts&limit=1").catch(e => {
    if (!/column|schema cache/i.test(e.message)) throw e;
    throw fail("Cadeaux : la base n'est pas encore à jour. Exécutez sql/gp-migration-5-cadeaux.sql dans Supabase, puis réenregistrez.");
  });
  // ── Écritures ──
  let saved;
  if (isNew) {
    [saved] = await sb("gp_operations", { method: "POST", prefer: "return=representation", body: { ...op, status: "brouillon" } });
  } else {
    [saved] = await sb(`gp_operations?id=eq.${id}&updated_at=${eq(cur.op.updated_at)}`, { method: "PATCH", prefer: "return=representation", body: op });
    if (!saved) throw fail("Cette opération a été modifiée ailleurs : rechargez-la avant d'enregistrer.", 409, { code: "stale" });
  }
  if (hit.length) {
    for (const lid of goneLineIds) await sb(`gp_order_lines?operation_id=eq.${id}&line_id=eq.${lid}`, { method: "DELETE" });
    for (const sid of goneSlotIds) await sb(`gp_order_lines?operation_id=eq.${id}&slot_id=${eq(sid)}`, { method: "DELETE" });
    for (const pid of gonePartIds) await sb(`gp_order_lines?operation_id=eq.${id}&pharmacy_id=${eq(pid)}`, { method: "DELETE" });
  }
  if (goneLines.length) await sb(`gp_lines?id=in.${encodeURIComponent(inList(goneLines.map(l => l.id)))}`, { method: "DELETE" });
  if (rows.length) await sb("gp_lines?on_conflict=id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: rows });
  if (wanted) {
    if (goneParts.length) {
      await sb(`gp_orders?operation_id=eq.${id}&pharmacy_id=in.${encodeURIComponent(inList([...gonePartIds]))}`, { method: "DELETE" });
      await sb(`gp_participants?operation_id=eq.${id}&pharmacy_id=in.${encodeURIComponent(inList([...gonePartIds]))}`, { method: "DELETE" });
    }
    if (wanted.length) await sb("gp_participants?on_conflict=operation_id,pharmacy_id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: wanted });
    // seules les NOUVELLES participantes reçoivent l'accès à l'onglet (un retrait d'accès reste acquis)
    const before = new Set(cur.participants.map(p => p.pharmacy_id));
    const added = wanted.filter(w => !before.has(w.pharmacy_id) && !isElixir(w.pharmacy_id));   // Elixir n'a pas d'onglet pharmacie
    if (added.length) await sb("gp_access?on_conflict=pharmacy_id", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal",
      body: added.map(w => ({ pharmacy_id: w.pharmacy_id, pharmacy_name: w.pharmacy_name, email: w.email, pharmacy_cip: w.pharmacy_cip })) });
  }
  if (hit.length) await refreshOrderStatus(id, [...new Set(hit.map(r => r.pharmacy_id))].filter(pid => !gonePartIds.has(pid)));
  // Commandes déjà passées hors colisage (règle ajoutée ou modifiée) : signalées ; la pharmacie devra
  // les corriger avant de pouvoir modifier sa commande
  const byPh = {};
  for (const r of cur.qty) if (r.qty > 0 && !gonePartIds.has(r.pharmacy_id) && !goneSlotIds.has(r.slot_id)) ((byPh[r.pharmacy_id] ||= {})[r.line_id] ||= {})[r.slot_id] = r.qty;
  const packWarnings = Object.entries(byPh).map(([pid, bySlot]) => {
    const iss = packIssues(lines, bySlot);
    return iss.length ? `${cur.participants.find(p => p.pharmacy_id === pid)?.pharmacy_name || pid} : ${iss.map(x => `${x.line.name} ${x.qty} u. (${x.text})`).join(", ")}` : null;
  }).filter(Boolean);
  const pending = lines.filter(l => !l.odoo_product_id && l.price_gross > 0 && l.vat_rate != null).length;
  const productsJob = pending ? await startProductsJob(id, event, pending).catch(e => ({ error: e.message })) : null;
  return { operation: saved, id, products_pending: pending, products_job: productsJob, product_warnings: productWarnings, pack_warnings: packWarnings };
}

// ── Bon de commande au laboratoire (Odoo, brouillon) ────────────────────
// Une ligne par produit et par date de livraison ; prix brut + remise = remise
// sur facture et UG converties (la RFA et la coopération ne sont pas sur le bon).
// Protégé contre les doublons : réservation en base, puis repère dans l'origine du bon.
async function createPurchaseOrder(id) {
  const data = await loadOperation(id);
  if (!data) throw fail("Opération introuvable", 404);
  const { op, lines } = data;
  if (op.po_odoo_id) throw fail(`Le bon de commande est déjà créé (Odoo #${op.po_odoo_id})`);
  if (op.status !== "cloturee") throw fail("Clôturez l'opération avant de créer le bon de commande");
  if (!op.supplier_odoo_id) throw fail("Choisissez d'abord le fournisseur Odoo de l'opération");
  const sumCheck = summarize(data);
  const missing = lines.filter(l => (sumCheck.group[l.id] || 0) > 0 && !l.odoo_product_id).map(l => `${l.name} (${l.cip})`);
  missing.push(...sumCheck.gifts.products.filter(p => !p.gift.odoo_product_id).map(p => `${p.gift.name} (${p.gift.cip})`));
  if (missing.length) throw fail(`Produits commandés sans fiche Odoo : ${missing.join(", ")}. Créez les fiches dans Odoo et reliez-les avant de créer le bon.`);
  // Réservation ; une réservation de plus de 2 min sans bon enregistré vient d'un essai coupé : on la reprend
  // (horodatage entre guillemets : « . » et « : » sont réservés dans un filtre or=(…) de PostgREST)
  const staleClaim = new Date(Date.now() - 2 * 60e3).toISOString();
  const [claimed] = await sb(`gp_operations?id=eq.${id}&status=eq.cloturee&po_odoo_id=is.null&or=${encodeURIComponent(`(po_created_at.is.null,po_created_at.lt."${staleClaim}")`)}`,
    { method: "PATCH", prefer: "return=representation", body: { po_created_at: new Date().toISOString() } });
  if (!claimed) throw fail("Le bon de commande est déjà créé ou en cours de création (réessayez dans 2 minutes si rien ne se passe)");
  const marker = `CG-${id.slice(0, 8)}`;
  try {
    const s = summarize(data);
    const pids = [...new Set([...lines.map(l => l.odoo_product_id), ...s.gifts.products.map(p => p.gift.odoo_product_id)].filter(Boolean))];
    const uoms = pids.length ? await odoo("product.product", "read", [pids], { fields: ["uom_id"] }) : [];
    const uomOf = Object.fromEntries(uoms.map(p => [p.id, p.uom_id?.[0]]));
    const orderLines = [], skipped = [];
    for (const l of lines) {
      const total = s.group[l.id] || 0;
      if (!total) continue;
      if (!l.odoo_product_id) { skipped.push(l.cip); continue; }
      const gross = Number(l.price_gross) || 0;
      const noRfa = { ...op, rfa_pct: 0 };
      // lignes dans l'ordre des livraisons : immédiat d'abord, puis les dates prévues
      for (const slotId of [IMMEDIATE_SLOT, ...(op.delivery_slots || []).map(x => x.id)]) {
        const billed = s.groupBySlot[l.id]?.[slotId] || 0;
        if (!billed) continue;
        const free = s.groupFreeBySlot[l.id]?.[slotId] || 0;
        // montant labo = unités facturées × prix après remise sur facture (palier du groupe, ou de chaque pharmacie)
        let amount = 0;
        if (op.tier_mode === "individuel") {
          for (const [pid, qs] of Object.entries(s.perPharmacyTotal)) { const b = s.perPharmacy[pid]?.[l.id]?.[slotId] || 0; if (b) amount += b * priceLine(noRfa, l, qs[l.id], qs[l.id], Object.values(qs).reduce((a, q) => a + q, 0)).unitAfterInvoice; }
        } else amount = billed * priceLine(noRfa, l, total, total, Object.values(s.group).reduce((a, q) => a + q, 0)).unitAfterInvoice;
        const ol = odooLine(gross, billed + free, amount);
        const date = slotId === IMMEDIATE_SLOT ? (op.end_date || today()) : (slotOf(op, slotId)?.date || op.end_date || today());
        orderLines.push([0, 0, { product_id: l.odoo_product_id, name: lineLabel(l) + (free ? ` (dont ${free} UG)` : ""), product_qty: ol.qty, price_unit: ol.price_unit, discount: ol.discount,
          date_planned: `${date} 08:00:00`, ...(uomOf[l.odoo_product_id] ? { product_uom: uomOf[l.odoo_product_id] } : {}) }]);
      }
    }
    const first = firstBilledSlot(op, s.groupBySlot);
    const giftDate = first === IMMEDIATE_SLOT ? (op.end_date || today()) : (slotOf(op, first)?.date || op.end_date || today());
    for (const { gift, qty } of s.gifts.products) {
      const ol = odooLine(gift.value, qty, 0);
      orderLines.push([0, 0, { product_id: gift.odoo_product_id, name: `${lineLabel(gift)} (offert)`,
        product_qty: ol.qty, price_unit: ol.price_unit, discount: ol.discount, date_planned: `${giftDate} 08:00:00`,
        ...(uomOf[gift.odoo_product_id] ? { product_uom: uomOf[gift.odoo_product_id] } : {}) }]);
    }
    if (!orderLines.length) throw fail("Aucune quantité confirmée à commander");
    const ctx = { context: { allowed_company_ids: [COMPANY_ID] } };
    const [already] = await odoo("purchase.order", "search_read", [[["origin", "ilike", `[${marker}]`], ["company_id", "=", COMPANY_ID], ["state", "!=", "cancel"]]], { fields: ["id"], limit: 1 });
    const poId = already?.id || await odoo("purchase.order", "create", [{ partner_id: op.supplier_odoo_id, company_id: COMPANY_ID,
      origin: `Commande groupée — ${op.name}`.slice(0, 200) + ` [${marker}]`, order_line: orderLines }], ctx);
    const [po] = await odoo("purchase.order", "read", [[poId]], { fields: ["name", "amount_untaxed"] });
    await sb(`gp_operations?id=eq.${id}`, { method: "PATCH", body: { po_odoo_id: poId, status: "commandee", updated_at: new Date().toISOString() } });
    return { ok: true, po_id: poId, po_name: po?.name, amount_ht: po?.amount_untaxed, lines: orderLines.length, skipped, reused: !!already };
  } catch (e) {
    await sb(`gp_operations?id=eq.${id}&po_odoo_id=is.null`, { method: "PATCH", body: { po_created_at: null } }).catch(() => {});
    throw e;
  }
}

// ── Fiches produits manquantes : création en arrière-plan ─────────────
const siteBase = (event) => { const h = String(event?.headers?.host || "").toLowerCase();
  return `https://${["commandes-elixir.netlify.app", "elixir-commande.expepharma.com"].includes(h) || /^[a-z0-9-]+--commandes-elixir\.netlify\.app$/.test(h) ? h : "commandes-elixir.netlify.app"}`; };
async function startProductsJob(id, event, total) {
  if (!process.env.CRON_SECRET) throw new Error("CRON_SECRET absent : fiches non créées");
  const key = `gp_products:${id}`;
  const prev = await kvGet(key);
  if (prev?.status === "en_cours" && Date.now() - Date.parse(prev.heartbeat || prev.started_at) < 3 * 60e3) return { already_running: true };
  await kvSet(key, { status: "en_cours", started_at: new Date().toISOString(), heartbeat: new Date().toISOString(), total, done: 0, created: [], linked: [], warnings: [] });
  const r = await fetch(`${siteBase(event)}/.netlify/functions/gp-products-background`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-cron-secret": process.env.CRON_SECRET }, body: JSON.stringify({ id }),
  }).catch(e => ({ ok: false, status: e.message }));
  if (!r.ok && r.status !== 202) { await kvSet(key, { status: "erreur", error: `Lancement impossible (HTTP ${r.status})` }); throw new Error(`Lancement impossible (HTTP ${r.status})`); }
  return { started: true };
}

// ── Déclenchement d'une livraison : devis Odoo créés en arrière-plan ─────
async function startTrigger(id, slotId, event) {
  const data = await loadOperation(id);
  if (!data) throw fail("Opération introuvable", 404);
  const { op } = data;
  if (!["cloturee", "commandee", "terminee"].includes(op.status)) throw fail("Clôturez l'opération avant de créer les commandes des pharmacies");
  if (slotId !== IMMEDIATE_SLOT && !slotOf(op, slotId)) throw fail("Date de livraison inconnue");
  if (!process.env.CRON_SECRET) throw fail("CRON_SECRET absent des variables Netlify : impossible de lancer la création en arrière-plan", 500);
  const key = `gp_trigger:${id}:${slotId}`;
  const prev = await kvGet(key);
  if (prev?.status === "en_cours" && Date.now() - Date.parse(prev.started_at) < 16 * 60e3) return { job: { id, slot_id: slotId }, already_running: true };
  await kvSet(key, { status: "en_cours", started_at: new Date().toISOString(), slot: slotLabel(op, slotId), created: [], errors: [], skipped: 0 });
  // le secret n'est envoyé qu'à une adresse du site, jamais à un hôte tiré de la requête
  const h = String(event.headers?.host || "").toLowerCase();
  const base = `https://${["commandes-elixir.netlify.app", "elixir-commande.expepharma.com"].includes(h) || /^[a-z0-9-]+--commandes-elixir\.netlify\.app$/.test(h) ? h : "commandes-elixir.netlify.app"}`;
  let r;
  try {
    r = await fetch(`${base}/.netlify/functions/gp-trigger-background`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-cron-secret": process.env.CRON_SECRET }, body: JSON.stringify({ id, slot_id: slotId }),
    });
  } catch (e) { r = { ok: false, status: e.message }; }
  if (!r.ok && r.status !== 202) {
    await kvSet(key, { status: "erreur", started_at: new Date().toISOString(), error: `Lancement impossible (HTTP ${r.status})`, created: [], errors: [] });
    throw fail(`Lancement impossible (HTTP ${r.status})`, 500);
  }
  return { job: { id, slot_id: slotId } };
}
