// Stock commandable : fiche désignée par référence interne puis code-barres, comme le portail.
// Emplacements vendables comme odoo-stock-sync.js ; déduction du stock en cours de relais.
import { enVolRelais } from "./_relais.js";
import { odoo } from "./_odoo-rpc.js";

import { stockVendableLots } from "./_stock-vendable.js";
export { stockVendableLots };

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
  const forces = new Set(promos.filter(p => p.active).flatMap(p => (p.products || []).filter(x => x.rupture && x.cip).map(x => String(x.cip))));
  const exempts = new Set(promos.filter(p => p.active && p.sansStock).flatMap(p => (p.products || []).map(x => String(x.cip))));
  const lignes = (items || []).filter(i => i?.cip && !i.justif && (!exempts.has(String(i.cip)) || forces.has(String(i.cip))));
  const cips = [...new Set(lignes.map(i => String(i.cip)))];
  if (!cips.length) return neutre;
  const aLire = cips.filter(c => !forces.has(c));
  let stock = new Map();
  try {
    if (aLire.length) stock = await borner(async () => {
      const [s, vol] = await Promise.all([stockVendableLots((m, op, args, kw) => lire(m, op, args, kw, { timeoutMs: budgetMs }), aLire), enVol()]);
      for (const [cip, q] of s) {
        if (!s.produits?.get(cip)?.length || !Number.isFinite(q)) s.delete(cip);
        else s.set(cip, Math.max(0, Math.floor(q - (vol.get(cip) || 0))));
      }
      return s;
    }, budgetMs);
  } catch { /* repli catalogue ci-dessous */ }
  const manquants = aLire.filter(c => !stock.has(c));
  if (manquants.length) {
    try {
      const rows = await sb(`odoo_catalog?cip=in.${encodeURIComponent(`(${manquants.map(c => JSON.stringify(c)).join(",")})`)}&select=cip,available`);
      if (!Array.isArray(rows)) throw new Error("Catalogue illisible");
      for (const r of rows) if (r.available != null && Number.isFinite(Number(r.available))) stock.set(String(r.cip), Math.max(0, Math.floor(Number(r.available))));
    } catch { /* les CIP illisibles restent non contrôlés */ }
  }
  // Le marquage admin prime sur Odoo, le catalogue et toutes les précommandes actives.
  for (const cip of cips) if (forces.has(cip)) stock.set(cip, 0);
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
