import { getCors } from "./cors.js";
import { preparer, chercher } from "./_recherche.js";
// ── Catalogue Odoo — recherche côté serveur avec prix remisés ───────────
// GET /odoo-catalog?q=EYLEA&limit=100          → recherche
// GET /odoo-catalog?q=EYLEA&stock_only=1       → que les produits en stock
// GET /odoo-catalog?count=1                    → stats catalogue (références, références en stock, boîtes en stock)
// GET /odoo-catalog?expiry_months=4            → péremption courte
// GET /odoo-catalog?refresh=1                  → trigger sync background
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;
const SB = { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${SUPABASE_KEY}` };

// ── Index de recherche (moteur : _recherche.js) ─────────────────────────
// Le moteur classe tout le catalogue en mémoire : mots dans le désordre, accents, dosages équivalents (1 g = 1 000 mg),
// fautes de frappe, correspondances exactes d'abord. L'index ne garde que code, code-barres, nom et « en stock » ; il est
// relu au plus toutes les 10 minutes par instance. Prix, remises et stock des résultats sont TOUJOURS relus à chaque
// recherche. Index indisponible ou trop long à charger → ancienne recherche (sous-chaîne du nom), jamais une erreur.
const INDEX_DUREE_MS = 10 * 60 * 1000, INDEX_ATTENTE_MS = 7000, PAGE = 1000;
let indexCatalogue = null, indexLe = 0, indexEnCours = null;
// Produits sans prix (0 € ou vide) : jamais montrés aux pharmacies (demande de Zineb, 13/12/2026) tant que la fiche n'est
// pas corrigée ; l'admin les retrouve avec ?sans_prix=1 pour pouvoir les corriger.
const aUnPrix = (p) => Number(p?.list_price) > 0;
// compter : le total exact n'est demandé qu'à la première page (le recompter à chaque page ralentit le chargement)
async function lirePageIndex(de, compter = false) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog?select=cip,barcode,name,in_stock,list_price&order=cip.asc`,
    { headers: { ...SB, "Range": `${de}-${de + PAGE - 1}`, ...(compter ? { "Prefer": "count=exact" } : {}) } });
  if (!res.ok) throw new Error(`index : Supabase ${res.status}`);
  const total = compter ? Number(res.headers.get("Content-Range")?.split("/")[1]) : NaN;
  return { lignes: await res.json(), total };
}
async function chargerIndex() {
  const premiere = await lirePageIndex(0, true);
  if (!Array.isArray(premiere.lignes) || !Number.isInteger(premiere.total)) throw new Error("index : réponse inattendue");
  const debuts = [];
  for (let de = premiere.lignes.length; de < premiere.total; de += PAGE) debuts.push(de);
  const lignes = [...premiere.lignes];
  // toutes les pages restantes ensemble (une trentaine de lectures courtes) : première recherche d'une instance plus rapide
  for (const p of await Promise.all(debuts.map(de => lirePageIndex(de)))) lignes.push(...p.lignes);
  // une lecture incomplète fausserait « aucun résultat » : on la refuse plutôt que de servir un index troué
  if (lignes.length < premiere.total) throw new Error(`index : ${lignes.length} lignes lues sur ${premiere.total}`);
  const vus = new Set();
  const tous = lignes.filter(l => l && l.cip && l.name && !vus.has(l.cip) && vus.add(l.cip)).map(preparer);
  return { tous, avecPrix: tous.filter(e => aUnPrix(e.produit)) };
}
async function indexPret() {
  if (indexCatalogue && Date.now() - indexLe < INDEX_DUREE_MS) return indexCatalogue;
  if (!indexEnCours) {
    indexEnCours = chargerIndex().then(idx => { indexCatalogue = idx; indexLe = Date.now(); return idx; })
      .finally(() => { indexEnCours = null; });
    indexEnCours.catch(() => {});   // l'échec est traité par celui qui attend (ou ignoré si personne n'attend plus)
  }
  if (indexCatalogue) return indexCatalogue;   // index périmé : servi pendant qu'il se recharge
  let minuterie;
  const delai = new Promise((_, rej) => { minuterie = setTimeout(() => rej(new Error("index : délai dépassé")), INDEX_ATTENTE_MS); });
  try { return await Promise.race([indexEnCours, delai]); } finally { clearTimeout(minuterie); }
}
// Phrase affichée telle quelle sous la recherche (écrite ici : le site n'a qu'à l'afficher)
export function messageRecherche(r) {
  if (r.introuvables?.length) return `${r.introuvables.length} code${r.introuvables.length > 1 ? "s" : ""} introuvable${r.introuvables.length > 1 ? "s" : ""} : ${r.introuvables.slice(0, 20).join(", ")}${r.introuvables.length > 20 ? "…" : ""}`;
  if (r.note === "autres_dosages") return "Aucun produit à ce dosage. Voici les autres présentations : vérifiez le dosage et la forme avant de commander.";
  if (r.correction) return `Résultats pour « ${r.correction} ».`;
  if (r.approche) return "Aucun nom exact : voici les produits au nom le plus proche.";
  return null;
}

export const handler = async (event) => {
  const cors = getCors(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cors, body: "" };
  const params = event.queryStringParameters || {};

  // ── Refresh — redirige vers le sync batch ──
  if (params.refresh === "1") {
    return { statusCode: 200, headers: cors, body: JSON.stringify({ message: "Utilisez l'admin → Synchronisation pour lancer le sync." }) };
  }

  try {
    // ── Count ──
    if (params.count === "1") {
      const [totalRes, stockRes, dateRes] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog?select=cip`, { headers: { ...SB, "Range": "0-0", "Prefer": "count=exact" } }),
        fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog?select=cip&in_stock=eq.true`, { headers: { ...SB, "Range": "0-0", "Prefer": "count=exact" } }),
        fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog?select=updated_at&order=updated_at.desc&limit=1`, { headers: SB }),
      ]);
      const total = parseInt(totalRes.headers.get("content-range")?.split("/")?.[1] || "0");
      const inStock = parseInt(stockRes.headers.get("content-range")?.split("/")?.[1] || "0");
      const dateRows = await dateRes.json();
      // Boîtes en stock : somme de « available » (quantité libre = stock − réservé, écrite par odoo-stock-sync)
      // des références en stock, lue par pages de 1 000 lignes (plafond PostgREST) ; null si une page échoue.
      const pages = Math.ceil(inStock / 1000);
      const sommes = await Promise.all(Array.from({ length: pages }, (_, i) =>
        fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog?select=available&in_stock=eq.true&order=cip`, { headers: { ...SB, "Range": `${i * 1000}-${i * 1000 + 999}` } })
          .then(r => (r.ok ? r.json() : null))
          .then(rows => (Array.isArray(rows) ? rows.reduce((s, x) => s + (Number(x.available) || 0), 0) : null))
          .catch(() => null)));
      const boxes = sommes.includes(null) ? null : Math.round(sommes.reduce((a, b) => a + b, 0));
      return { statusCode: 200, headers: cors, body: JSON.stringify({
        total, in_stock: inStock, in_stock_boxes: boxes, updated_at: Array.isArray(dateRows) && dateRows[0] ? dateRows[0].updated_at : null,
      })};
    }

    // ── Péremption courte : entre J+30 et fin du 4e mois ──
    if (params.expiry_months) {
      const months = parseInt(params.expiry_months) || 4;
      // Minimum : encore valide 30 jours (pas les expirés ni ceux qui expirent dans <30j)
      const minDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
      // Maximum : fin du 4e mois à partir d'aujourd'hui
      const now = new Date();
      const maxDate = new Date(now.getFullYear(), now.getMonth() + months + 1, 0).toISOString().slice(0, 10);
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/odoo_catalog?select=*&in_stock=eq.true&earliest_expiry=not.is.null&earliest_expiry=gte.${minDate}&earliest_expiry=lte.${maxDate}&order=earliest_expiry.asc`,
        { headers: { ...SB, "Range": "0-999" } }
      );
      if (!res.ok) throw new Error(await res.text());
      const rows = await res.json();
      const products = (Array.isArray(rows) ? rows : []).map(r => ({
        ...r, lots: (() => { try { return JSON.parse(r.lots || "[]"); } catch { return []; } })(),
      }));
      return { statusCode: 200, headers: cors, body: JSON.stringify({ products, total: products.length }) };
    }

    // ── Recherche ──
    const q = (params.q || "").trim();
    const stockOnly = params.stock_only === "1";
    const sansPrix = params.sans_prix === "1";   // admin : voir aussi les produits sans prix
    const limit = Math.min(parseInt(params.limit) || 50, 200);

    if (q.length < 2) {
      return { statusCode: 200, headers: cors, body: JSON.stringify({ products: [], total: 0 }) };
    }

    // Champs retournés : inclut discounted_price et discount_pct (calculés pendant le sync)
    const fields = "cip,barcode,name,list_price,discounted_price,discount_pct,price_tiers,in_stock,earliest_expiry,updated_at";
    // ── Moteur de recherche : classement en mémoire, puis relecture des lignes retenues (prix et stock du moment) ──
    let trouve = null;
    try {
      const idx = await indexPret();
      trouve = chercher(sansPrix ? idx.tous : idx.avecPrix, q, { limite: limit, stockSeul: stockOnly });
    } catch (e) { console.warn("[odoo-catalog] moteur indisponible, ancienne recherche :", e.message); }
    if (trouve) {
      const cips = trouve.produits.map(p => String(p.cip));
      let produits = [];
      if (cips.length) {
        const liste = cips.map(c => `"${c.replace(/[\\"]/g, "")}"`).join(",");
        const lire = (champs) => fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog?select=${champs}&cip=in.(${encodeURIComponent(liste)})&limit=${cips.length}`, { headers: SB });
        let r = await lire(fields);
        if (!r.ok) {
          const t = await r.text();
          if (!/price_tiers/.test(t)) throw new Error(t);
          r = await lire(fields.replace(",price_tiers", ""));
          if (!r.ok) throw new Error(await r.text());
        }
        const parCip = new Map((await r.json()).map(p => [String(p.cip), p]));
        produits = cips.map(c => parCip.get(c)).filter(p => p && (!stockOnly || p.in_stock) && (sansPrix || aUnPrix(p)));
      }
      const message = messageRecherche(trouve);
      return { statusCode: 200, headers: cors, body: JSON.stringify({ products: produits, total: Math.max(trouve.total || 0, produits.length),
        ...(message ? { message } : {}), ...(trouve.note ? { note: trouve.note } : {}), ...(trouve.correction ? { correction: trouve.correction } : {}),
        ...(trouve.introuvables?.length ? { introuvables: trouve.introuvables } : {}) }) };
    }

    // ── Ancienne recherche (repli) : la saisie entière comme sous-chaîne du nom ──
    let url;
    if (/^\d+$/.test(q)) {
      url = `${SUPABASE_URL}/rest/v1/odoo_catalog?select=${fields}&or=(cip.like.${q}*,barcode.like.${q}*)`;
    } else {
      url = `${SUPABASE_URL}/rest/v1/odoo_catalog?select=${fields}&name=ilike.*${encodeURIComponent(q)}*`;
    }
    if (stockOnly) url += "&in_stock=eq.true";
    if (!sansPrix) url += "&list_price=gt.0";
    url += `&order=name.asc&limit=${limit}`;

    let res = await fetch(url, { headers: SB });
    if (!res.ok) {
      const t = await res.text();
      // Colonne price_tiers pas encore créée → on sert la recherche sans les paliers.
      if (!/price_tiers/.test(t)) throw new Error(t);
      res = await fetch(url.replace(",price_tiers", ""), { headers: SB });
      if (!res.ok) throw new Error(await res.text());
    }
    const products = await res.json();

    return { statusCode: 200, headers: cors, body: JSON.stringify({ products: Array.isArray(products) ? products : [], total: products.length }) };
  } catch (err) {
    console.error("[odoo-catalog]", err.message);
    return { statusCode: 500, headers: cors, body: JSON.stringify({ error: err.message }) };
  }
};
