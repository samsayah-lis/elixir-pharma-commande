import { verifyAdmin, isCronAuthorized } from "./auth.js";
// ── Sync catalogue & stock par batch ─────────────────────────────────────
// step=products&offset=0  → charge 500 produits Odoo, filtre CIP13, upsert Supabase
// step=stock              → charge TOUS les quants Odoo, compute stock, sauve dans kv_store
// step=apply&offset=0     → applique les stocks depuis kv_store → odoo_catalog
import { authenticate, odooCall, ODOO_COMPANY } from "./odoo.js";
import { getCors } from "./cors.js";

const COMPANY_ID = ODOO_COMPANY || 2;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;
const SB = { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" };
// Une clé issue du code-barres cède la place à la référence vendable du portail.
export function lignesProduits(page, referencesVendables) {
  const references = new Set(referencesVendables.map(p => p.default_code));
  const rows = [], ecartees = [];
  for (const p of page) {
    if (/^\d{13}$/.test(p.default_code || "")) rows.push(p);
    else if (/^\d{13}$/.test(p.barcode || "")) {
      (references.has(p.barcode) ? ecartees : rows).push(p);
    }
  }
  return { rows, ecartees };
}

export const handler = async (event) => {
  const cors = getCors(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cors, body: "" };

  if (!isCronAuthorized(event)) {
    const auth = await verifyAdmin(event);
    if (auth.error) return auth.error;
  }
  const params = event.queryStringParameters || {};
  const step = params.step || "products";

  try {
    // ══ STEP 1 : Charger les produits par batch de 500 ══════════════════
    if (step === "products") {
      const offset = parseInt(params.offset || "0");
      const uid = await authenticate();

      const page = await odooCall(uid, "product.product", "search_read",
        [["active", "=", true], ["default_code", "!=", false]],
        { fields: ["id", "name", "default_code", "barcode", "list_price", "product_tmpl_id", "categ_id"], limit: 500, offset }
      );
      if (!Array.isArray(page) || page.length === 0) {
        return { statusCode: 200, headers: cors, body: JSON.stringify({ step: "products", done: true, offset, codes_barres_ecartes: 0 }) };
      }

      // Filtrer CIP13, puis chercher les références concurrentes sur toutes les pages.
      const candidats = lignesProduits(page, []).rows;
      const clesBarcode = [...new Set(candidats.filter(p => !/^\d{13}$/.test(p.default_code || "")).map(p => p.barcode))];
      const referencesVendables = clesBarcode.length ? await odooCall(uid, "product.product", "search_read",
        [["active", "=", true], ["sale_ok", "=", true], ["default_code", "in", clesBarcode]],
        { fields: ["default_code"], limit: 0 }
      ) : [];
      const { rows: retenus, ecartees } = lignesProduits(candidats, referencesVendables);
      const now = new Date().toISOString();
      const rows = [];
      retenus.forEach(p => {
        let cip = p.default_code || "";
        if (!/^\d{13}$/.test(cip)) {
          if (/^\d{13}$/.test(p.barcode || "")) cip = p.barcode;
          else return;
        }
        rows.push({
          cip,
          barcode: p.barcode && p.barcode !== "0" ? p.barcode : cip,
          name: p.name || "",
          list_price: parseFloat(p.list_price) || 0,
          odoo_pid: parseInt(p.id) || 0,
          odoo_tmpl_id: parseInt(p.product_tmpl_id) || 0,
          categ_id: parseInt(p.categ_id) || 0,
          updated_at: now,
        });
      });

      // Dédoublonnage par CIP AVANT l'upsert : si deux produits Odoo portent le
      // même CIP dans un même lot, Postgres rejette TOUT le lot
      // ("ON CONFLICT DO UPDATE command cannot affect row a second time")
      // → 500 produits non mis à jour (noms/prix figés). Le dernier gagne.
      const byCip = new Map();
      const dupCips = [];
      rows.forEach(r => {
        if (byCip.has(r.cip)) dupCips.push(r.cip);
        byCip.set(r.cip, r);
      });
      const unique = [...byCip.values()];

      // Upsert Supabase — l'échec doit être visible, pas silencieux.
      if (unique.length > 0) {
        const upRes = await fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog`, {
          method: "POST", headers: { ...SB, Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify(unique),
        });
        if (!upRes.ok) {
          const t = await upRes.text();
          return { statusCode: 502, headers: cors, body: JSON.stringify({
            error: `upsert produits échoué: ${t.slice(0, 300)}`,
            step: "products", offset, batch: unique.length, codes_barres_ecartes: ecartees.length,
            duplicate_cips: [...new Set(dupCips)].slice(0, 20),
          })};
        }
      }

      return { statusCode: 200, headers: cors, body: JSON.stringify({
        step: "products", done: page.length < 500,
        offset, next_offset: offset + page.length,
        odoo_loaded: page.length, cip13_saved: unique.length, codes_barres_ecartes: ecartees.length,
        // Remonte les CIP en double pour qu'ils soient corrigeables dans Odoo
        duplicates: dupCips.length,
        duplicate_cips: [...new Set(dupCips)].slice(0, 20),
      })};
    }

    // ══ STEP 2a : Pré-charger les emplacements exclus + mappings ═══════
    if (step === "stock_prep") {
      const uid = await authenticate();

      // Charger les emplacements exclus (fermés) : do_not_export = true OU
      // scrap_location = true (do_not_export est géré dans Odoo sur la fiche
      // emplacement). Filtrés côté Odoo et PAGINÉS sans plafond : Elixir compte
      // plus de 11 000 emplacements internes et l'ancien « limit: 2000 » laissait
      // ~430 emplacements fermés hors champ → leur stock était compté et des
      // produits apparaissaient « en stock » à tort.
      const excludedLocIds = new Set();
      for (let locOffset = 0; ; locOffset += 500) {
        const page = await odooCall(uid, "stock.location", "search_read",
          [["company_id", "=", COMPANY_ID], ["usage", "=", "internal"],
           "|", ["do_not_export", "=", true], ["scrap_location", "=", true]],
          { fields: ["id"], limit: 500, offset: locOffset }
        );
        if (!Array.isArray(page) || page.length === 0) break;
        page.forEach(loc => excludedLocIds.add(parseInt(loc.id)));
        if (page.length < 500) break;
      }

      // Charger pidMap depuis Supabase
      const pidMap = {};
      let sbOffset = 0;
      while (true) {
        const res = await fetch(
          `${SUPABASE_URL}/rest/v1/odoo_catalog?select=cip,odoo_pid&odoo_pid=not.is.null&order=cip.asc`,
          { headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${SUPABASE_KEY}`, "Range": `${sbOffset}-${sbOffset + 999}` } }
        );
        const rows = await res.json();
        if (!Array.isArray(rows) || rows.length === 0) break;
        rows.forEach(r => { if (r.odoo_pid) pidMap[r.odoo_pid] = r.cip; });
        if (rows.length < 1000) break;
        sbOffset += 1000;
      }

      // Charger cipToPrice depuis Supabase
      const cipToPrice = {};
      let priceOffset = 0;
      while (true) {
        const res = await fetch(
          `${SUPABASE_URL}/rest/v1/odoo_catalog?select=cip,list_price&odoo_pid=not.is.null&list_price=gt.0&order=cip.asc`,
          { headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${SUPABASE_KEY}`, "Range": `${priceOffset}-${priceOffset + 999}` } }
        );
        const rows = await res.json();
        if (!Array.isArray(rows) || rows.length === 0) break;
        rows.forEach(r => { cipToPrice[r.cip] = r.list_price; });
        if (rows.length < 1000) break;
        priceOffset += 1000;
      }

      // Sauver tout dans kv_store
      await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/kv_store`, { method: "POST", headers: { ...SB, Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify({ key: "excluded_loc_ids", value: JSON.stringify([...excludedLocIds]), updated_at: new Date().toISOString() }) }),
        fetch(`${SUPABASE_URL}/rest/v1/kv_store`, { method: "POST", headers: { ...SB, Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify({ key: "pid_to_cip", value: JSON.stringify(pidMap), updated_at: new Date().toISOString() }) }),
        fetch(`${SUPABASE_URL}/rest/v1/kv_store`, { method: "POST", headers: { ...SB, Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify({ key: "cip_to_price", value: JSON.stringify(cipToPrice), updated_at: new Date().toISOString() }) }),
      ]);

      return { statusCode: 200, headers: cors, body: JSON.stringify({
        step: "stock_prep", excluded_locations: excludedLocIds.size,
        pid_mappings: Object.keys(pidMap).length, price_mappings: Object.keys(cipToPrice).length,
      })};
    }

    // ══ STEP 2b : Charger les quants et calculer le stock ═══════════════
    if (step === "stock") {
      const uid = await authenticate();

      // Lire les exclusions et pidMap depuis kv_store
      const [exclRes, pidRes] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/kv_store?key=eq.excluded_loc_ids&select=value`, { headers: SB }),
        fetch(`${SUPABASE_URL}/rest/v1/kv_store?key=eq.pid_to_cip&select=value`, { headers: SB }),
      ]);
      const exclRows = await exclRes.json();
      const pidRows = await pidRes.json();
      const excludedLocIds = new Set(JSON.parse(exclRows?.[0]?.value || "[]"));
      const pidMap = JSON.parse(pidRows?.[0]?.value || "{}");

      // Charger tous les quants internes Elixir
      const allQuants = [];
      let qOffset = 0;
      while (true) {
        const page = await odooCall(uid, "stock.quant", "search_read",
          [["company_id", "=", COMPANY_ID], ["location_id.usage", "=", "internal"]],
          { fields: ["product_id", "location_id", "quantity", "reserved_quantity"], limit: 500, offset: qOffset }
        );
        if (!Array.isArray(page) || page.length === 0) break;
        allQuants.push(...page);
        if (page.length < 500) break;
        qOffset += 500;
      }

      // Agréger stock par CIP (en excluant les emplacements non-vendables)
      const stockByCip = {};
      let quantsExcluded = 0;
      allQuants.forEach(q => {
        const locId = parseInt(q.location_id);
        if (excludedLocIds.has(locId)) { quantsExcluded++; return; }
        const pid = parseInt(q.product_id);
        const cip = pidMap[pid];
        if (!cip) return;
        if (!stockByCip[cip]) stockByCip[cip] = 0;
        stockByCip[cip] += parseFloat(q.quantity || 0) - parseFloat(q.reserved_quantity || 0);
      });

      // Sauver stock_map dans kv_store
      await fetch(`${SUPABASE_URL}/rest/v1/kv_store`, {
        method: "POST", headers: { ...SB, Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ key: "stock_map", value: JSON.stringify(stockByCip), updated_at: new Date().toISOString() }),
      });

      const inStock = Object.values(stockByCip).filter(v => v > 0).length;
      return { statusCode: 200, headers: cors, body: JSON.stringify({
        step: "stock", quants: allQuants.length, quants_excluded: quantsExcluded,
        excluded_locations: excludedLocIds.size, products_mapped: Object.keys(pidMap).length,
        cips_with_stock: Object.keys(stockByCip).length, in_stock: inStock,
      })};
    }

    // ══ STEP 3 : Appliquer le stock depuis kv_store ═════════════════════
    if (step === "apply") {
      const offset = parseInt(params.offset || "0");
      const BATCH = 500; // écriture groupée (upsert) → 1 seule requête par lot

      const mapRes = await fetch(`${SUPABASE_URL}/rest/v1/kv_store?key=eq.stock_map&select=value`, { headers: SB });
      const mapRows = await mapRes.json();
      if (!Array.isArray(mapRows) || mapRows.length === 0) {
        return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "stock_map non trouvé. Lancez step=stock d'abord." }) };
      }
      const stockByCip = JSON.parse(mapRows[0].value);
      const allCips = Object.keys(stockByCip);
      const batch = allCips.slice(offset, offset + BATCH);

      if (batch.length === 0) {
        return { statusCode: 200, headers: cors, body: JSON.stringify({ step: "apply", done: true, offset, total: allCips.length }) };
      }

      const rows = batch.map(cip => {
        const available = Math.round(Math.max(0, stockByCip[cip]));
        return { cip, available, in_stock: available > 0 };
      });
      const upRes = await fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog`, {
        method: "POST", headers: { ...SB, Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify(rows),
      });
      if (!upRes.ok) {
        const t = await upRes.text();
        return { statusCode: 502, headers: cors, body: JSON.stringify({ error: `upsert stock échoué: ${t.slice(0, 200)}`, step: "apply", offset }) };
      }

      const nextOffset = offset + batch.length;
      return { statusCode: 200, headers: cors, body: JSON.stringify({
        step: "apply", done: nextOffset >= allCips.length,
        offset, next_offset: nextOffset, updated: batch.length, total: allCips.length,
      })};
    }

    // ══ STEP 4 : RAZ des absents — produits sans quant → rupture ════════
    // Sans ça, un produit épuisé (quants purgés par Odoo) garderait son ancien
    // in_stock=true. On ne touche QUE les produits actuellement in_stock=true
    // dont le CIP n'est plus dans stock_map.
    if (step === "reset_absent") {
      const mapRes = await fetch(`${SUPABASE_URL}/rest/v1/kv_store?key=eq.stock_map&select=value`, { headers: SB });
      const mapRows = await mapRes.json();
      if (!Array.isArray(mapRows) || mapRows.length === 0) {
        return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "stock_map non trouvé. Lancez step=stock d'abord." }) };
      }
      const stockByCip = JSON.parse(mapRows[0].value);
      const stockCips = new Set(Object.keys(stockByCip));
      const inStockCount = Object.values(stockByCip).filter(v => v > 0).length;

      // GARDE-FOU : stock_map vide/anormalement petit = échec Odoo probable.
      // On annule la RAZ pour ne PAS mettre tout le catalogue en rupture.
      if (stockCips.size < 10 || inStockCount < 5) {
        return { statusCode: 200, headers: cors, body: JSON.stringify({
          step: "reset_absent", skipped: true,
          reason: `stock_map trop petit (${stockCips.size} CIP, ${inStockCount} en stock) — RAZ annulée par sécurité`,
        })};
      }

      // Récupère les produits actuellement marqués en stock
      const inStock = [];
      let off = 0;
      while (true) {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog?in_stock=eq.true&select=cip`, {
          headers: { ...SB, Range: `${off}-${off + 999}` },
        });
        const rows = await res.json();
        if (!Array.isArray(rows) || rows.length === 0) break;
        inStock.push(...rows);
        if (rows.length < 1000) break;
        off += 1000;
      }

      // Ceux dont le CIP n'est plus dans stock_map → à remettre en rupture
      const toReset = inStock.map(r => r.cip).filter(cip => cip && !stockCips.has(cip));

      let reset = 0;
      for (let i = 0; i < toReset.length; i += 100) {
        const chunk = toReset.slice(i, i + 100);
        const inList = chunk.map(c => encodeURIComponent(c)).join(",");
        const res = await fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog?cip=in.(${inList})`, {
          method: "PATCH", headers: SB,
          body: JSON.stringify({ in_stock: false, available: 0 }),
        });
        if (res.ok) reset += chunk.length;
      }

      return { statusCode: 200, headers: cors, body: JSON.stringify({
        step: "reset_absent", done: true, checked: inStock.length, reset,
      })};
    }

    return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "step invalide" }) };
  } catch (err) {
    console.error("[stock-sync]", err.message);
    return { statusCode: 500, headers: cors, body: JSON.stringify({ error: err.message, step }) };
  }
};
