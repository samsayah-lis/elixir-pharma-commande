// Stock commandable : fiche désignée par référence interne puis code-barres, comme le portail.
// Emplacements vendables comme odoo-stock-sync.js ; déduction du stock en cours de relais.
import { enVolRelais } from "./_relais.js";
import { odoo, COMPANY_ID } from "./_odoo-rpc.js";

export async function stockVendableLots(lire, cips) {
  const xs = [...new Set(cips.map(String))].filter(c => /^\d{13}$/.test(c));
  const out = new Map(xs.map(c => [c, 0]));
  out.produits = new Map(xs.map(c => [c, []]));
  if (!xs.length) return out;
  const context = { allowed_company_ids: [COMPANY_ID], company_id: COMPANY_ID };
  const [produits, quants] = await Promise.all([
    lire("product.product", "search_read", [["|", ["barcode", "in", xs], ["default_code", "in", xs]]],
      { fields: ["id", "barcode", "default_code", "sale_ok"], context }),
    lire("stock.quant", "read_group", [
      [["company_id", "=", COMPANY_ID], ["location_id.usage", "=", "internal"],
        ["location_id.do_not_export", "=", false], ["location_id.scrap_location", "=", false],
        "|", ["product_id.barcode", "in", xs], ["product_id.default_code", "in", xs]],
      ["quantity:sum", "reserved_quantity:sum"], ["product_id"]], { lazy: false, context }),
  ]);
  if (!Array.isArray(produits) || !Array.isArray(quants)) throw new Error("stock Odoo illisible");
  const stocks = new Map(quants.map(q => [q.product_id[0], Number(q.quantity) - Number(q.reserved_quantity)]));
  const vendables = produits.filter(p => p.sale_ok !== false);
  for (const c of xs) {
    const references = vendables.filter(p => p.default_code === c);
    const designes = references.length ? references : vendables.filter(p => p.barcode === c);
    out.produits.set(c, designes.map(p => p.id));
    out.set(c, designes.reduce((s, p) => s + (stocks.get(p.id) ?? 0), 0));
  }
  return out;
}

async function sbDefaut(path) {
  const key = process.env.SUPABASE_KEY;
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(2500) });
  if (!r.ok) throw new Error("Stock illisible");
  return r.json();
}
async function borner(action, ms) {
  let timer;
  try { return await Promise.race([action(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Délai stock")), ms); })]); }
  finally { clearTimeout(timer); }
}
export async function controleStock({ items, source }, { sb = sbDefaut, lire = odoo, enVol = enVolRelais, budgetMs = 3000 } = {}) {
  const neutre = { controle: false, over: [], message: "" };
  if (source !== "catalogue") return neutre;
  let promos;
  try {
    const rows = await sb("ec_config?key=eq.admin_promos&select=value&limit=1");
    promos = rows?.[0]?.value || [];
    if (typeof promos === "string") promos = JSON.parse(promos);
    if (!Array.isArray(promos)) return neutre;
  } catch { return neutre; } // exemptions illisibles : ne pas refuser une précommande
  const exempts = new Set(promos.filter(p => p.active && p.sansStock).flatMap(p => (p.products || []).map(x => String(x.cip))));
  const lignes = (items || []).filter(i => i?.cip && !i.justif && !exempts.has(String(i.cip)));
  const cips = [...new Set(lignes.map(i => String(i.cip)))];
  if (!cips.length) return neutre;
  let stock = new Map();
  try {
    stock = await borner(async () => {
      const [s, vol] = await Promise.all([stockVendableLots((m, op, args, kw) => lire(m, op, args, kw, { timeoutMs: budgetMs }), cips), enVol()]);
      for (const [cip, q] of s) {
        if (!s.produits?.get(cip)?.length || !Number.isFinite(q)) s.delete(cip);
        else s.set(cip, Math.max(0, Math.floor(q - (vol.get(cip) || 0))));
      }
      return s;
    }, budgetMs);
  } catch { /* repli catalogue ci-dessous */ }
  const manquants = cips.filter(c => !stock.has(c));
  if (manquants.length) {
    try {
      const rows = await sb(`odoo_catalog?cip=in.${encodeURIComponent(`(${manquants.map(c => JSON.stringify(c)).join(",")})`)}&select=cip,available`);
      if (!Array.isArray(rows)) throw new Error("Catalogue illisible");
      for (const r of rows) if (r.available != null && Number.isFinite(Number(r.available))) stock.set(String(r.cip), Math.max(0, Math.floor(Number(r.available))));
    } catch { /* les CIP illisibles restent non contrôlés */ }
  }
  const total = new Map();
  for (const i of lignes) total.set(String(i.cip), (total.get(String(i.cip)) || 0) + (Number(i.qty) || 0));
  const depasses = new Set(cips.filter(c => stock.has(c) && total.get(c) > stock.get(c)));
  const over = [], groupes = new Set();
  for (const cip of depasses) {
    const ls = lignes.filter(i => String(i.cip) === cip);
    for (const i of ls) {
      if (i.group) {
        if (groupes.has(i.group)) continue;
        groupes.add(i.group);
        const groupe = lignes.filter(l => l.group === i.group);
        // Répartir le stock disponible après les autres lignes ; ne jamais compter deux fois le stock d'un CIP.
        const reste = new Map(cips.map(c => [c, Math.max(0, (stock.get(c) ?? Infinity) - lignes.filter(l => String(l.cip) === c && l.group !== i.group).reduce((s, l) => s + Number(l.qty), 0))]));
        let max = 0;
        for (const l of groupe) { const c = String(l.cip), q = Math.min(Number(l.qty), reste.get(c)); max += q; reste.set(c, reste.get(c) - q); }
        over.push({ cip, nom: i.name || cip, demande: groupe.reduce((s, l) => s + Number(l.qty), 0), max });
      } else if (!over.some(o => o.cip === cip)) over.push({ cip, nom: i.name || cip, demande: total.get(cip), max: stock.get(cip) });
    }
  }
  return { controle: stock.size > 0, over, message: over.map(o => o.max > 0 ? `${o.nom} : plus que ${o.max} en stock (demandé : ${o.demande})` : `${o.nom} : en rupture de stock, à retirer de la commande`).join("\n") };
}
