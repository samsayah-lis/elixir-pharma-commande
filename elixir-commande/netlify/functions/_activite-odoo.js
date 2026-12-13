import { odoo, COMPANY_ID } from "./_odoo-rpc.js";
import { validCip } from "./_pharmacies.js";

const JOUR = 86400000;
const dateUtc = s => new Date(String(s).replace(" ", "T") + "Z");
const dateOdoo = d => d.toISOString().slice(0, 19).replace("T", " ");
const arrondi = n => Math.round(n * 100) / 100;
const maintenantDe = deps => new Date(deps.maintenant ? deps.maintenant() : Date.now());
const contexte = { allowed_company_ids: [COMPANY_ID] };
const base = [["company_id", "=", COMPANY_ID], ["state", "in", ["sale", "done"]]];
const lignesDepuis = depuis => [...base, ["display_type", "=", false], ["product_uom_qty", ">", 0], ["create_date", ">=", depuis]];

export async function lireActivite(deps = {}) {
  const depuis = dateOdoo(new Date(maintenantDe(deps) - 365 * JOUR));
  const lire = async (model, method, args, kwargs) => {
    const rows = await (deps.odoo || odoo)(model, method, args, { ...kwargs, context: contexte }, { timeoutMs: deps.delaiOdooMs ?? 5000 });
    if (!Array.isArray(rows)) throw new Error("Activité Odoo invalide");
    return rows;
  };
  const [activite, diversite] = await Promise.all([
    lire("sale.order", "read_group", [[...base, ["date_order", ">=", depuis]]], {
      fields: ["partner_id", "amount_untaxed:sum", "date_order:max", "premiere:min(date_order)"], groupby: ["partner_id"], lazy: false,
    }),
    lire("sale.order.line", "read_group", [lignesDepuis(depuis)], {
      fields: ["order_partner_id", "product_id:count_distinct"], groupby: ["order_partner_id"], lazy: false,
    }),
  ]);
  const ids = [...new Set([...activite.map(a => a.partner_id?.[0]), ...diversite.map(a => a.order_partner_id?.[0])].filter(Boolean))];
  if (!ids.length) return [];
  const contacts = await lire("res.partner", "read", [ids], { fields: ["commercial_partner_id"] });
  const commerciaux = new Map(contacts.map(p => [p.id, p.commercial_partner_id?.[0]]));
  const fichesIds = [...new Set([...commerciaux.values()].filter(Boolean))];
  if (!fichesIds.length) return [];
  const fiches = await lire("res.partner", "read", [fichesIds], { fields: ["name", "cip"] });
  // Deux fiches Odoo peuvent porter le même CIP : une seule ligne par CIP (la table des segments en attend une seule).
  const parCip = new Map(), parFiche = new Map();
  for (const p of fiches.filter(f => validCip(f.cip))) {
    const cip = String(p.cip).trim();
    if (!parCip.has(cip)) parCip.set(cip, { pharmacy_cip: cip, pharmacy_name: p.name, total_orders: 0, total_ca: 0,
      premiere: null, derniere: null, product_diversity: 0 });
    parFiche.set(p.id, parCip.get(cip));
  }
  for (const a of activite) {
    const p = parFiche.get(commerciaux.get(a.partner_id?.[0]));
    if (!p) continue;
    p.total_orders += Number(a.__count) || 0;
    p.total_ca += Number(a.amount_untaxed) || 0;
    const premiere = dateUtc(a.premiere), derniere = dateUtc(a.date_order);
    if (!Number.isFinite(+premiere) || !Number.isFinite(+derniere)) throw new Error("Dates d'activité invalides");
    if (!p.premiere || premiere < p.premiere) p.premiere = premiere;
    if (!p.derniere || derniere > p.derniere) p.derniere = derniere;
  }
  for (const a of diversite) {
    const p = parFiche.get(commerciaux.get(a.order_partner_id?.[0]));
    if (p) p.product_diversity += Number(a.product_id) || 0;
  }
  return [...parCip.values()].filter(p => p.total_orders > 0);
}

export function segmentsDepuisActivite(activite, maintenant = new Date()) {
  return activite.map(p => {
    const n = p.total_orders, ca = p.total_ca, diversite = p.product_diversity;
    const panier = ca / n, recence = Math.floor((maintenant - p.derniere) / JOUR);
    const rythme = n >= 2 ? Math.max(1, Math.round((p.derniere - p.premiere) / JOUR / (n - 1))) : null;
    const score = Math.round((Math.min(100, n * 10) + Math.min(100, ca / 50)
      + Math.min(100, diversite * 5) + Math.max(0, 100 - recence * 2)) / 4);
    const segment = n <= 1 ? "nouveau" : recence > 30 ? "dormant" : ca > 3000 && diversite > 10 ? "gros_generaliste"
      : panier > 500 ? "specialiste_cher" : diversite > 8 ? "parapharmacie" : "regulier";
    return { pharmacy_cip: p.pharmacy_cip, pharmacy_name: p.pharmacy_name, segment, score,
      total_orders: n, total_ca: arrondi(ca), avg_basket: arrondi(panier), product_diversity: diversite,
      days_since_last: recence, avg_interval_days: rythme, updated_at: maintenant.toISOString() };
  });
}

export async function lireVentes(deps = {}) {
  const depuis = dateOdoo(new Date(maintenantDe(deps) - 90 * JOUR));
  const rows = await (deps.odoo || odoo)("sale.order.line", "read_group", [[...lignesDepuis(depuis),
    ["order_partner_id.commercial_partner_id.cip", "!=", false]]], {
    fields: ["product_id", "product_uom_qty:sum", "create_date:min", "derniere:max(create_date)"], groupby: ["product_id"], lazy: false, context: contexte,
  }, { timeoutMs: deps.delaiOdooMs ?? 6000 });
  if (!Array.isArray(rows)) throw new Error("Ventes Odoo invalides");
  // Plusieurs articles Odoo peuvent porter le même CIP : une seule ligne écrite par produit.
  const ventes = new Map();
  for (const r of rows) {
    const cip = /^\[(\d{7,13})\]/.exec(r.product_id?.[1] || "")?.[1];
    if (!cip) continue;
    const premiere = dateUtc(r.create_date), derniere = dateUtc(r.derniere);
    if (!Number.isFinite(+premiere) || !Number.isFinite(+derniere)) throw new Error("Dates de ventes invalides");
    if (!ventes.has(cip)) ventes.set(cip, { cip, total_qty: 0, order_count: 0, premiere, derniere });
    const v = ventes.get(cip);
    v.total_qty += Number(r.product_uom_qty) || 0;
    v.order_count += Number(r.__count) || 0;
    if (premiere < v.premiere) v.premiere = premiere;
    if (derniere > v.derniere) v.derniere = derniere;
  }
  return [...ventes.values()];
}

export function rupturesDepuisVentes(ventes, stockParCip, maintenant = new Date()) {
  const predictions = [];
  for (const v of ventes) {
    const produit = stockParCip[v.cip];
    if (!produit || v.order_count < 3) continue;
    const velocity = arrondi(v.total_qty / Math.max(7, (maintenant - v.premiere) / JOUR));
    if (!(velocity > 0)) continue;
    const stock = parseInt(produit.available) || 0;
    const jours = stock > 0 ? Math.round(stock / velocity) : 0;
    if (jours > 14) continue;
    predictions.push({ cip: v.cip, name: produit.name || "", stock, velocity, days_before_rupture: jours,
      level: jours <= 0 ? "rupture" : jours <= 7 ? "critical" : "warning", order_count: v.order_count,
      list_price: produit.list_price || 0, updated_at: maintenant.toISOString() });
  }
  const deja = predictions.filter(p => p.level === "rupture").sort((a, b) => b.velocity - a.velocity).slice(0, 150);
  const avenir = predictions.filter(p => p.level !== "rupture" && p.days_before_rupture > 0)
    .sort((a, b) => a.days_before_rupture - b.days_before_rupture || b.velocity - a.velocity).slice(0, 150);
  return [...deja, ...avenir];
}
