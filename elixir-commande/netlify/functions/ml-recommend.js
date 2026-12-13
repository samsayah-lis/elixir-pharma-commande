import { avecVerrou } from "./_lab-justif.js";
import { kvGet } from "./_kv.js";
import { siteBase } from "./_api-http.js";
// ── ML Engine — Cross-sell, Re-order, Segmentation ──────────────────────
// Correctif de sécurité du 19/10/2026 :
//  • GET ?mode=reorder : jeton obligatoire. Pharmacie : habitudes de SON CIP (celui du jeton ; ?pharmacy_cip ignoré) ;
//    admin (saisie pour une pharmacie) : ?pharmacy_cip=X. Sans jeton valide → 401 { error: "reconnexion" } ;
//    compte sans CIP → 403 { error: "fiche" } ;
//  • GET ?mode=segments (CIP, nom et chiffre d'affaires de toutes les pharmacies), ?mode=ruptures : admin seulement ;
//  • GET ?cip=X (« commandent aussi », associations de produits sans pharmacie) : public, inchangé ;
//  • POST { action: "compute" } : admin (inchangé).
import { verifyAdmin, verifyTokenAsync } from "./auth.js";
import { aRenouveler, habitudesOdoo, suggestionsDe } from "./_renouveler.js";
export { aRenouveler } from "./_renouveler.js";
import { validCip } from "./_pharmacies.js";
import { lireActivite, lireVentes, segmentsDepuisActivite, rupturesDepuisVentes } from "./_activite-odoo.js";
import { getCors } from "./cors.js";
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;
const H = { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" };
// Lecture complète avant tout recalcul : une erreur interdit tout résultat partiel.
export async function lireCommandes(filtre = "") {
  let taille = 1000;
  const maxPages = 200;
  const url = `${SUPABASE_URL}/rest/v1/elixir_orders?select=pharmacy_cip,pharmacy_name,total_ht,items,date&order=date.asc,id.asc${filtre}`;
  async function page(index) {
    const res = await fetch(url, { headers: { ...H, Range: `${index * taille}-${(index + 1) * taille - 1}`, ...(index === 0 ? { Prefer: "count=exact" } : {}) } });
    if (!res.ok) throw new Error("Lecture des commandes en échec");
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error("Commandes invalides");
    return { rows, range: res.headers.get("Content-Range") };
  }
  const first = await page(0);
  const orders = [...first.rows];
  const match = /\/(\d+)$/.exec(first.range || "");
  const total = match ? Number(match[1]) : null;
  if (total !== null && Number.isSafeInteger(total)) {
    if (first.rows.length > 0 && first.rows.length < taille && total > first.rows.length) taille = first.rows.length;
    const pages = Math.max(1, Math.ceil(total / taille));
    if (pages > maxPages) throw new Error("Trop de pages de commandes");
    if (first.rows.length < Math.min(taille, total)) throw new Error("Page de commandes incomplète");
    for (let i = 1; i < pages; i += 6) {
      const batch = await Promise.all(Array.from({ length: Math.min(6, pages - i) }, (_, j) => page(i + j)));
      batch.forEach(({ rows }, j) => {
        if (rows.length < Math.min(taille, total - (i + j) * taille)) throw new Error("Page de commandes incomplète");
        orders.push(...rows);
      });
    }
  } else {
    let rows = first.rows;
    for (let i = 1; rows.length === taille; i++) {
      if (i >= maxPages) throw new Error("Trop de pages de commandes");
      ({ rows } = await page(i));
      orders.push(...rows);
    }
  }
  return orders;
}

const listeCips = cips => cips.map(c => String(c || "")).filter(c => /^[\w.-]{1,40}$/.test(c)).map(c => `"${c}"`).join(",");

// Lots de stock indépendants, huit lectures simultanées au maximum.
async function lireStock(cips) {
  cips = [...new Set(cips)].filter(c => /^[\w.-]{1,40}$/.test(c));
  const stock = {};
  for (let i = 0; i < cips.length; i += 1600) {
    const lots = [];
    for (let j = i; j < Math.min(i + 1600, cips.length); j += 200) lots.push(cips.slice(j, j + 200));
    const pages = await Promise.all(lots.map(async lot => {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog?cip=in.(${listeCips(lot)})&select=cip,name,available,list_price`, { headers: H });
      const rows = await res.json();
      return Array.isArray(rows) ? rows : [];
    }));
    pages.flat().forEach(p => { stock[p.cip] = p; });
  }
  return stock;
}

// Les lectures d'identité se suivent : borner aussi leur durée totale pour laisser le temps aux écritures.
async function tenterOdoo(lire, deps) {
  let timer;
  try {
    return await Promise.race([
      lire(deps),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), deps.delaiOdooMs ?? 6500); }),
    ]);
  } catch { return null; }
  finally { clearTimeout(timer); }
}

// ── CROSS-SELL : co-occurrence + Lift ────────────────────────────────────
async function computeAssociations(orders) {
  orders = orders.slice(-5000);
  if (orders.length === 0) return { computed: 0 };

  const baskets = orders.map(o => [...new Set((Array.isArray(o.items) ? o.items : []).map(i => i.cip).filter(Boolean))]).filter(b => b.length >= 2);
  const N = baskets.length;
  if (N < 5) return { computed: 0, reason: "Pas assez de commandes" };

  const single = {}, pair = {};
  for (const b of baskets) {
    const s = [...b].sort();
    for (const c of s) single[c] = (single[c] || 0) + 1;
    for (let i = 0; i < s.length; i++)
      for (let j = i + 1; j < s.length; j++)
        pair[`${s[i]}|${s[j]}`] = (pair[`${s[i]}|${s[j]}`] || 0) + 1;
  }

  const associations = [];
  for (const [key, cnt] of Object.entries(pair)) {
    if (cnt < 2) continue;
    const [a, b] = key.split("|");
    const lift = (cnt / N) / ((single[a] / N) * (single[b] / N));
    if (lift >= 1.2) associations.push({
      cip_a: a, cip_b: b,
      lift: Math.round(lift * 100) / 100,
      support: Math.round((cnt / N) * 1000) / 1000,
      confidence: Math.round(Math.max(cnt / single[a], cnt / single[b]) * 100) / 100,
      last_computed: new Date().toISOString(),
    });
  }

  if (associations.length > 0) {
    await fetch(`${SUPABASE_URL}/rest/v1/product_associations?last_computed=lt.${new Date().toISOString()}`, { method: "DELETE", headers: H });
    for (let i = 0; i < associations.length; i += 500)
      await fetch(`${SUPABASE_URL}/rest/v1/product_associations`, {
        method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify(associations.slice(i, i + 500))
      });
  }
  return { computed: associations.length, baskets: N };
}

// ── PHARMACY PATTERNS ───────────────────────────────────────────────────
export function calculerHabitudes(orders, maintenant = new Date()) {
  const byPharm = {};
  for (const o of orders) {
    const pc = o.pharmacy_cip;
    if (!pc || pc === "0") continue;
    if (!byPharm[pc]) byPharm[pc] = [];
    byPharm[pc].push({ date: new Date(o.date), items: (Array.isArray(o.items) ? o.items : []).filter(i => i.cip) });
  }

  const patterns = [];
  for (const [pharmacyCip, po] of Object.entries(byPharm)) {
    const byProd = {};
    for (const ord of po) for (const it of ord.items) {
      if (!it.cip) continue;
      if (!byProd[it.cip]) byProd[it.cip] = [];
      byProd[it.cip].push({ date: ord.date, qty: parseInt(it.qty) || 0 });
    }
    for (const [cip, occ] of Object.entries(byProd)) {
      if (occ.length < 2) continue;
      const avgQty = Math.round(occ.reduce((s, o) => s + o.qty, 0) / occ.length);
      const intervals = [];
      for (let i = 1; i < occ.length; i++) {
        const d = (occ[i].date - occ[i - 1].date) / 86400000;
        if (d > 0 && d < 365) intervals.push(d);
      }
      const avgInt = intervals.length > 0 ? Math.round(intervals.reduce((s, d) => s + d, 0) / intervals.length) : null;
      let conf = 0.5;
      if (intervals.length >= 2) {
        const m = intervals.reduce((s, d) => s + d, 0) / intervals.length;
        const std = Math.sqrt(intervals.reduce((s, d) => s + (d - m) ** 2, 0) / intervals.length);
        conf = Math.min(1, Math.max(0, 1 - std / m));
      }
      patterns.push({
        pharmacy_cip: pharmacyCip, cip, avg_qty: avgQty, avg_interval_days: avgInt,
        last_order_date: occ[occ.length - 1].date.toISOString(),
        confidence: Math.round(conf * 100) / 100, order_count: occ.length,
        updated_at: maintenant.toISOString(),
      });
    }
  }

  return patterns;
}

async function computePatterns(orders) {
  const patterns = calculerHabitudes(orders);
  if (patterns.length > 0)
    for (let i = 0; i < patterns.length; i += 500)
      await fetch(`${SUPABASE_URL}/rest/v1/pharmacy_patterns`, {
        method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify(patterns.slice(i, i + 500))
      });

  return { computed: patterns.length };
}

// ── RUPTURE PREDICTION : vélocité de vente vs stock actuel ──────────
async function computeRuptures(orders) {
  const since = Date.now() - 90 * 86400000;
  orders = orders.filter(o => new Date(o.date).getTime() >= since);
  if (orders.length === 0) return { computed: 0, reason: "Pas de commandes récentes" };

  // 2. Calculer la vélocité par CIP (unités/jour)
  const cipData = {};
  const now = Date.now();
  for (const o of orders) {
    const d = new Date(o.date).getTime();
    (Array.isArray(o.items) ? o.items : []).forEach(it => {
      if (!it.cip) return;
      if (!cipData[it.cip]) cipData[it.cip] = { total_qty: 0, first_date: d, last_date: d, order_count: 0 };
      cipData[it.cip].total_qty += parseInt(it.qty) || 0;
      cipData[it.cip].order_count++;
      if (d < cipData[it.cip].first_date) cipData[it.cip].first_date = d;
      if (d > cipData[it.cip].last_date) cipData[it.cip].last_date = d;
    });
  }

  // 3. Charger le stock actuel
  const cips = Object.keys(cipData).filter(c => /^[\w.-]{1,40}$/.test(c));
  if (cips.length === 0) return { computed: 0 };
  const stockMap = await lireStock(cips);

  // 4. Calculer les prédictions
  const predictions = [];
  for (const [cip, data] of Object.entries(cipData)) {
    const days_span = Math.max(1, (data.last_date - data.first_date) / 86400000);
    const velocity = data.total_qty / days_span; // unités/jour
    if (velocity <= 0) continue;
    const stock = parseInt(stockMap[cip]?.available) || 0;
    const days_before_rupture = stock > 0 ? Math.round(stock / velocity) : 0;
    const level = days_before_rupture <= 0 ? "rupture" : days_before_rupture <= 7 ? "critical" : days_before_rupture <= 14 ? "warning" : "ok";
    if (level === "ok") continue; // ne stocker que les alertes

    predictions.push({
      cip,
      name: stockMap[cip]?.name || "",
      stock,
      velocity: Math.round(velocity * 100) / 100,
      days_before_rupture,
      level,
      order_count: data.order_count,
      list_price: stockMap[cip]?.list_price || 0,
      updated_at: new Date().toISOString(),
    });
  }

  return sauverRuptures(predictions);
}

async function sauverRuptures(predictions) {
  // 5. Sauver dans Supabase
  if (predictions.length > 0) {
    await fetch(`${SUPABASE_URL}/rest/v1/ec_rupture_predictions?updated_at=lt.${new Date().toISOString()}`, { method: "DELETE", headers: H });
    for (let i = 0; i < predictions.length; i += 500)
      await fetch(`${SUPABASE_URL}/rest/v1/ec_rupture_predictions`, {
        method: "POST", headers: { ...H, Prefer: "return=minimal" },
        body: JSON.stringify(predictions.slice(i, i + 500)),
      });
  }

  const critical = predictions.filter(p => p.level === "critical").length;
  const rupture = predictions.filter(p => p.level === "rupture").length;
  return { computed: predictions.length, rupture, critical, warning: predictions.length - rupture - critical };
}

// ── SEGMENTATION K-MEANS (simplifié : scoring + clustering) ────────
async function computeSegments(orders) {
  orders = orders.filter(o => o.pharmacy_cip != null);
  if (orders.length < 5) return { computed: 0 };

  const pharma = {};
  for (const o of orders) {
    const pc = o.pharmacy_cip;
    if (!pc || pc === "0") continue;
    if (!pharma[pc]) pharma[pc] = { name: o.pharmacy_name, orders: [], total_ca: 0, cips: new Set() };
    pharma[pc].orders.push(o.date);
    pharma[pc].total_ca += parseFloat(o.total_ht) || 0;
    (Array.isArray(o.items) ? o.items : []).forEach(it => { if (it.cip) pharma[pc].cips.add(it.cip); });
  }

  const segments = [];
  for (const [cip, data] of Object.entries(pharma)) {
    const n = data.orders.length;
    const ca = data.total_ca;
    const panier = ca / n;
    const diversite = data.cips.size;
    const dates = data.orders.map(d => new Date(d).getTime()).sort();
    const recence = Math.round((Date.now() - dates[dates.length - 1]) / 86400000);
    const freq = dates.length >= 2 ? Math.round((dates[dates.length - 1] - dates[0]) / 86400000 / (n - 1)) : null;

    // Score composite (0-100)
    const score_freq = Math.min(100, n * 10); // 10 commandes = 100
    const score_ca = Math.min(100, ca / 50); // 5000€ = 100
    const score_div = Math.min(100, diversite * 5); // 20 produits = 100
    const score_rec = Math.max(0, 100 - recence * 2); // 0j = 100, 50j = 0
    const score = Math.round((score_freq + score_ca + score_div + score_rec) / 4);

    // Segment
    let segment;
    if (n <= 1) segment = "nouveau";
    else if (ca > 3000 && diversite > 10) segment = "gros_generaliste";
    else if (panier > 500) segment = "specialiste_cher";
    else if (diversite > 8) segment = "parapharmacie";
    else if (recence > 30) segment = "dormant";
    else segment = "regulier";

    segments.push({
      pharmacy_cip: cip, pharmacy_name: data.name, segment, score,
      total_orders: n, total_ca: Math.round(ca * 100) / 100, avg_basket: Math.round(panier * 100) / 100,
      product_diversity: diversite, days_since_last: recence, avg_interval_days: freq,
      updated_at: new Date().toISOString(),
    });
  }

  return sauverSegments(segments);
}

async function sauverSegments(segments) {
  if (segments.length > 0) {
    await fetch(`${SUPABASE_URL}/rest/v1/ec_pharmacy_segments?updated_at=lt.${new Date().toISOString()}`, { method: "DELETE", headers: H });
    for (let i = 0; i < segments.length; i += 500)
      await fetch(`${SUPABASE_URL}/rest/v1/ec_pharmacy_segments`, {
        method: "POST", headers: { ...H, Prefer: "return=minimal" },
        body: JSON.stringify(segments.slice(i, i + 500)),
      });
  }

  const bySegment = {};
  segments.forEach(s => { bySegment[s.segment] = (bySegment[s.segment] || 0) + 1; });
  return { computed: segments.length, segments: bySegment };
}

// ── QUERY helpers ───────────────────────────────────────────────────────
async function getRecs(cip, limit = 5) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/product_associations?or=(cip_a.eq.${encodeURIComponent(cip)},cip_b.eq.${encodeURIComponent(cip)})&order=lift.desc&limit=${limit}`, { headers: H });
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const recs = rows.map(r => ({ cip: r.cip_a === cip ? r.cip_b : r.cip_a, lift: r.lift, confidence: r.confidence }));
  const cipList = listeCips(recs.map(r => r.cip));
  const prRes = cipList ? await fetch(`${SUPABASE_URL}/rest/v1/elixir_products?cip=in.(${cipList})&select=cip,name,section,pn,image_url`, { headers: H }) : null;
  const prods = prRes ? await prRes.json() : [];
  const pm = {}; if (Array.isArray(prods)) prods.forEach(p => pm[p.cip] = p);
  return recs.map(r => ({ ...r, name: pm[r.cip]?.name, section: pm[r.cip]?.section, pn: pm[r.cip]?.pn, image_url: pm[r.cip]?.image_url }));
}

async function getReorder(pharmacyCip, limit = 20) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/pharmacy_patterns?pharmacy_cip=eq.${encodeURIComponent(pharmacyCip)}&confidence=gte.0.4&order=confidence.desc,avg_qty.desc&limit=500`, { headers: H });
  const rows = await res.json();
  const maintenant = Date.now();
  const pats = Array.isArray(rows) ? rows.map(p => ({ ...p, ...aRenouveler(p, maintenant) }))
    .sort((a, b) => Number(b.due) - Number(a.due) || b.confidence - a.confidence || b.avg_qty - a.avg_qty).slice(0, limit) : [];
  if (!Array.isArray(pats) || pats.length === 0) return [];
  const cipList = listeCips(pats.map(p => p.cip));
  const prRes = cipList ? await fetch(`${SUPABASE_URL}/rest/v1/elixir_products?cip=in.(${cipList})&select=cip,name,section,pn`, { headers: H }) : null;
  const prods = prRes ? await prRes.json() : [];
  const pm = {}; if (Array.isArray(prods)) prods.forEach(p => pm[p.cip] = p);
  return pats.map(p => {
    return {
      cip: p.cip, name: pm[p.cip]?.name, section: pm[p.cip]?.section, pn: pm[p.cip]?.pn,
      suggested_qty: p.avg_qty, avg_interval_days: p.avg_interval_days,
      days_since_last: p.days, should_reorder: p.due,
      confidence: p.confidence, order_count: p.order_count,
    };
  });
}

async function commandesPourCalcul() {
  try { return await lireCommandes(); }
  catch { throw Object.assign(new Error("Lecture des commandes impossible : rien n'a été recalculé."), { code: "lecture" }); }
}

export async function recalculer(deps = {}) {
  const activitePromise = tenterOdoo(deps.lireActivite || lireActivite, deps);
  const ventesPromise = tenterOdoo(deps.lireVentes || lireVentes, deps);
  const orders = deps.orders || await commandesPourCalcul();
  const [assoc, pats, rupt, seg] = await Promise.all([
    computeAssociations(orders), computePatterns(orders),
    (async () => {
      const ventes = await ventesPromise;
      const source = Array.isArray(ventes) && ventes.length ? "odoo" : "site";
      const resultat = source === "odoo"
        ? await sauverRuptures(rupturesDepuisVentes(ventes, await lireStock(ventes.map(v => v.cip)), deps.maintenant ? new Date(deps.maintenant()) : new Date()))
        : await computeRuptures(orders);
      return { ...resultat, source };
    })(),
    (async () => {
      const activite = await activitePromise;
      const source = Array.isArray(activite) && activite.length ? "odoo" : "site";
      const resultat = source === "odoo"
        ? await sauverSegments(segmentsDepuisActivite(activite, deps.maintenant ? new Date(deps.maintenant()) : new Date()))
        : await computeSegments(orders);
      return { ...resultat, source };
    })()
  ]);
  return { success: true, commandes_lues: orders.length, derniere_commande: orders.length ? new Date(orders[orders.length - 1].date).toISOString() : null, associations: assoc, patterns: pats, ruptures: rupt, segments: seg };
}

export async function lancerCalcul(event, deps = {}) {
  const secret = deps.secret ?? process.env.CRON_SECRET;
  if (!secret) return false;
  try {
    const r = await (deps.http || fetch)(`${siteBase(event)}/.netlify/functions/ml-calcul-background`, {
      method: "POST", headers: { "x-cron-secret": secret }, signal: AbortSignal.timeout(3000),
    });
    return r.ok || r.status === 202;
  // sans réponse à temps, la demande est sans doute partie : pas de second calcul immédiat, qui dépasserait la durée permise
  } catch (e) { return e?.name === "TimeoutError"; }
}

// ── HANDLER ─────────────────────────────────────────────────────────────
export async function traiter(event, deps = {}) {
  const cors = getCors(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cors, body: "" };
  const params = event.queryStringParameters || {};
  const json = (code, body) => ({ statusCode: code, headers: { ...cors, "Cache-Control": "no-store" }, body: JSON.stringify(body) });
  const limite = (n, defaut, max) => Math.min(max, Math.max(1, parseInt(n) || defaut));

  if (event.httpMethod === "POST") {
    const auth = await verifyAdmin(event);
    if (auth.error) return auth.error;
    let body;
    try { body = JSON.parse(event.body || "{}") || {}; } catch { return json(400, { error: "JSON invalide" }); }
    if (body.action === "compute") {
      const depuis = new Date().toISOString();
      if (await (deps.lancerCalcul || lancerCalcul)(event, deps)) return json(202, { lance: true, depuis });
      try {
        // Valider la lecture avant même l'écriture du verrou ; réutilisée par le calcul.
        const orders = await commandesPourCalcul();
        const r = await (deps.avecVerrou || avecVerrou)(() => recalculer({ ...deps, orders }), 14 * 60000, "ml:lock");
        return r.occupe ? json(409, { error: "Un calcul est déjà en cours." }) : json(200, r.resultat);
      } catch (e) {
        return json(e.code === "lecture" ? 502 : 500, { error: e.code === "lecture" ? "Lecture des commandes impossible : rien n'a été recalculé." : "Calcul interrompu : réessayez." });
      }
    }
    return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "action inconnue" }) };
  }

  if (params.mode === "calcul") {
    const auth = await verifyAdmin(event);
    if (auth.error) return { ...auth.error, headers: { ...auth.error.headers, "Cache-Control": "no-store" } };
    let calcul = null;
    try { calcul = await (deps.kvGet || kvGet)("ml:calcul"); } catch { /* état indisponible */ }
    return json(200, { calcul });
  }

  // GET ruptures, segments : tableaux de bord de l'admin (données de toutes les pharmacies)
  if (params.mode === "ruptures" || params.mode === "segments") {
    const auth = await verifyAdmin(event);
    if (auth.error) return { ...auth.error, headers: { ...auth.error.headers, "Cache-Control": "no-store" } };
    if (params.mode === "ruptures") {
      const groupes = await Promise.all([
        "level=neq.rupture&order=days_before_rupture.asc,velocity.desc&limit=50",
        "level=eq.rupture&order=velocity.desc&limit=50",
      ].map(async filtre => {
        try {
          const res = await fetch(`${SUPABASE_URL}/rest/v1/ec_rupture_predictions?${filtre}`, { headers: H });
          if (!res.ok) return [];
          const data = await res.json();
          return Array.isArray(data) ? data : [];
        } catch { return []; }
      }));
      // un produit n'appartient qu'à un groupe : une seule ligne par CIP, quoi que renvoie la base
      const vus = new Set();
      const predictions = groupes.flat().filter(p => !vus.has(p.cip) && vus.add(p.cip));
      // fiche article Odoo de chaque produit (lien « Fiche Odoo » de l'admin, 13/12/2026) : identifiant lu dans odoo_catalog ;
      // lecture en échec : la liste part sans lien
      try {
        const cips = predictions.map(p => String(p.cip || "")).filter(c => /^[\w.-]{1,40}$/.test(c));
        if (cips.length) {
          const r = await fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog?cip=in.(${cips.map(c => `"${c}"`).join(",")})&select=cip,odoo_tmpl_id`, { headers: H });
          const fiches = new Map((r.ok ? await r.json() : []).map(l => [String(l.cip), l.odoo_tmpl_id]));
          for (const p of predictions) { const id = fiches.get(String(p.cip)); if (Number.isInteger(id) && id > 0) p.odoo_tmpl_id = id; }
        }
      } catch { /* sans lien */ }
      return json(200, { predictions });
    }
    const res = await fetch(`${SUPABASE_URL}/rest/v1/ec_pharmacy_segments?order=score.desc&limit=1000`, { headers: H });
    const data = await res.json();
    return json(200, { segments: Array.isArray(data) ? data : [] });
  }

  // GET reorder : la pharmacie du jeton (admin : celle de ?pharmacy_cip)
  if (params.mode === "reorder") {
    const token = (event.headers?.authorization || event.headers?.Authorization || "").replace(/^Bearer\s+/i, "");
    const user = token ? await verifyTokenAsync(token) : null;
    if (!user) return json(401, { error: "reconnexion", message: "Session expirée : reconnectez-vous pour voir vos suggestions." });
    let pharmacyCip;
    if (user.isAdmin === true) {
      pharmacyCip = String(params.pharmacy_cip || "").trim();
      if (!validCip(pharmacyCip)) return json(400, { error: "pharmacy_cip requis" });
    } else {
      if (!validCip(user.cip)) return json(403, { error: "fiche", message: "Aucune pharmacie n'est rattachée à ce compte." });
      pharmacyCip = String(user.cip).trim();
    }
    const limit = limite(params.limit, 20, 200);   // le site écarte ensuite les produits absents de son catalogue : large choix
    const admin = user.isAdmin === true;
    if (!admin || /^\d{1,9}$/.test(String(params.pour_odoo_id || ""))) {
      let timer;
      try {
        const habitudes = await Promise.race([
          (deps.habitudesOdoo || habitudesOdoo)({ event, pharmacyCip, admin, pourOdooId: params.pour_odoo_id ?? null }, deps),
          new Promise(resolve => { timer = setTimeout(() => resolve(null), 7000); }),
        ]);
        if (Array.isArray(habitudes)) return json(200, { suggestions: suggestionsDe(habitudes, limit), source: "odoo" });
      } catch { /* Odoo indisponible : habitudes du site */ }
      finally { clearTimeout(timer); }
    }
    const suggestions = await getReorder(pharmacyCip, limit);
    return json(200, { suggestions, source: "site" });
  }
  if (params.cip) {
    if (!/^[0-9A-Za-z-]{1,20}$/.test(String(params.cip))) return json(400, { error: "cip invalide" });
    const recommendations = await getRecs(params.cip, limite(params.limit, 5, 20));
    return { statusCode: 200, headers: cors, body: JSON.stringify({ recommendations }) };
  }
  return { statusCode: 200, headers: cors, body: JSON.stringify({ status: "ok", usage: "?cip=XXX or ?mode=reorder (jeton)" }) };
}

export const handler = event => traiter(event);
