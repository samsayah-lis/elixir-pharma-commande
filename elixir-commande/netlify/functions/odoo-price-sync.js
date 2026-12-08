// ── Sync prix — réplique la liste de prix Odoo n° 5 (PRICELIST_ID) ─────────────
// step=load           → lit toutes les règles de la liste (bornes price_min / price_max comprises) et l'arbre des
//                       catégories → kv_store (pricelist_rules, category_parents)
// step=apply&offset=0 → calcule le prix par produit et l'écrit (upsert groupé)
//
// Le calcul est celui de _prix-odoo.js (source unique, partagée avec _peremption.js) : MINIMUM des règles applicables
// — produit, modèle, catégories (toute la hiérarchie) et barème GLOBAL — comme l'Odoo d'Elixir le facture (vérifié le
// 15/10/2026 sur les ventes réelles et le rapport de liste de prix d'Odoo : ex. Daktarin règle produit 5,04 € mais
// facturé 1,78 € au barème global). Depuis le 08/12/2026 le barème global n'est plus écrit en dur ici : ses règles et
// leurs bornes sont lues dans Odoo ; une modification du barème dans Odoo est reprise à la synchro suivante.
// Garde-fou : règles illisibles (lecture incomplète, aucune règle globale en vigueur, règle globale non calculable,
// ou règles enregistrées par une ancienne version, sans bornes), ou cache non enregistré → AUCUNE écriture de prix,
// console.error et réponse { error, done: false } en HTTP 200 : c'est la seule forme dont l'administration
// (src/AdminPanel.jsx) affiche le texte, et scripts/run-sync.mjs s'arrête dessus (la chaîne de nuit passe au rouge).
import { verifyAdmin, isCronAuthorized } from "./auth.js";
import { authenticate, odooCall } from "./odoo.js";
import { getCors } from "./cors.js";
import { CHAMPS_REGLE_PRIX, regleCompacte, etatBareme, indexRegles, prixCatalogue } from "./_prix-odoo.js";
export { indexRegles, prixUnitaire } from "./_prix-odoo.js";

// Accès à Odoo de l'étape load. Le banc hors ligne (scripts/test-prix-odoo.mjs) remplace ces deux fonctions ;
// la production n'y touche jamais.
export const clientOdoo = { authenticate, odooCall };

const PRICELIST_ID = parseInt(process.env.PRICELIST_ID || "5");
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;
const SB = { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" };

export async function lireReglesOdoo({ authenticate, odooCall, liste = PRICELIST_ID }) {
  const uid = await authenticate();
  const rules = [];
  let offset = 0;
  while (true) {
    const items = await odooCall(uid, "product.pricelist.item", "search_read", [["pricelist_id", "=", liste]],
      { fields: CHAMPS_REGLE_PRIX, limit: 500, offset });
    if (!Array.isArray(items) || !items.length) break;
    rules.push(...items.map(regleCompacte));
    if (items.length < 500) break;
    offset += 500;
  }
  const compte = await odooCall(uid, "product.pricelist.item", "search_count", [["pricelist_id", "=", liste]], {});
  const nombre = typeof compte === "number" || (typeof compte === "string" && compte.trim() !== "") ? Number(compte) : NaN;
  const attendu = Number.isInteger(nombre) ? nombre : null;
  const cats = await odooCall(uid, "product.category", "search_read", [], { fields: ["id", "parent_id"], limit: 1000 });
  const parentMap = {};
  (Array.isArray(cats) ? cats : []).forEach(c => { parentMap[parseInt(c.id)] = parseInt(c.parent_id) || 0; });
  const distinctes = new Set(rules.map(r => r.id)).size;
  return { rules, parentMap, attendu, distinctes };
}

export const handler = async (event) => {
  const cors = getCors(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cors, body: "" };
  if (!isCronAuthorized(event)) {
    const auth = await verifyAdmin(event);
    if (auth.error) return auth.error;
  }
  const params = event.queryStringParameters || {};
  const step = params.step || "load";

  try {
    // ══ STEP LOAD : règles de #5 + arbre des catégories → kv_store ═══════
    if (step === "load") {
      const { rules, parentMap, attendu, distinctes } = await lireReglesOdoo(clientOdoo);
      const etat = attendu !== rules.length || distinctes !== rules.length
        ? { ok: false, motif: `lecture incomplète : ${rules.length} règle(s) lue(s), ${distinctes} distincte(s), ${attendu ?? "nombre inconnu"} attendue(s)` }
        : !Object.keys(parentMap).length ? { ok: false, motif: "arbre des catégories illisible" } : etatBareme(rules);
      if (!etat.ok) {
        const error = `Règles de prix de la liste n° ${PRICELIST_ID} illisibles dans Odoo, prix du site inchangés : ${etat.motif}`;
        console.error("[price-sync]", error);
        return { statusCode: 200, headers: cors, body: JSON.stringify({ error, step: "load", done: false }) };
      }

      const enregistrements = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/kv_store`, { method: "POST", headers: { ...SB, Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify({ key: "pricelist_rules", value: JSON.stringify(rules), updated_at: new Date().toISOString() }) }),
        fetch(`${SUPABASE_URL}/rest/v1/kv_store`, { method: "POST", headers: { ...SB, Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify({ key: "category_parents", value: JSON.stringify(parentMap), updated_at: new Date().toISOString() }) }),
      ]);

      const refus = enregistrements.find(reponse => !reponse.ok);
      if (refus) {
        const error = `Règles de prix de la liste n° ${PRICELIST_ID} lues dans Odoo mais non enregistrées (kv_store : HTTP ${refus.status}), prix du site inchangés : relancez la synchro des prix`;
        console.error("[price-sync]", error);
        return { statusCode: 200, headers: cors, body: JSON.stringify({ error, step: "load", done: false }) };
      }

      return { statusCode: 200, headers: cors, body: JSON.stringify({
        step: "load", done: true, pricelist: PRICELIST_ID, total_rules: rules.length,
        categories: Object.keys(parentMap).length, global_rules: etat.globales,
      })};
    }

    // ══ STEP APPLY : calcul du prix par produit (upsert groupé) ═════════
    if (step === "apply") {
      const offset = parseInt(params.offset || "0");
      const BATCH = 500;

      const [rulesRes, parRes] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/kv_store?key=eq.pricelist_rules&select=value`, { headers: SB }),
        fetch(`${SUPABASE_URL}/rest/v1/kv_store?key=eq.category_parents&select=value`, { headers: SB }),
      ]);
      const rulesRows = await rulesRes.json();
      const rules = rulesRows?.[0]?.value ? JSON.parse(rulesRows[0].value) : [];
      const etat = etatBareme(rules);
      if (!etat.ok) {
        const error = `Règles de prix de la liste n° ${PRICELIST_ID} inutilisables, prix du site inchangés : ${etat.motif} ; relancez la synchro complète des prix (step=load)`;
        console.error("[price-sync]", error);
        return { statusCode: 200, headers: cors, body: JSON.stringify({ error, step: "apply", done: false }) };
      }
      const parRows = await parRes.json();
      const parentMap = parRows?.[0]?.value ? JSON.parse(parRows[0].value) : {};

      const ix = indexRegles(rules);

      const prodRes = await fetch(
        `${SUPABASE_URL}/rest/v1/odoo_catalog?select=cip,odoo_pid,odoo_tmpl_id,categ_id,list_price,discounted_price&order=cip.asc`,
        { headers: { ...SB, "Range": `${offset}-${offset + BATCH - 1}`, "Prefer": "count=exact" } }
      );
      const total = parseInt(prodRes.headers.get("content-range")?.split("/")?.[1] || "0");
      const products = await prodRes.json();
      if (!Array.isArray(products) || products.length === 0) {
        return { statusCode: 200, headers: cors, body: JSON.stringify({ step: "apply", done: true, offset, total }) };
      }

      const rows = [];
      const nonCalcules = [];
      for (const p of products) {
        const prix = prixCatalogue(p, ix, parentMap);
        if (!prix) continue;
        if (prix.non_calculable) { nonCalcules.push(p.cip); continue; }
        rows.push({ cip: p.cip, ...prix });
      }
      if (nonCalcules.length) console.error("[price-sync]", `${nonCalcules.length} articles non calculables ; premiers CIP : ${nonCalcules.slice(0, 5).join(", ")}`);

      let updated = 0;
      const failed = [];
      let tiersColumnMissing = false;
      if (rows.length > 0) {
        const upsert = (body) => fetch(`${SUPABASE_URL}/rest/v1/odoo_catalog`, {
          method: "POST", headers: { ...SB, Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify(body),
        });
        let upRes = await upsert(rows);
        let firstErr = upRes.ok ? "" : (await upRes.text()).slice(0, 200);
        if (!upRes.ok && /price_tiers/.test(firstErr)) {
          // Colonne pas encore créée (alter table odoo_catalog add column price_tiers jsonb)
          // → on écrit sans les paliers plutôt que de bloquer les prix.
          tiersColumnMissing = true;
          rows.forEach(r => { delete r.price_tiers; });
          upRes = await upsert(rows);
          firstErr = upRes.ok ? "" : (await upRes.text()).slice(0, 200);
        }
        if (upRes.ok) {
          updated = rows.length;
        } else {
          // Lot refusé : on réessaie ligne par ligne pour isoler la ou les
          // lignes fautives au lieu de perdre les 500 autres prix.
          for (const r of rows) {
            const one = await upsert([r]);
            if (one.ok) updated++;
            else failed.push({ cip: r.cip, error: (await one.text()).slice(0, 160) });
          }
          if (updated === 0) {
            return { statusCode: 502, headers: cors, body: JSON.stringify({ error: `upsert prix échoué: ${firstErr}`, step: "apply", offset, failed: failed.slice(0, 5) }) };
          }
        }
      }

      const nextOffset = offset + products.length;
      return { statusCode: 200, headers: cors, body: JSON.stringify({
        step: "apply", done: nextOffset >= total, offset, next_offset: nextOffset, updated, total,
        ...(nonCalcules.length ? { non_calcules: nonCalcules.length } : {}),
        ...(failed.length ? { failed_count: failed.length, failed: failed.slice(0, 10) } : {}),
        ...(tiersColumnMissing ? { tiers_column_missing: true } : {}),
      })};
    }

    return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "step=load ou step=apply" }) };
  } catch (err) {
    console.error("[price-sync]", err.message);
    return { statusCode: 500, headers: cors, body: JSON.stringify({ error: err.message }) };
  }
};
