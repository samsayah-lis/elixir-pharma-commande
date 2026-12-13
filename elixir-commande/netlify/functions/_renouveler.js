import { identifier } from "./_chat-perimetre.js";
import { odoo, COMPANY_ID } from "./_odoo-rpc.js";

const JOUR = 86400000;
const cache = new Map();
const paris = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });
export function viderCache() { cache.clear(); }

export function aRenouveler(p, maintenant = Date.now()) {
  const days = p.last_order_date ? Math.floor((maintenant - new Date(p.last_order_date).getTime()) / JOUR) : null;
  const intervalle = p.avg_interval_days;
  const due = days !== null && intervalle > 0 && days >= 0.8 * intervalle
    && days <= Math.max(3 * intervalle, 45) && days <= 180;
  return { days, due };
}

export function habitudesDepuisLignes(lignes, maintenant = new Date()) {
  const produits = new Map();
  for (const l of lignes) {
    const code = /^\[(\d{7,13})\]\s*(.*)$/.exec(l.product_id?.[1] || "");
    const date = new Date(String(l.create_date || "").replace(" ", "T") + "Z");
    const qty = Number(l.product_uom_qty);
    if (!code || !Number.isFinite(date.getTime()) || date > maintenant || !Number.isFinite(qty) || qty <= 0) continue;
    const [, cip, name] = code;
    if (!produits.has(cip)) produits.set(cip, { cip, name: name.trim(), jours: new Map(), derniere: date });
    const p = produits.get(cip), jour = paris.format(date);
    p.jours.set(jour, (p.jours.get(jour) || 0) + qty);
    if (date >= p.derniere) { p.derniere = date; p.name = name.trim(); }
  }
  const habitudes = [];
  for (const p of produits.values()) {
    const jours = [...p.jours.keys()].sort();
    if (jours.length < 2) continue;
    const ecarts = jours.slice(1).map((j, i) => (Date.parse(j) - Date.parse(jours[i])) / JOUR);
    const moyenne = ecarts.reduce((s, n) => s + n, 0) / ecarts.length;
    const std = Math.sqrt(ecarts.reduce((s, n) => s + (n - moyenne) ** 2, 0) / ecarts.length);
    const confidence = ecarts.length === 1 ? 0.5 : Math.min(1, Math.max(0, 1 - std / moyenne));
    habitudes.push({ cip: p.cip, name: p.name,
      avg_qty: Math.max(1, Math.round([...p.jours.values()].reduce((s, n) => s + n, 0) / jours.length)),
      avg_interval_days: Math.round(moyenne), confidence: Math.round(confidence * 100) / 100,
      last_order_date: p.derniere.toISOString(), order_count: jours.length });
  }
  return habitudes;
}

export function suggestionsDe(habitudes, limit, maintenant = Date.now()) {
  return habitudes.filter(p => p.confidence >= 0.4).map(p => ({ ...p, ...aRenouveler(p, maintenant) }))
    .sort((a, b) => Number(b.due) - Number(a.due) || b.confidence - a.confidence || b.order_count - a.order_count || b.avg_qty - a.avg_qty)
    .slice(0, limit).map(p => ({ cip: p.cip, name: p.name, suggested_qty: p.avg_qty,
      avg_interval_days: p.avg_interval_days, days_since_last: p.days, should_reorder: p.due,
      confidence: p.confidence, order_count: p.order_count }));
}

export async function habitudesOdoo({ event, pharmacyCip, pourOdooId = null, admin = false }, deps = {}) {
  const maintenant = new Date(deps.maintenant ? deps.maintenant() : Date.now());
  const existant = cache.get(pharmacyCip);
  if (existant && maintenant.getTime() < existant.expire) return existant.habitudes;
  cache.delete(pharmacyCip);
  const ctx = await (deps.identifier || identifier)(event, admin ? { pour_odoo_id: pourOdooId } : {}, deps);
  if (ctx.mode !== "complet" || (admin && ctx.cip !== pharmacyCip)) return null;
  const depuis = new Date(maintenant.getTime() - 180 * JOUR).toISOString().slice(0, 19).replace("T", " ");
  const domaine = [["company_id", "=", COMPANY_ID], ["order_partner_id", "child_of", ctx.odooId],
    ["state", "in", ["sale", "done"]], ["display_type", "=", false], ["product_uom_qty", ">", 0], ["create_date", ">=", depuis]];
  const lignes = [];
  for (let offset = 0; offset < 20000; offset += 5000) {
    const rows = await (deps.odoo || odoo)("sale.order.line", "search_read", [domaine], {
      fields: ["product_id", "product_uom_qty", "create_date"], order: "id", limit: 5000, offset,
      context: { allowed_company_ids: [COMPANY_ID] },
    }, { timeoutMs: 6000 });
    if (!Array.isArray(rows)) throw new Error("Lignes Odoo invalides");
    lignes.push(...rows.slice(0, 5000));
    if (rows.length < 5000) break;
  }
  const habitudes = habitudesDepuisLignes(lignes, maintenant).sort((a, b) => b.order_count - a.order_count).slice(0, 400);
  if (ctx.cip === pharmacyCip) {
    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(pharmacyCip, { habitudes, expire: maintenant.getTime() + 30 * 60000 });
  }
  return habitudes;
}
